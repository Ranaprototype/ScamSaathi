/**
 * Client for ScamSaathi's own backend message-translation endpoint (Phase 20).
 *
 * The browser never calls Sarvam Mayura directly and never sees the Sarvam API key. Responses
 * and errors are validated again on the client before use, and message/translation text is
 * never logged or included in thrown errors.
 */

import { z } from 'zod';
import { getApiBaseUrl } from '@/lib/aiAnalysisClient';
import {
  MAYURA_LANGUAGES,
  MAYURA_MAX_INPUT_LENGTH,
  MAYURA_MAX_TRANSLATED_LENGTH,
  MAYURA_MODEL,
  type TranslateMessageRequest,
  type TranslateMessageSuccessResponse,
  type TranslationApiErrorBody,
} from '@/types/translation';

const mayuraLanguageSchema = z.enum(MAYURA_LANGUAGES);

const successResponseSchema = z
  .object({
    success: z.literal(true),
    requestId: z.string().min(1).max(128),
    translation: z
      .object({
        originalText: z.string().min(1).max(MAYURA_MAX_INPUT_LENGTH),
        translatedText: z
          .string()
          .max(MAYURA_MAX_TRANSLATED_LENGTH)
          .refine((value) => value.trim().length > 0),
        sourceLanguage: mayuraLanguageSchema,
        targetLanguage: mayuraLanguageSchema,
      })
      .strict(),
    metadata: z
      .object({
        provider: z.literal('Sarvam'),
        model: z.literal(MAYURA_MODEL),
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

export const TRANSLATION_TIMEOUT_MS = 45_000;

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

export interface TranslateMessageClientOptions {
  signal?: AbortSignal;
  timeoutMs?: number;
}

export async function translateMessageText(
  input: TranslateMessageRequest,
  options: TranslateMessageClientOptions = {},
): Promise<TranslateMessageSuccessResponse> {
  const controller = new AbortController();
  let timedOut = false;
  let cancelledByCaller = false;
  const timeoutMs = options.timeoutMs ?? TRANSLATION_TIMEOUT_MS;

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
      response = await fetch(`${getApiBaseUrl()}/api/ai/translate-message`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          input: input.input,
          sourceLanguage: input.sourceLanguage,
          targetLanguage: input.targetLanguage,
          mode: input.mode,
          outputScript: input.outputScript,
          numeralsFormat: input.numeralsFormat,
          consent: input.consent,
        }),
        signal: controller.signal,
      });
    } catch {
      if (cancelledByCaller || options.signal?.aborted) {
        throw new TranslationClientError('REQUEST_CANCELLED', 'Translation was cancelled.');
      }
      if (timedOut) {
        throw new TranslationClientError(
          'NETWORK_TIMEOUT',
          'Message translation timed out. Please try again.',
        );
      }
      throw new TranslationClientError(
        'NETWORK_ERROR',
        'Unable to reach the translation service. Please check your connection and try again.',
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
        'Message translation could not be completed. Please try again.',
      );
    }

    const successParsed = successResponseSchema.safeParse(parsed);
    if (!successParsed.success) {
      throw new TranslationClientError(
        'INVALID_RESPONSE',
        'The translation service returned an unexpected response. Please try again.',
      );
    }

    return successParsed.data;
  } finally {
    clearTimeout(timer);
    options.signal?.removeEventListener('abort', handleCallerAbort);
  }
}
