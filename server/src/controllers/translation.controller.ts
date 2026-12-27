import type { RequestHandler } from 'express';
import {
  MAYURA_MAX_INPUT_LENGTH,
  isUnsupportedMayuraLanguage,
  translateMessageRequestSchema,
} from '../schemas/translation.schema.js';
import type { TranslationService } from '../services/translation.service.js';
import { AppError } from '../utils/safe-errors.js';

const SUPPORTED_TARGET_LANGUAGES_MESSAGE =
  'Sarvam Mayura supports 11 languages for translation: Bengali (bn-IN), English (en-IN), Gujarati (gu-IN), Hindi (hi-IN), Kannada (kn-IN), Malayalam (ml-IN), Marathi (mr-IN), Odia (od-IN), Punjabi (pa-IN), Tamil (ta-IN), and Telugu (te-IN).';

function hasOwn(record: Record<string, unknown>, key: string): boolean {
  return Object.prototype.hasOwnProperty.call(record, key);
}

export function createTranslationController(
  translationService: TranslationService,
): RequestHandler {
  return async (req, res, next) => {
    try {
      const raw: unknown = req.body;
      if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) {
        throw new AppError(
          'TRANSLATION_INVALID_INPUT',
          400,
          'Request body must be a JSON object.',
        );
      }

      const record = raw as Record<string, unknown>;
      if (!hasOwn(record, 'consent') || record.consent === false) {
        throw new AppError(
          'TRANSLATION_CONSENT_REQUIRED',
          400,
          'Explicit consent is required before sending a message for translation.',
        );
      }

      if (
        typeof record.input === 'string' &&
        record.input.length > MAYURA_MAX_INPUT_LENGTH
      ) {
        throw new AppError(
          'TRANSLATION_TOO_LONG',
          400,
          `Message is too long to translate. Sarvam Mayura supports up to ${MAYURA_MAX_INPUT_LENGTH} characters per request.`,
        );
      }

      if (isUnsupportedMayuraLanguage(record.sourceLanguage, 'source')) {
        throw new AppError(
          'TRANSLATION_UNSUPPORTED_LANGUAGE',
          400,
          `The selected source language is currently unavailable for Sarvam Mayura translation. ${SUPPORTED_TARGET_LANGUAGES_MESSAGE} Automatic detection (auto) is also supported for the source language.`,
        );
      }

      if (record.targetLanguage === 'auto') {
        throw new AppError(
          'TRANSLATION_UNSUPPORTED_LANGUAGE',
          400,
          `Automatic language detection (auto) is not a valid target language. Choose a supported target language. ${SUPPORTED_TARGET_LANGUAGES_MESSAGE}`,
        );
      }

      if (isUnsupportedMayuraLanguage(record.targetLanguage, 'target')) {
        throw new AppError(
          'TRANSLATION_UNSUPPORTED_LANGUAGE',
          400,
          `The selected target language is currently unavailable for Sarvam Mayura translation. ${SUPPORTED_TARGET_LANGUAGES_MESSAGE}`,
        );
      }

      const parsed = translateMessageRequestSchema.safeParse(raw);
      if (!parsed.success) {
        throw new AppError(
          'TRANSLATION_INVALID_INPUT',
          400,
          `Provide a message between 1 and ${MAYURA_MAX_INPUT_LENGTH} characters, a supported source and target language, valid translation options, and explicit consent.`,
        );
      }

      const result = await translationService.translateMessage(parsed.data, req.requestId);
      res.status(200).json(result);
    } catch (error) {
      next(error);
    }
  };
}
