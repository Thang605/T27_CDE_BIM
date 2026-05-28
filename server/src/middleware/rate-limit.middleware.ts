import type { Request, Response, NextFunction } from 'express';

interface Bucket { count: number; resetAt: number }

export function createRateLimit(opts: {
  windowMs: number;
  max: number;
  keyFn?: (req: Request) => string;
  message?: string;
}) {
  const buckets = new Map<string, Bucket>();

  setInterval(() => {
    const now = Date.now();
    for (const [k, v] of buckets) if (now > v.resetAt) buckets.delete(k);
  }, opts.windowMs).unref();

  return (req: Request, res: Response, next: NextFunction) => {
    const key = (opts.keyFn?.(req)) ?? req.ip ?? 'unknown';
    const now = Date.now();
    const bucket = buckets.get(key);

    if (!bucket || now > bucket.resetAt) {
      buckets.set(key, { count: 1, resetAt: now + opts.windowMs });
      next();
      return;
    }

    bucket.count++;
    if (bucket.count > opts.max) {
      res.status(429).json({
        error: opts.message ?? 'Too many requests',
        retryAfter: Math.ceil((bucket.resetAt - now) / 1000),
      });
      return;
    }
    next();
  };
}
