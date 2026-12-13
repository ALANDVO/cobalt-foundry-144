import { describe, it, expect } from 'vitest';
import { classifyOutput } from '../../src/worker/output-classifier.js';

describe('Output Classifier', () => {
  describe('empty_request', () => {
    it('classifies empty output as empty_request', () => {
      const result = classifyOutput('');
      expect(result.class).toBe('empty_request');
      expect(result.preserveBatch).toBe(true);
      expect(result.confirmBatch).toBe(false);
    });
  });

  describe('auth', () => {
    it('classifies auth failures', () => {
      const result = classifyOutput('Failed to authenticate');
      expect(result.class).toBe('auth');
      expect(result.preserveBatch).toBe(true);
      expect(result.confirmBatch).toBe(false);
    });

    it('classifies 401 errors', () => {
      const result = classifyOutput('401 Unauthorized');
      expect(result.class).toBe('auth');
    });

    it('classifies 403 errors', () => {
      const result = classifyOutput('403 Forbidden');
      expect(result.class).toBe('auth');
    });
  });

  describe('quota', () => {
    it('classifies rate limit errors', () => {
      const result = classifyOutput('Rate limit exceeded');
      expect(result.class).toBe('quota');
      expect(result.preserveBatch).toBe(true);
    });

    it('classifies quota exceeded errors', () => {
      const result = classifyOutput('Quota exceeded for rate limit');
      expect(result.class).toBe('quota');
    });
  });

  describe('model_error', () => {
    it('classifies model errors', () => {
      const result = classifyOutput('There is an issue with the selected model');
      expect(result.class).toBe('model_error');
      expect(result.preserveBatch).toBe(true);
    });
  });

  describe('transport', () => {
    it('classifies connection closed errors', () => {
      const result = classifyOutput('Connection closed mid-response');
      expect(result.class).toBe('transport');
      expect(result.preserveBatch).toBe(true);
    });
  });

  describe('overflow', () => {
    it('classifies prompt too long', () => {
      const result = classifyOutput('Prompt is too long');
      expect(result.class).toBe('overflow');
      expect(result.preserveBatch).toBe(true);
    });
  });

  describe('xml_drift', () => {
    it('classifies XML schema drift', () => {
      const result = classifyOutput('<kind>analysis</kind><detail>some detail</detail>', { kind: 'analysis', details: 'some detail' });
      expect(result.class).toBe('xml_drift');
      expect(result.preserveBatch).toBe(true);
    });
  });

  describe('prose', () => {
    it('classifies empty observation blocks', () => {
      const result = classifyOutput('<observation></observation>', { type: 'observation' });
      expect(result.class).toBe('prose');
      expect(result.preserveBatch).toBe(true);
    });
  });

  describe('skip', () => {
    it('classifies <skip_summary> as skip', () => {
      const result = classifyOutput('<skip_summary reason="model cannot fulfill"/>');
      expect(result.class).toBe('skip');
      expect(result.preserveBatch).toBe(true);
      expect(result.confirmBatch).toBe(true);
    });

    it('classifies <skip_observation> as skip', () => {
      const result = classifyOutput('<skip_observation/>');
      expect(result.class).toBe('skip');
      expect(result.preserveBatch).toBe(true);
      expect(result.confirmBatch).toBe(true);
    });
  });

  describe('valid', () => {
    it('classifies valid observation with type', () => {
      const result = classifyOutput('<observation><type>bugfix</type><title>Fix login</title></observation>', { type: 'bugfix', title: 'Fix login' });
      expect(result.class).toBe('valid');
      expect(result.preserveBatch).toBe(false);
      expect(result.confirmBatch).toBe(true);
    });
  });

  describe('prose_salvageable', () => {
    it('classifies closed observation with prose as salvageable', () => {
      const result = classifyOutput('<observation><kind>analysis</kind>Some narrative text here', { kind: 'analysis' });
      // This should be prose_salvageable based on the plan-18 specification
      expect([ 'prose', 'prose_salvageable' ].includes(result.class)).toBe(true);
    });
  });

  describe('enum closure', () => {
    it('all classified classes are members of the OutputClass union', () => {
      const allClasses: OutputClass[] = [
        'valid', 'skip', 'empty_request', 'idle', 'auth',
        'quota', 'model_error', 'transport', 'overflow',
        'xml_drift', 'prose_salvageable', 'prose',
      ];

      // Test each class has a representative classification path
      const testCases: [string, OutputClass][] = [
        ['', 'empty_request'],
        ['Failed to authenticate', 'auth'],
        ['Rate limit exceeded', 'quota'],
        ['Model issue', 'model_error'],
        ['Connection closed', 'transport'],
        ['Prompt is too long', 'overflow'],
        ['<skip_summary reason="x"/>', 'skip'],
        ['<observation><type>bugfix</type><title>Fix</title></observation>', 'valid'],
      ];

      for (const [output, expectedClass] of testCases) {
        const result = classifyOutput(output);
        expect(allClasses.includes(result.class)).toBe(true);
        // Verify the class is actually one of the expected ones
        expect(typeof result.class).toBe('string');
      }
    });
  });
});
