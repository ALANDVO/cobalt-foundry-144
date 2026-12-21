// Output classifier for model responses
// Maps raw model output to a closed enum class
// Every output class maps to {preserve batch | confirm batch | abort session with reason}

export type OutputClass =
  | 'valid'
  | 'skip'
  | 'empty_request'
  | 'idle'
  | 'auth'
  | 'quota'
  | 'model_error'
  | 'transport'
  | 'overflow'
  | 'xml_drift'
  | 'prose_salvageable'
  | 'prose';

export interface Classification {
  class: OutputClass;
  reason?: string;
  preserveBatch: boolean;
  confirmBatch: boolean;
  abortReason?: string;
}

/**
 * Classify a model response output into one of the closed enum classes.
 * 
 * Every output class maps to a policy:
 * - preserve batch (reset processing to pending): empty_request | idle | auth | quota | transport | overflow | xml_drift
 * - confirm batch: valid | skip
 * - salvage-then-confirm: prose_salvageable (title = first 100 chars, narrative = text, WARN)
 * - confirm-with-ERROR: true prose
 */
export function classifyOutput(rawOutput: string, context?: { type?: string; title?: string; kind?: string; details?: string }): Classification {
  const output = rawOutput.trim();
  
  // 1. Empty request - no output at all
  if (output === '') {
    return { class: 'empty_request', preserveBatch: true, confirmBatch: false };
  }
  
  // 2. Auth failures
  const authPatterns = [
    /failed to authenticate/i,
    /401/,
    /403/,
    /not logged in/i,
    /oAuth session expired/i,
    /authentication failed/i,
  ];
  if (authPatterns.some(p => p.test(output))) {
    return { class: 'auth', preserveBatch: true, confirmBatch: false, reason: 'authentication_failed' };
  }
  
  // 3. Quota errors
  const quotaPatterns = [
    /rate limit/i,
    /too many requests/i,
    /quota exceeded/i,
    /max tokens/i,
    /request entity too large/i,
  ];
  if (quotaPatterns.some(p => p.test(output))) {
    return { class: 'quota', preserveBatch: true, confirmBatch: false, reason: 'quota_exceeded' };
  }
  
  // 4. Model errors
  const modelErrorPatterns = [
    /issue with the selected model/i,
    /model error/i,
    /invalid model/i,
  ];
  if (modelErrorPatterns.some(p => p.test(output))) {
    return { class: 'model_error', preserveBatch: true, confirmBatch: false, reason: 'model_error' };
  }
  
  // 5. Transport errors
  const transportPatterns = [
    /connection closed/i,
    /transport error/i,
    /session timed out/i,
    /eos io error/i,
  ];
  if (transportPatterns.some(p => p.test(output))) {
    return { class: 'transport', preserveBatch: true, confirmBatch: false, reason: 'transport_error' };
  }
  
  // 6. Overflow - prompt too long
  const overflowPatterns = [
    /prompt is too long/i,
    /context length/i,
    /max context/i,
    /token limit/i,
  ];
  if (overflowPatterns.some(p => p.test(output))) {
    return { class: 'overflow', preserveBatch: true, confirmBatch: false, reason: 'context_overflow' };
  }
  
  // 7. XML drift - wrong schema (<kind>/<detail> instead of <type>/<title>)
  if (context?.kind && context?.details && context?.title === undefined) {
    // Model returned <kind>...</kind> with <detail>...</detail> instead of <type> with <title>
    return { class: 'xml_drift', preserveBatch: true, confirmBatch: false, reason: 'schema_drift' };
  }
  
  // 8. Closed <observation> blocks with prose but no fields
  if (context?.type === 'observation' && output.includes('<observation') && output.includes('</observation>')) {
    // Check if it's a closed block with no substantive fields
    const inner = output.match(/<observation[^>]*>([\s\S]*?)<\/observation>/);
    if (inner && inner[1].trim().length < 50) {
      return { class: 'prose', preserveBatch: true, confirmBatch: false, reason: 'empty_observation' };
    }
  }
  
  // 9. Skip sentinel - <skip_summary reason="..."/>
  if (/<skip_summary\s+reason="[^"]*"\s*\/>/.test(output) || /<skip_observation\s*\/>/.test(output)) {
    return { class: 'skip', preserveBatch: true, confirmBatch: true };
  }
  
  // 10. Valid observation with proper type and title
  if (context?.type && output.includes('<observation') && output.includes('</observation>')) {
    return { class: 'valid', preserveBatch: false, confirmBatch: true };
  }
  
  // 11. Idle - no observations to record
  if (/no observations? to record/i.test(output) || /nothing to record/i.test(output)) {
    return { class: 'idle', preserveBatch: true, confirmBatch: false };
  }
  
  // 12. Default: prose (unstructured text)
  return { class: 'prose', preserveBatch: true, confirmBatch: false };
}
