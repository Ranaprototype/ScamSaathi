import { Router } from 'express';
import type { AppConfig } from '../config/env.js';
import { createDocumentController } from '../controllers/document.controller.js';
import { createDocumentStatusController } from '../controllers/document.controller.js';
import { createDocumentResultsController } from '../controllers/document.controller.js';
import { createRateLimitMiddleware } from '../middleware/rate-limit.js';
import type { DocumentService } from '../services/document.service.js';

export function createDocumentRouter(
  documentService: DocumentService,
  config: AppConfig,
): Router {
  const router = Router();
  // One shared per-IP bucket protects all paid AI endpoints from abuse.
  const rateLimit = createRateLimitMiddleware({
    windowMs: config.rateLimitWindowMs,
    max: config.rateLimitMax,
  });

  const [uploadMiddleware, submitHandler] = createDocumentController(
    documentService,
    config.maxDocumentSizeBytes,
  );

  router.post(
    '/parse-document',
    rateLimit,
    uploadMiddleware,
    submitHandler,
  );

  router.get(
    '/parse-document/:jobId/status',
    rateLimit,
    createDocumentStatusController(documentService),
  );

  router.get(
    '/parse-document/:jobId/results',
    rateLimit,
    createDocumentResultsController(documentService),
  );

  return router;
}
