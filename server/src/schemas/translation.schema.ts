import { z } from 'zod';

/**
 * Sarvam Mayura text translation schema (Phase 20).
 *
 * Constants mirror the official Mayura API documentation (verified 2026-12-27):
 * - POST https://api.sarvam.ai/translate
 * - model mayura:v1
 * - 11 supported languages (10 Indian languages + English); Sarvam-Translate is out of scope.
 * - `auto` is valid for source language detection only and is not a target language.
 * - Odia uses `od-IN` for the translation API.
 * - 1,000-character maximum input for mayura:v1.
 */

export const MAYURA_MODEL = 'mayura:v1';
export const MAYURA_MAX_INPUT_LENGTH = 1000;
export const MAYURA_MAX_TRANSLATED_LENGTH = 4000;

export const MAYURA_LANGUAGES = [
  'bn-IN',
  'en-IN',
  'gu-IN',
  'hi-IN',
  'kn-IN',
  'ml-IN',
  'mr-IN',
  'od-IN',
  'pa-IN',
  'ta-IN',
  'te-IN',
] as const;

export type MayuraLanguage = (typeof MAYURA_LANGUAGES)[number];

export const TRANSLATION_SOURCE_LANGUAGES = ['auto', ...MAYURA_LANGUAGES] as const;

export type TranslationSourceLanguage = (typeof TRANSLATION_SOURCE_LANGUAGES)[number];

export const TRANSLATION_MODES = [
  'formal',
  'modern-colloquial',
  'classic-colloquial',
  'code-mixed',
] as const;

export type TranslationMode = (typeof TRANSLATION_MODES)[number];

export const TRANSLATION_OUTPUT_SCRIPTS = [
  'roman',
  'fully-native',
  'spoken-form-in-native',
] as const;

export type TranslationOutputScript = (typeof TRANSLATION_OUTPUT_SCRIPTS)[number];

export const TRANSLATION_NUMERALS_FORMATS = ['international', 'native'] as const;

export type TranslationNumeralsFormat = (typeof TRANSLATION_NUMERALS_FORMATS)[number];

/**
 * Strict request validation. Unknown fields (including client-supplied apiKey or model) are
 * rejected. Optional translation options use documented defaults.
 */
export const translateMessageRequestSchema = z
  .object({
    input: z
      .string()
      .max(MAYURA_MAX_INPUT_LENGTH)
      .refine((value) => value.trim().length > 0, {
        message: 'Message must not be empty.',
      }),
    sourceLanguage: z.enum(TRANSLATION_SOURCE_LANGUAGES),
    targetLanguage: z.enum(MAYURA_LANGUAGES),
    mode: z.enum(TRANSLATION_MODES).default('formal'),
    outputScript: z.enum(TRANSLATION_OUTPUT_SCRIPTS).nullable().default(null),
    numeralsFormat: z.enum(TRANSLATION_NUMERALS_FORMATS).default('international'),
    consent: z.literal(true),
  })
  .strict();

export type TranslateMessageRequest = z.output<typeof translateMessageRequestSchema>;

const BCP47_LANGUAGE_CODE_PATTERN = /^[a-z]{2,3}-[A-Z]{2}$/;

export function isMayuraLanguage(value: unknown): value is MayuraLanguage {
  return typeof value === 'string' && (MAYURA_LANGUAGES as readonly string[]).includes(value);
}

export function isTranslationSourceLanguage(
  value: unknown,
): value is TranslationSourceLanguage {
  return (
    typeof value === 'string' &&
    (TRANSLATION_SOURCE_LANGUAGES as readonly string[]).includes(value)
  );
}

/**
 * Classifies a well-formed language code that is outside Mayura's 11-language support so the
 * controller can return TRANSLATION_UNSUPPORTED_LANGUAGE (without silently switching models).
 */
export function isUnsupportedMayuraLanguage(
  value: unknown,
  role: 'source' | 'target',
): boolean {
  if (typeof value !== 'string') return false;
  if (role === 'source') {
    if (isTranslationSourceLanguage(value)) return false;
    return BCP47_LANGUAGE_CODE_PATTERN.test(value);
  }
  if (isMayuraLanguage(value)) return false;
  return value === 'auto' || BCP47_LANGUAGE_CODE_PATTERN.test(value);
}

/**
 * Strict validation of the Sarvam Mayura `/translate` response.
 * Only the documented response fields are accepted; the raw provider body is never returned.
 */
export const sarvamTranslationResponseSchema = z
  .object({
    request_id: z.union([z.string().trim().min(1).max(256), z.null()]),
    translated_text: z
      .string()
      .max(MAYURA_MAX_TRANSLATED_LENGTH)
      .refine((value) => value.trim().length > 0, {
        message: 'Translated text must not be empty.',
      }),
    source_language_code: z.enum(MAYURA_LANGUAGES),
  })
  .strict();

export type SarvamTranslationResponse = z.infer<typeof sarvamTranslationResponseSchema>;
