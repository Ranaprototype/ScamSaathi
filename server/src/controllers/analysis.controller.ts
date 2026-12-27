import type { RequestHandler } from 'express';
import type { AppConfig } from '../config/env.js';
import { createAnalyzeMessageRequestSchema } from '../schemas/analysis.schema.js';
import type { AnalysisService } from '../services/analysis.service.js';
import { AppError } from '../utils/safe-errors.js';

export function createAnalysisController(
  analysisService: AnalysisService,
  config: AppConfig,
): RequestHandler {
  const requestSchema = createAnalyzeMessageRequestSchema(config.maxMessageLength);

  return async (req, res, next) => {
    try {
      const raw: unknown = req.body;
      if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) {
        throw new AppError('INVALID_INPUT', 400, 'Request body must be a JSON object.');
      }

      const record = raw as Record<string, unknown>;
      if (!Object.prototype.hasOwnProperty.call(record, 'consent') || record.consent === false) {
        throw new AppError(
          'CONSENT_REQUIRED',
          400,
          'Explicit consent is required before sending a message for AI analysis.',
        );
      }

      const parsed = requestSchema.safeParse(raw);
      if (!parsed.success) {
        throw new AppError(
          'INVALID_INPUT',
          400,
          `Enter a message between 1 and ${config.maxMessageLength} characters, choose a supported language, and provide explicit consent.`,
        );
      }

      const result = await analysisService.analyzeMessage(parsed.data, req.requestId);
      res.status(200).json(result);
    } catch (error) {
      next(error);
    }
  };
}
