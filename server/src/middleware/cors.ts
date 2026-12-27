import type { RequestHandler } from 'express';
import { toErrorEnvelope } from '../utils/safe-errors.js';

/**
 * Strict CORS allowlist. Requests without an Origin header (curl, server-to-server, health
 * checks) are allowed; browser cross-origin requests must match a configured origin.
 */
export function corsMiddleware(allowedOrigins: string[]): RequestHandler {
  const allowed = new Set(allowedOrigins);

  return (req, res, next) => {
    const origin = req.headers.origin;
    res.setHeader('Vary', 'Origin');

    if (typeof origin === 'string' && origin.length > 0) {
      if (!allowed.has(origin)) {
        res
          .status(403)
          .json(toErrorEnvelope(req.requestId, 'FORBIDDEN', 'Origin is not allowed.'));
        return;
      }
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Access-Control-Allow-Methods', 'GET,POST,OPTIONS');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
      res.setHeader('Access-Control-Max-Age', '600');
    }

    if (req.method === 'OPTIONS') {
      res.status(204).end();
      return;
    }

    next();
  };
}
