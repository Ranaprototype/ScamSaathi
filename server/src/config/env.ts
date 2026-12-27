/**
 * Server-side configuration for the ScamSaathi backend.
 *
 * All values come from server environment variables. Secrets are never logged or returned
 * to the frontend. The server is allowed to start without SARVAM_API_KEY so that health checks
 * and mocked tests work; analysis requests then fail safely with MISSING_API_CONFIGURATION.
 */

export interface AppConfig {
  nodeEnv: string;
  port: number;
  sarvamApiKey?: string;
  sarvamBaseUrl: string;
  sarvamModel: string;
  sarvamTimeoutMs: number;
  sarvamMaxRetries: number;
  sarvamRetryBaseDelayMs: number;
  maxMessageLength: number;
  maxAudioSizeBytes: number;
  maxDocumentSizeBytes: number;
  requestBodyLimitBytes: number;
  rateLimitWindowMs: number;
  rateLimitMax: number;
  corsOrigins: string[];
}

function readInteger(
  env: NodeJS.ProcessEnv,
  name: string,
  fallback: number,
  min: number,
  max: number,
): number {
  const raw = env[name]?.trim();
  if (raw === undefined || raw === '') return fallback;
  if (!/^\d+$/.test(raw)) {
    throw new Error(`Invalid configuration for ${name}: expected an integer.`);
  }
  const value = Number(raw);
  if (!Number.isSafeInteger(value) || value < min || value > max) {
    throw new Error(`Invalid configuration for ${name}: expected a value between ${min} and ${max}.`);
  }
  return value;
}

function normalizeBaseUrl(value: string): string {
  let parsed: URL;
  try {
    parsed = new URL(value);
  } catch {
    throw new Error('Invalid configuration for SARVAM_BASE_URL: expected a valid URL.');
  }
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    throw new Error('Invalid configuration for SARVAM_BASE_URL: expected http or https.');
  }
  return parsed.toString().replace(/\/+$/, '');
}

function parseCorsOrigins(raw: string | undefined): string[] {
  const value = raw?.trim() || 'http://localhost:5173,http://localhost:4173';
  const origins = value
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);
  if (origins.length === 0) {
    throw new Error('Invalid configuration for CORS_ORIGIN: at least one origin is required.');
  }
  for (const origin of origins) {
    let parsed: URL;
    try {
      parsed = new URL(origin);
    } catch {
      throw new Error('Invalid configuration for CORS_ORIGIN: every origin must be a valid URL.');
    }
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      throw new Error('Invalid configuration for CORS_ORIGIN: only http/https origins are allowed.');
    }
  }
  return Array.from(new Set(origins));
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): AppConfig {
  const port = readInteger(env, 'PORT', 8787, 1, 65535);
  const sarvamTimeoutMs = readInteger(env, 'SARVAM_TIMEOUT_MS', 30000, 1000, 120000);
  const sarvamMaxRetries = readInteger(env, 'SARVAM_MAX_RETRIES', 2, 0, 5);
  const sarvamRetryBaseDelayMs = readInteger(env, 'SARVAM_RETRY_BASE_DELAY_MS', 500, 0, 10000);
  const maxMessageLength = readInteger(env, 'MAX_MESSAGE_LENGTH', 2000, 1, 20000);
  const maxAudioSizeBytes = readInteger(env, 'MAX_AUDIO_SIZE_BYTES', 25 * 1024 * 1024, 1024, 100 * 1024 * 1024);
  const maxDocumentSizeBytes = readInteger(env, 'MAX_DOCUMENT_SIZE_BYTES', 20 * 1024 * 1024, 1024, 100 * 1024 * 1024);
  const requestBodyLimitBytes = readInteger(env, 'REQUEST_BODY_LIMIT_BYTES', 16384, 1024, 1048576);
  const rateLimitWindowMs = readInteger(env, 'RATE_LIMIT_WINDOW_MS', 60000, 1000, 3600000);
  const rateLimitMax = readInteger(env, 'RATE_LIMIT_MAX', 20, 1, 10000);

  const sarvamBaseUrl = normalizeBaseUrl(env.SARVAM_BASE_URL?.trim() || 'https://api.sarvam.ai');
  const sarvamModel = env.SARVAM_MODEL?.trim() || 'sarvam-105b';
  if (!/^[a-z0-9][a-z0-9._-]{0,63}$/.test(sarvamModel)) {
    throw new Error('Invalid configuration for SARVAM_MODEL: expected a valid model identifier.');
  }

  const apiKey = env.SARVAM_API_KEY?.trim();
  return {
    nodeEnv: env.NODE_ENV?.trim() || 'development',
    port,
    ...(apiKey ? { sarvamApiKey: apiKey } : {}),
    sarvamBaseUrl,
    sarvamModel,
    sarvamTimeoutMs,
    sarvamMaxRetries,
    sarvamRetryBaseDelayMs,
    maxMessageLength,
    maxAudioSizeBytes,
    maxDocumentSizeBytes,
    requestBodyLimitBytes,
    rateLimitWindowMs,
    rateLimitMax,
    corsOrigins: parseCorsOrigins(env.CORS_ORIGIN),
  };
}
