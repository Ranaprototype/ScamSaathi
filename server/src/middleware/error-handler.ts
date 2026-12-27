import type { ErrorRequestHandler, RequestHandler } from 'express';
import type { Logger } from '../utils/logger.js';
import { AppError, toErrorEnvelope } from '../utils/safe-errors.js';

interface BodyParserErrorLike {
  type?: string;
  status?: number;
  statusCode?: number;
  code?: string;
  name?: string;
}

export const notFoundHandler: RequestHandler = (req, res) => {
  res.status(404).json(toErrorEnvelope(req.requestId, 'NOT_FOUND', 'Endpoint not found.'));
};

export function createErrorHandler(logger: Logger): ErrorRequestHandler {
  return (error, req, res, _next) => {
    if (res.headersSent) {
      res.end();
      return;
    }

    const requestId = req.requestId || 'unknown';

    if (error instanceof AppError) {
      if (error.statusCode >= 500) {
        logger.error('request_failed', {
          requestId,
          method: req.method,
          path: req.path,
          status: error.statusCode,
          code: error.code,
        });
      }
      res
        .status(error.statusCode)
        .json(toErrorEnvelope(requestId, error.code, error.message));
      return;
    }

    const candidate = error as BodyParserErrorLike;
    if (candidate?.type === 'entity.parse.failed') {
      const isTranscriptionRoute =
        (req.originalUrl ?? '').split('?')[0] === '/api/ai/transcribe-audio';
      const isTranslationRoute =
        (req.originalUrl ?? '').split('?')[0] === '/api/ai/translate-message';
      res
        .status(400)
        .json(
          toErrorEnvelope(
            requestId,
            isTranscriptionRoute
              ? 'TRANSCRIPTION_INVALID_INPUT'
              : isTranslationRoute
                ? 'TRANSLATION_INVALID_INPUT'
                : 'INVALID_INPUT',
            'Request body must be valid JSON.',
          ),
        );
      return;
    }
    if (
      candidate?.type === 'entity.too.large' ||
      candidate?.status === 413 ||
      candidate?.statusCode === 413 ||
      candidate?.code === 'LIMIT_FILE_SIZE'
    ) {
      const isTranscriptionRoute =
        (req.originalUrl ?? '').split('?')[0] === '/api/ai/transcribe-audio';
      const isDocumentRoute =
        (req.originalUrl ?? '').split('?')[0] === '/api/ai/parse-document';
      res
        .status(413)
        .json(
          toErrorEnvelope(
            requestId,
            isDocumentRoute
              ? 'DOCUMENT_TOO_LARGE'
              : isTranscriptionRoute
                ? 'TRANSCRIPTION_TOO_LARGE'
                : 'PAYLOAD_TOO_LARGE',
            'Request body is too large.',
          ),
        );
      return;
    }

    logger.error('unhandled_error', {
      requestId,
      method: req.method,
      path: req.path,
      errorName: candidate?.name ?? 'Error',
    });
    res
      .status(500)
      .json(
        toErrorEnvelope(requestId, 'INTERNAL_ERROR', 'An unexpected error occurred.'),
      );
  };
}
