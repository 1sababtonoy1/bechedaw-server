import { rateLimit } from 'express-rate-limit';
import { env } from '../config/env.js';

// Local test runs send many requests from one address.
const scale = env.isProduction ? 1 : 20;

const limiter = (windowMs, limit, message) =>
  rateLimit({
    windowMs,
    limit: limit * scale,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    message: { success: false, message },
  });

export const apiLimiter = limiter(60 * 1000, 300, 'Too many requests. Please slow down.');
export const viewLimiter = limiter(60 * 1000, 30, 'Too many requests. Please slow down.');
export const uploadLimiter = limiter(10 * 60 * 1000, 40, 'Too many uploads. Please wait a while.');
export const checkoutLimiter = limiter(10 * 60 * 1000, 20, 'Too many checkout attempts.');
export const assistantLimiter = limiter(
  60 * 1000,
  12,
  'You are sending messages quickly. Please wait a minute.',
);
export const applicationLimiter = limiter(
  60 * 60 * 1000,
  10,
  'Too many applications sent. Please try again in an hour.',
);
