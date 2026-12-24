import { rateLimit } from 'express-rate-limit';

const limiter = (windowMs, limit, message) =>
  rateLimit({
    windowMs,
    limit,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    message: { success: false, message },
  });

export const apiLimiter = limiter(60 * 1000, 300, 'Too many requests. Please slow down.');
export const applicationLimiter = limiter(
  60 * 60 * 1000,
  10,
  'Too many applications sent. Please try again in an hour.',
);
