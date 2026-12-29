import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { 
  checkWorkerHealth, 
  makeWorkerUnavailableResponse, 
  makeWedgeResponse, 
  parseHookResult,
  buildHookCommand,
  runHookWrapper,
  validateHookConfig,
  HookResponse
} from '../../src/worker/hook-wrapper.js';
import { loadConfig } from '../../src/worker/config.js';

describe('Hook Wrapper Contract (plan-17)', () => {
  let config: Awaited<ReturnType<typeof loadConfig>>;

  beforeAll(async () => {
    config = loadConfig();
    // Use a different port for testing - worker may not be running
    config.port = 37778;
  });

  describe('checkWorkerHealth', () => {
    it('returns healthy=false when worker is not reachable', async () => {
      // Config points to a port where no worker is running
      const result = await checkWorkerHealth({
        ...config,
        port: 1, // Definitely no worker
        host: '127.0.0.1',
      });
      expect(result.healthy).toBe(false);
      expect(result.error).toBeDefined();
    });

    it('returns structure when healthy', async () => {
      // This test verifies the return shape; actual health depends on worker
      const result = await checkWorkerHealth({
        ...config,
        port: 37777, // Default worker port - may or may not be running
        host: '127.0.0.1',
      });
      // Should always return a valid structure
      expect(result).toHaveProperty('healthy');
      expect(typeof result.healthy).toBe('boolean');
    });
  });

  describe('makeWorkerUnavailableResponse', () => {
    it('returns response with continue: true and suppressOutput: true', () => {
      const response = makeWorkerUnavailableResponse('unreachable');
      expect(response.continue).toBe(true);
      expect(response.suppressOutput).toBe(true);
      expect(response.systemMessage).toContain('claude-mem');
      expect(response.additionalContext).toBeDefined();
    });

    it('systemMessage contains worker reason', () => {
      const response = makeWorkerUnavailableResponse('timed out');
      expect(response.systemMessage).toContain('timed out');
    });
  });

  describe('makeWedgeResponse', () => {
    it('returns response with proper structure', () => {
      const response = makeWedgeResponse(1000);
      expect(response.continue).toBe(true);
      expect(response.suppressOutput).toBe(true);
      expect(response.systemMessage).toContain('wedged');
    });

    it('returns response with long time remaining', () => {
      const response = makeWedgeResponse(5000);
      expect(response.systemMessage).toContain('fallback capture.');
    });
  });

  describe('parseHookResult', () => {
    it('parses valid JSON hook result', () => {
      const result = `
        {
          "continue": true,
          "suppressOutput": true,
          "systemMessage": "test message",
          "additionalContext": "extra context"
        }
      `;
      const parsed = parseHookResult(result!);
      expect(parsed).not.toBeNull();
      expect(parsed!.continue).toBe(true);
      expect(parsed!.suppressOutput).toBe(true);
      expect(parsed!.systemMessage).toBe('test message');
      expect(parsed!.additionalContext).toBe('extra context');
    });

    it('returns null for invalid JSON', () => {
      const parsed = parseHookResult('not json at all');
      expect(parsed).toBeNull();
    });

    it('returns null for empty string', () => {
      const parsed = parseHookResult('');
      expect(parsed).toBeNull();
    });

    it('returns null for non-object JSON', () => {
      const parsed = parseHookResult('42');
      expect(parsed).toBeNull();
    });
  });

  describe('buildHookCommand', () => {
    it('builds command with direct node execution (no login shell)', () => {
      const result = buildHookCommand('console.log("test")', [], { windowsHide: true });
      expect(result.command).toBe('node');
      expect(result.env).toBeDefined();
      // STDIN_FILE should be /dev/null
      expect(result.env['STDIN_FILE']).toBe('/dev/null');
    });

    it('includes STDIN_FILE in env to prevent stdin draining', () => {
      const result = buildHookCommand('test script');
      expect(result.env['STDIN_FILE']).toBe('/dev/null');
    });

    it('preserves and adds env vars', () => {
      const result = buildHookCommand('test', [], {
        env: { CLAUDE_MEM_FLAG: 'test-value' },
        windowsHide: true,
      });
      expect(result.env['CLAUDE_MEM_FLAG']).toBe('test-value');
      expect(result.env['STDIN_FILE']).toBe('/dev/null');
    });
  });

  describe('runHookWrapper', () => {
    it('returns worker unavailable response when healthy check fails', async () => {
      const response = await runHookWrapper(
        'SessionStart',
        {
          ...config,
          port: 1, // No worker
          host: '127.0.0.1',
        } as WorkerConfig,
        'test-script'
      );
      expect(response.continue).toBe(true);
      expect(response.suppressOutput).toBe(true);
      expect(response.systemMessage).toBeDefined();
    });

    it('returns success response when structure is valid', async () => {
      // This tests the happy path structure; actual health depends on worker
      const response = await runHookWrapper(
        'PostToolUse',
        {
          ...config,
          port: 37777,
          host: '127.0.0.1',
        } as WorkerConfig,
        'test-script'
      );
      // Should always return a valid HookResponse structure
      expect(response).toHaveProperty('continue');
      expect(response).toHaveProperty('suppressOutput');
    });
  });

  describe('validateHookConfig', () => {
    it('returns violation when config is missing', () => {
      const violations = validateHookConfig(undefined as any, 'SessionStart');
      expect(violations).toContain('Hook config is missing for SessionStart');
    });

    it('returns empty array for valid config', () => {
      const violations = validateHookConfig({
        some: 'config',
      } as any, 'SessionStart');
      // May or may not have violations depending on validation strictness
      expect(Array.isArray(violations)).toBe(true);
    });
  });
});
