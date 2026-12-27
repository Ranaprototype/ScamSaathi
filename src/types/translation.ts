/** Shared frontend types for Phase 20 Sarvam Mayura message translation. */

export const MAYURA_MODEL = 'mayura:v1';
export const MAYURA_MAX_INPUT_LENGTH = 1000;
export const MAYURA_MAX_TRANSLATED_LENGTH = 4000;

/** The 11 languages supported by Sarvam Mayura (10 Indian languages + English). */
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

export interface TranslateMessageRequest {
  input: string;
  sourceLanguage: TranslationSourceLanguage;
  targetLanguage: MayuraLanguage;
  mode: TranslationMode;
  outputScript: TranslationOutputScript | null;
  numeralsFormat: TranslationNumeralsFormat;
  consent: true;
}

export interface TranslationResult {
  originalText: string;
  translatedText: string;
  sourceLanguage: MayuraLanguage;
  targetLanguage: MayuraLanguage;
}

export interface TranslationProviderMetadata {
  provider: 'Sarvam';
  model: typeof MAYURA_MODEL;
  aiGenerated: true;
}

export interface TranslateMessageSuccessResponse {
  success: true;
  requestId: string;
  translation: TranslationResult;
  metadata: TranslationProviderMetadata;
}

export interface TranslationApiErrorBody {
  success: false;
  requestId: string;
  error: {
    code: string;
    message: string;
  };
}

/** In-memory-only translation result kept in the New Investigation screen. */
export interface StoredTranslationResult {
  originalText: string;
  translatedText: string;
  sourceLanguage: MayuraLanguage;
  targetLanguage: MayuraLanguage;
  mode: TranslationMode;
  outputScript: TranslationOutputScript | null;
  numeralsFormat: TranslationNumeralsFormat;
  requestId: string;
  metadata: TranslationProviderMetadata;
}

/** Translation detail carried into AI results only when translated text was analyzed. */
export interface StoredAnalysisTranslation {
  originalText: string;
  translatedText: string;
  sourceLanguage: MayuraLanguage;
  targetLanguage: MayuraLanguage;
  model: string;
}
