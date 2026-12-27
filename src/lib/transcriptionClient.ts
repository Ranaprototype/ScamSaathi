/**
 * Client for ScamSaathi's own backend endpoints (Phases 20 and 21).
 *
 * The browser never calls Sarvam directly and never sees the Sarvam API key. Responses
 * and errors are validated again on the client before use, and audio/transcript text is
 * never logged or included in thrown errors.
 */

import { z } from 'zod';
import { getApiBaseUrl } from '@/lib/aiAnalysisClient';
import type { StoredAudioTranscription } from '@/types/transcription';

const successResponseSchema = z
  .object({
    success: z.literal(true),
    requestId: z.string().min(1).max(128),
    transcription: z
      .object({
        transcript: z.string().refine((value) => value.trim().length > 0),
        languageCode: z.union([z.string().trim().min(1).max(16), z.null()]),
        languageProbability: z.union([z.number().min(0).max(1), z.null()]),
        requestId: z.union([z.string().trim().min(1).max(256), z.null()]),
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

export const TRANSCRIPTION_TIMEOUT_MS = 45_000;

export class TranslationClientError extends Error {
  readonly code: string;
  readonly requestId?: string;

  constructor(code: string, message: string, requestId?: string) {
    super(message);
    this.name = 'TranslationClientError';
    this.code = code;
    this.requestId = requestId;
  }
}

export interface TranscribeMessageClientOptions {
  signal?: AbortSignal;
  timeoutMs?: number;
}

export interface TranscribeMessageSuccessResponse {
  success: true;
  requestId: string;
  transcription: StoredAudioTranscription;
  metadata: {
    provider: 'Sarvam';
    model: string;
    aiGenerated: true;
  };
}

export interface TranslationApiErrorBody {
  success: false;
  requestId: string;
  error: {
    code: string;
    message: string;
  };
}

export async function transcribeAudioFile(
  input: { file: File; consent: true },
  options: TranscribeMessageClientOptions = {},
): Promise<TranscribeMessageSuccessResponse> {
  const controller = new AbortController();
  let timedOut = false;
  let cancelledByCaller = false;
  const timeoutMs = options.timeoutMs ?? TRANSCRIPTION_TIMEOUT_MS;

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
      const formData = new FormData();
      formData.append('audio', input.file, input.file.name);
      formData.append('consent', 'true');
      response = await fetch(`${getApiBaseUrl()}/api/ai/transcribe-audio`, {
        method: 'POST',
        body: formData,
        signal: controller.signal,
      });
    } catch {
      if (cancelledByCaller || options.signal?.aborted) {
        throw new TranslationClientError('REQUEST_CANCELLED', 'Transcription was cancelled.');
      }
      if (timedOut) {
        throw new TranslationClientError(
          'NETWORK_TIMEOUT',
          'Transcription timed out. Please try again.',
        );
      }
      throw new TranslationClientError(
        'NETWORK_ERROR',
        'Unable to reach the transcription service. Please check your connection and try again.',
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
        const errorBody: TranslationApiErrorBody = errorParsed.data;
        throw new TranslationClientError(
          errorBody.error.code,
          errorBody.error.message,
          errorBody.requestId,
        );
      }
      throw new TranslationClientError(
        'HTTP_ERROR',
        'Transcription could not be completed. Please try again.',
      );
    }

    const successParsed = successResponseSchema.safeParse(parsed);
    if (!successParsed.success) {
      throw new TranslationClientError(
        'INVALID_RESPONSE',
        'The transcription service returned an unexpected response. Please try again.',
      );
    }

    return {
      success: true,
      requestId: successParsed.data.requestId,
      transcription: {
        transcript: successParsed.data.transcription.transcript,
        languageCode: successParsed.data.transcription.languageCode,
        languageProbability: successParsed.data.transcription.languageProbability,
        requestId: successParsed.data.transcription.requestId,
        model: successParsed.data.metadata.model,
      },
      metadata: successParsed.data.metadata,
    };
  } finally {
    clearTimeout(timer);
    options.signal?.removeEventListener('abort', handleCallerAbort);
  }
}
