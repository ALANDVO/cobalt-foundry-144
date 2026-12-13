import { describe, it, expect, afterEach } from 'vitest';
import { loadConfig } from '../../src/worker/config.js';

const NUMERIC_ENV_KEYS = [
  'CLAUDE_MEM_WORKER_PORT',
  'CLAUDE_MEM_API_TIMEOUT_MS',
  'CLAUDE_MEM_HEALTH_PROBE_TIMEOUT_MS',
  'CLAUDE_MEM_GRACEFUL_SHUTDOWN_MS',
] as const;

afterEach(() => {
  for (const key of NUMERIC_ENV_KEYS) {
    delete process.env[key];
  }
});

describe('loadConfig numeric environment parsing', () => {
  it('rejects non-numeric worker port instead of producing NaN', () => {
    process.env.CLAUDE_MEM_WORKER_PORT = 'not-a-number';
    expect(() => loadConfig()).toThrow();
  });

  it('rejects partially numeric worker port instead of silently truncating', () => {
    process.env.CLAUDE_MEM_WORKER_PORT = '37777abc';
    expect(() => loadConfig()).toThrow();
  });

  it('rejects non-numeric api timeout instead of producing NaN', () => {
    process.env.CLAUDE_MEM_API_TIMEOUT_MS = 'soon';
    expect(() => loadConfig()).toThrow();
  });
});
