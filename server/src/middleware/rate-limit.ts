import type { RequestHandler } from 'express';
import { toErrorEnvelope } from '../utils/safe-errors.js';

export interface RateLimitOptions {
  windowMs: number;
  max: number;
  now?: () => number;
}

interface Bucket {
  count: number;
  resetAt: number;
}

/**
 * Small in-memory fixed-window rate limiter keyed by client IP.
 * Intended for a single backend instance in this phase; a shared store is needed if scaled out.
 */
export function createRateLimitMiddleware(options: RateLimitOptions): RequestHandler {
  const buckets = new Map<string, Bucket>();
  const now = options.now ?? (() => Date.now());

  return (req, res, next) => {
    const current = now();
    const key = req.ip || req.socket.remoteAddress || 'unknown';
    const existing = buckets.get(key);
    const bucket =
      existing && existing.resetAt > current
        ? existing
        : { count: 0, resetAt: current + options.windowMs };

    if (bucket.count >= options.max) {
      const retryAfterSeconds = Math.max(1, Math.ceil((bucket.resetAt - current) / 1000));
      res.setHeader('Retry-After', String(retryAfterSeconds));
      res
        .status(429)
        .json(
          toErrorEnvelope(
            req.requestId,
            'RATE_LIMIT_EXCEEDED',
            'Too many AI requests. Please wait and try again.',
          ),
        );
      return;
    }

    bucket.count += 1;
    buckets.set(key, bucket);

    if (buckets.size > 1000) {
      for (const [bucketKey, value] of buckets) {
        if (value.resetAt <= current) buckets.delete(bucketKey);
      }
    }

    next();
  };
}
