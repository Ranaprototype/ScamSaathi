import express, { type Express } from 'express';
import type { AppConfig } from './config/env.js';
import { createAnalysisRouter } from './routes/analysis.routes.js';
import { createHealthRouter } from './routes/health.routes.js';
import { createErrorHandler, notFoundHandler } from './middleware/error-handler.js';
import { corsMiddleware } from './middleware/cors.js';
import { requestIdMiddleware } from './middleware/request-id.js';
import { AnalysisService } from './services/analysis.service.js';
import { SarvamService } from './services/sarvam.service.js';
import { TranslationService } from './services/translation.service.js';
import { TranscriptionService } from './services/transcription.service.js';
import { DocumentService } from './services/document.service.js';
import { createConsoleLogger, type Logger } from './utils/logger.js';

export interface CreateAppOptions {
  config: AppConfig;
  logger?: Logger;
  sarvamService?: SarvamService;
}

export function createApp(options: CreateAppOptions): Express {
  const { config } = options;
  const logger = options.logger ?? createConsoleLogger();
  const sarvamService =
    options.sarvamService ??
    new SarvamService({
      apiKey: config.sarvamApiKey,
      baseUrl: config.sarvamBaseUrl,
      model: config.sarvamModel,
      timeoutMs: config.sarvamTimeoutMs,
      maxRetries: config.sarvamMaxRetries,
      retryBaseDelayMs: config.sarvamRetryBaseDelayMs,
      logger,
    });
  const analysisService = new AnalysisService(sarvamService, config);
  const translationService = new TranslationService(sarvamService);
  const transcriptionService = new TranscriptionService(sarvamService);
  const documentService = new DocumentService(sarvamService);

  const app = express();
  app.disable('x-powered-by');

  app.use(requestIdMiddleware);

  // Metadata-only request completion logging. Never log request bodies, query strings, headers,
  // raw messages, provider responses, or credentials.
  app.use((req, res, next) => {
    const startedAt = process.hrtime.bigint();
    res.on('finish', () => {
      const durationMs = Number(process.hrtime.bigint() - startedAt) / 1_000_000;
      logger.info('request_completed', {
        requestId: req.requestId,
        method: req.method,
        path: req.path,
        status: res.statusCode,
        durationMs: Math.round(durationMs),
      });
    });
    next();
  });

  app.use(corsMiddleware(config.corsOrigins));
  app.use(
    express.json({
      limit: config.requestBodyLimitBytes,
      strict: true,
      type: 'application/json',
    }),
  );

  app.use('/api/health', createHealthRouter());
  app.use(
    '/api/ai',
    createAnalysisRouter(
      analysisService,
      translationService,
      transcriptionService,
      documentService,
      config,
    ),
  );

  app.use(notFoundHandler);
  app.use(createErrorHandler(logger));

  return app;
}
