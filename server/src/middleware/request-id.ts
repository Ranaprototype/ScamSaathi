import { randomUUID } from 'node:crypto';
import type { RequestHandler } from 'express';

/** Assigns a request correlation ID to every request and response. */
export const requestIdMiddleware: RequestHandler = (req, res, next) => {
  const requestId = randomUUID();
  req.requestId = requestId;
  res.setHeader('X-Request-Id', requestId);
  next();
};
