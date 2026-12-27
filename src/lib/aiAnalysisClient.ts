/**
 * Client for ScamSaathi's own backend message-analysis endpoint.
 *
 * The browser never calls Sarvam directly and never sees the Sarvam API key. Responses and
 * errors are validated again on the client before use, and raw message text is never logged or
 * included in thrown errors.
 */

import { z } from 'zod';
import type {
  AnalyzeMessageRequest,
  AnalyzeMessageSuccessResponse,
  AnalysisApiErrorBody,
} from '@/types/analysis';

const observationSchema = z
  .object({
    title: z.string().min(1).max(160),
    explanation: z.string().min(1).max(600),
    evidence: z.string().min(1).max(300),
  })
  .strict();

const potentialIndicatorSchema = z
  .object({
    label: z.string().min(1).max(120),
    explanation: z.string().min(1).max(500),
    message_excerpt: z.string().max(300),
  })
  .strict();

const successResponseSchema = z
  .object({
    success: z.literal(true),
    requestId: z.string().min(1).max(128),
    analysis: z
      .object({
        summary: z.string().min(1).max(1000),
        observations: z.array(observationSchema).max(8),
        potential_indicators: z.array(potentialIndicatorSchema).max(10),
        recommended_precautions: z.array(z.string().min(1).max(300)).min(1).max(8),
        limitations: z.array(z.string().min(1).max(300)).min(1).max(6),
      })
      .strict(),
    metadata: z
      .object({
        provider: z.literal('Sarvam'),
        model: z.string().min(1).max(128),
        aiGenerated: z.literal(true),
      })
      .strict(),
  })
  .strict();

const errorResponseSchema = z
  .object({
    success: z.literal(false),
    requestId: z.string().min(1).max(128),
    error: z
      .object({
        code: z.string().min(1).max(80),
        message: z.string().min(1).max(500),
      })
      .strict(),
  })
  .strict();

const DEFAULT_API_BASE_URL = 'http://localhost:8787';
export const AI_ANALYSIS_TIMEOUT_MS = 45_000;

export class AiAnalysisClientError extends Error {
  readonly code: string;
  readonly requestId?: string;

  constructor(code: string, message: string, requestId?: string) {
    super(message);
    this.name = 'AiAnalysisClientError';
    this.code = code;
    this.requestId = requestId;
  }
}

export function getApiBaseUrl(): string {
  const configured = import.meta.env.VITE_API_BASE_URL?.trim();
  const base = configured && configured.length > 0 ? configured : DEFAULT_API_BASE_URL;
  return base.replace(/\/+$/, '');
}

export interface AnalyzeMessageClientOptions {
  signal?: AbortSignal;
  timeoutMs?: number;
}

export async function analyzeMessage(
  input: AnalyzeMessageRequest,
  options: AnalyzeMessageClientOptions = {},
): Promise<AnalyzeMessageSuccessResponse> {
  const controller = new AbortController();
  let timedOut = false;
  let cancelledByCaller = false;
  const timeoutMs = options.timeoutMs ?? AI_ANALYSIS_TIMEOUT_MS;

  const handleCallerAbort = () => {
    cancelledByCaller = true;
    controller.abort();
  };
  if (options.signal) {
    if (options.signal.aborted) {
      cancelledByCaller = true;
      controller.abort();
    } else {
      options.signal.addEventListener('abort', handleCallerAbort, { once: true });
    }
  }
  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);

  try {
    let response: Response;
    try {
      response = await fetch(`${getApiBaseUrl()}/api/ai/analyze-message`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: input.message,
          language: input.language,
          consent: input.consent,
        }),
        signal: controller.signal,
      });
    } catch {
      if (cancelledByCaller || options.signal?.aborted) {
        throw new AiAnalysisClientError('REQUEST_CANCELLED', 'Analysis was cancelled.');
      }
      if (timedOut) {
        throw new AiAnalysisClientError(
          'NETWORK_TIMEOUT',
          'AI analysis timed out. Please try again.',
        );
      }
      throw new AiAnalysisClientError(
        'NETWORK_ERROR',
        'Unable to reach the AI analysis service. Please check your connection and try again.',
      );
    }

    const rawText = await response.text();
    let parsed: unknown = null;
    try {
      parsed = rawText ? JSON.parse(rawText) : null;
    } catch {
      parsed = null;
    }

    if (!response.ok) {
      const errorParsed = errorResponseSchema.safeParse(parsed);
      if (errorParsed.success) {
        const errorBody: AnalysisApiErrorBody = errorParsed.data;
        throw new AiAnalysisClientError(
          errorBody.error.code,
          errorBody.error.message,
          errorBody.requestId,
        );
      }
      throw new AiAnalysisClientError(
        'HTTP_ERROR',
        'AI analysis could not be completed. Please try again.',
      );
    }

    const successParsed = successResponseSchema.safeParse(parsed);
    if (!successParsed.success) {
      throw new AiAnalysisClientError(
        'INVALID_RESPONSE',
        'The AI analysis service returned an unexpected response. Please try again.',
      );
    }

    return successParsed.data;
  } finally {
    clearTimeout(timer);
    options.signal?.removeEventListener('abort', handleCallerAbort);
  }
}
