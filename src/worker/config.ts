import { readFileSync } from 'fs';
import { resolve, dirname } from 'path';
import { parse } from 'yaml';

export interface WorkerConfig {
  port: number;
  host: string;
  dataDir: string;
  logLevel: 'trace' | 'debug' | 'info' | 'warn' | 'error';
  startToken: string;
  bootId: string;
  apiTimeoutMs: number;
  healthProbeTimeoutMs: number;
  gracefulShutdownMs: number;
}

function generateStartToken(): string {
  return `${Date.now().toString(36)}-${Math.random().toString(36).substring(2, 10)}`;
}

function generateBootId(): string {
  return `${process.pid}-${Date.now()}`;
}

function parseNumericEnv(value: string, name: string): number {
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) {
    throw new Error(`Invalid ${name}: expected a finite number, received "${value}"`);
  }
  return parsed;
}

export function loadConfig(): WorkerConfig {
  const configPath = resolve(process.cwd(), 'claude-mem.yaml');
  let fileConfig: Partial<WorkerConfig> = {};
  
  try {
    const content = readFileSync(configPath, 'utf-8');
    fileConfig = parse(content) as Partial<WorkerConfig>;
  } catch {
    // Config file optional, use defaults
  }

  const startToken = generateStartToken();
  const bootId = generateBootId();

  return {
    port: fileConfig.port ?? (process.env.CLAUDE_MEM_WORKER_PORT !== undefined ? parseNumericEnv(process.env.CLAUDE_MEM_WORKER_PORT, 'CLAUDE_MEM_WORKER_PORT') : 37777),
    host: fileConfig.host ?? process.env.CLAUDE_MEM_WORKER_HOST ?? '127.0.0.1',
    dataDir: fileConfig.dataDir ?? process.env.CLAUDE_MEM_DATA_DIR ?? resolve(process.env.HOME ?? '~', '.claude-mem'),
    logLevel: (fileConfig.logLevel as WorkerConfig['logLevel']) ?? (process.env.CLAUDE_MEM_LOG_LEVEL as WorkerConfig['logLevel']) ?? 'info',
    startToken,
    bootId,
    apiTimeoutMs: fileConfig.apiTimeoutMs ?? (process.env.CLAUDE_MEM_API_TIMEOUT_MS !== undefined ? parseNumericEnv(process.env.CLAUDE_MEM_API_TIMEOUT_MS, 'CLAUDE_MEM_API_TIMEOUT_MS') : 30000),
    healthProbeTimeoutMs: fileConfig.healthProbeTimeoutMs ?? (process.env.CLAUDE_MEM_HEALTH_PROBE_TIMEOUT_MS !== undefined ? parseNumericEnv(process.env.CLAUDE_MEM_HEALTH_PROBE_TIMEOUT_MS, 'CLAUDE_MEM_HEALTH_PROBE_TIMEOUT_MS') : 5000),
    gracefulShutdownMs: fileConfig.gracefulShutdownMs ?? (process.env.CLAUDE_MEM_GRACEFUL_SHUTDOWN_MS !== undefined ? parseNumericEnv(process.env.CLAUDE_MEM_GRACEFUL_SHUTDOWN_MS, 'CLAUDE_MEM_GRACEFUL_SHUTDOWN_MS') : 10000),
  };
}
