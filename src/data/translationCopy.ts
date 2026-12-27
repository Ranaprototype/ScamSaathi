/**
 * Copy and selector options for Phase 20 Sarvam Mayura message translation.
 * Translation is optional and deliberately separate from Sarvam 105B analysis.
 */

import {
  MAYURA_MAX_INPUT_LENGTH,
  type MayuraLanguage,
  type TranslationMode,
  type TranslationNumeralsFormat,
  type TranslationOutputScript,
} from '@/types/translation';

export interface MayuraLanguageOption {
  code: MayuraLanguage;
  name: string;
}

/** Supported Mayura languages, with English listed first as the default target. */
export const MAYURA_LANGUAGE_OPTIONS: MayuraLanguageOption[] = [
  { code: 'en-IN', name: 'English' },
  { code: 'bn-IN', name: 'Bengali' },
  { code: 'gu-IN', name: 'Gujarati' },
  { code: 'hi-IN', name: 'Hindi' },
  { code: 'kn-IN', name: 'Kannada' },
  { code: 'ml-IN', name: 'Malayalam' },
  { code: 'mr-IN', name: 'Marathi' },
  { code: 'od-IN', name: 'Odia' },
  { code: 'pa-IN', name: 'Punjabi' },
  { code: 'ta-IN', name: 'Tamil' },
  { code: 'te-IN', name: 'Telugu' },
];

export function mayuraLanguageLabel(code: MayuraLanguage): string {
  const option = MAYURA_LANGUAGE_OPTIONS.find((item) => item.code === code);
  return option ? `${option.name} (${option.code})` : code;
}

export interface TranslationModeOption {
  value: TranslationMode;
  label: string;
}

export const TRANSLATION_MODE_OPTIONS: TranslationModeOption[] = [
  { value: 'formal', label: 'Formal' },
  { value: 'modern-colloquial', label: 'Modern colloquial' },
  { value: 'classic-colloquial', label: 'Classic colloquial' },
  { value: 'code-mixed', label: 'Code-mixed' },
];

export interface OutputScriptOption {
  value: '' | TranslationOutputScript;
  label: string;
}

export const OUTPUT_SCRIPT_OPTIONS: OutputScriptOption[] = [
  { value: '', label: 'Default / native output' },
  { value: 'roman', label: 'Roman script' },
  { value: 'fully-native', label: 'Native script (formal)' },
  { value: 'spoken-form-in-native', label: 'Native script (spoken form)' },
];

export interface NumeralsFormatOption {
  value: TranslationNumeralsFormat;
  label: string;
}

export const NUMERALS_FORMAT_OPTIONS: NumeralsFormatOption[] = [
  { value: 'international', label: 'International numerals (0-9)' },
  { value: 'native', label: 'Native numerals' },
];

export const translationCopy = {
  panel: {
    heading: 'Translate Message',
    tag: 'Optional · Sarvam Mayura',
    description:
      'Optionally translate the message text with Sarvam Mayura to help understand it in another supported language. Translation is separate from AI analysis and never replaces your original message.',
    targetLabel: 'Translate to',
    targetDefault: 'en-IN' as MayuraLanguage,
    targetHint:
      'Sarvam Mayura supports 11 languages: English and 10 Indian languages (Bengali, Gujarati, Hindi, Kannada, Malayalam, Marathi, Odia, Punjabi, Tamil, and Telugu). Other Indian languages are currently unavailable for this translation feature and are not silently routed to another translation model.',
    lengthHelper: (length: number) =>
      `Sarvam Mayura accepts up to ${MAYURA_MAX_INPUT_LENGTH.toLocaleString('en-US')} characters per translation. Current message: ${length.toLocaleString('en-US')} / ${MAYURA_MAX_INPUT_LENGTH.toLocaleString('en-US')} characters.`,
    advancedSummary: 'Advanced translation options',
    modeLabel: 'Translation style',
    outputScriptLabel: 'Output script',
    numeralsLabel: 'Numerals format',
    advancedNote:
      'Defaults are formal style, default/native output script, and international numerals.',
    translateLabel: 'Translate Message',
    translatingLabel: 'Translating message with Sarvam Mayura...',
    translatingAnnouncement:
      'Sending your message to Sarvam Mayura through the ScamSaathi backend for translation.',
    localTooLongError:
      "This message is longer than Sarvam Mayura's 1,000-character limit. Shorten the message to translate it, or analyze the original message without translation.",
    genericError: 'Message translation could not be completed. Please try again.',
  },
  consent: {
    paragraphs: [
      'Your message will be sent to Sarvam Mayura through the ScamSaathi backend for translation. Do not submit passwords, OTPs, PINs or sensitive account information.',
      'Sarvam Mayura is an external service and processes the text under its own terms and data-retention settings. No automatic redaction is applied before sending; this is not an anonymisation guarantee. The translation uses the message exactly as submitted.',
      'ScamSaathi does not store your message or translation. Translation results stay in this browser tab memory only and are cleared when you change the message, clear the form, or leave the page.',
      'Translation only converts text between languages. It does not determine whether a message is fraudulent, verify a sender, check a link, or assign a risk classification.',
    ],
    checkboxLabel:
      'I understand and consent to sending this message to Sarvam Mayura for translation',
    requiredError:
      'Confirm your consent before sending the message to Sarvam Mayura for translation.',
  },
  error: {
    heading: 'Translation could not be completed',
    referencePrefix: 'Reference: ',
    noFallbackNote:
      'Your original message was not changed and no demonstration translation was substituted. You can edit the message or retry manually.',
    retryLabel: 'Try Again',
    retryingLabel: 'Retrying...',
  },
  result: {
    heading: 'Translation Result',
    tag: 'Sarvam Mayura · automated translation',
    originalLabel: 'ORIGINAL MESSAGE',
    translatedLabel: 'Translated text',
    originalBadge: 'Unchanged — as entered',
    copyLabel: 'Copy translated text',
    copiedToast: 'Translated text copied to clipboard.',
    copyFailedToast:
      'Copy failed — select the translated text shown above instead.',
    clearLabel: 'Clear Translation',
    sourceLabel: 'Detected source language',
    targetLabel: 'Target language',
    modelLabel: 'Model',
    disclaimer:
      'Translation generated by Sarvam Mayura. Automated translations may contain errors. Review the original message before taking action.',
    separationNote:
      'Translation is text conversion only. It does not determine whether a message is fraudulent, verify the sender, check a link, or assign a risk classification. Your original message remains unchanged.',
    analysisChoiceLegend: 'Text to analyze with Sarvam 105B',
    analysisChoiceOriginalLabel: 'Analyze original message',
    analysisChoiceOriginalDescription:
      'Sends your original message for AI analysis. Your original message also remains your Observed Facts.',
    analysisChoiceTranslatedLabel: 'Analyze translated text',
    analysisChoiceTranslatedDescription:
      'Sends the Sarvam Mayura translated text for AI analysis instead. Your original message is preserved separately as Observed Facts, and analysis consent is required again.',
    translatedInputNoteLabel: 'Analysis input: Translated text (Sarvam Mayura).',
    translatedInputNoteBody:
      'The AI analysis will be based on the translated text, not the original message. Your original message remains preserved as user-provided evidence.',
  },
} as const;
