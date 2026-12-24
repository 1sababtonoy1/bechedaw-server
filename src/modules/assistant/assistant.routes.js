import { Router } from 'express';
import { z } from 'zod';
import { env } from '../../config/env.js';
import { requireAuth } from '../../middleware/auth.js';
import { assistantLimiter } from '../../middleware/rateLimit.js';
import { validate } from '../../middleware/validate.js';
import { trimmed } from '../../utils/validation.js';
import { chat } from './assistant.service.js';

const chatBody = z.strictObject({
  messages: z
    .array(
      z.strictObject({
        role: z.enum(['user', 'assistant']),
        content: trimmed('Message', 1, 1000),
      }),
    )
    .min(1, 'Write a message first')
    .max(40)
    // Recent context is enough and keeps requests small.
    .transform((messages) => messages.slice(-10))
    .refine((messages) => messages.at(-1).role === 'user', 'Write a message first'),
});

// /api/assistant
export const assistantRoutes = Router().post(
  '/chat',
  assistantLimiter,
  ...(env.assistantRequiresLogin ? [requireAuth] : []),
  validate({ body: chatBody }),
  async (req, res) => {
    res.json({ success: true, data: await chat(req.valid.body.messages) });
  },
);
