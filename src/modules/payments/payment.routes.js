import express, { Router } from 'express';
import { z } from 'zod';
import { PAYMENT_STATUSES } from '../../config/constants.js';
import { env } from '../../config/env.js';
import { requireAuth } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import { ApiError } from '../../utils/ApiError.js';
import { pageQuery } from '../../utils/validation.js';
import { listPayments } from './payment.query.js';
import { confirmPayment, handleWebhook } from './payment.service.js';

const listQuery = z.object({
  ...pageQuery,
  status: z.enum(PAYMENT_STATUSES).optional(),
  search: z.string().trim().max(100).optional(),
});

const list = (orderMatch) => async (req, res) => {
  const { items, meta } = await listPayments({ ...req.valid.query, orderMatch: orderMatch(req) });
  res.json({ success: true, data: items, meta });
};

// Stripe sends the buyer's browser here. Only the session id is used, and
// the outcome is always looked up at Stripe.
async function callback(req, res) {
  const result = (path, params) =>
    res.redirect(303, `${env.clientUrl}/payment/${path}?${new URLSearchParams(params)}`);
  try {
    const payment = await confirmPayment(String(req.query.session_id ?? ''));
    const orderId = payment.orderId.toString();
    return result(payment.status === 'paid' ? 'success' : 'failed', { orderId });
  } catch (error) {
    console.error('Payment callback:', error.message);
    return result('failed', {});
  }
}

async function webhook(req, res) {
  if (!env.stripeWebhookSecret) throw new ApiError(404, 'The webhook is not configured');
  await handleWebhook(req.body, req.headers['stripe-signature']);
  res.json({ received: true });
}

// /api/payments/webhook, mounted before the JSON parser: the signature covers
// the raw body.
export const webhookRoute = Router().post(
  '/',
  express.raw({ type: 'application/json', limit: '1mb' }),
  webhook,
);

// /api/payments
export const paymentRoutes = Router()
  .get('/callback', callback)
  .get(
    '/',
    requireAuth,
    validate({ query: listQuery }),
    list((req) => ({ buyerId: req.user._id })),
  );

// /api/seller/payments, behind requireAuth and requireApprovedSeller
export const sellerPaymentRoutes = Router().get(
  '/',
  validate({ query: listQuery }),
  list((req) => ({ sellerId: req.user._id })),
);

// /api/admin/transactions, behind requireAuth and requireRole('admin')
export const adminPaymentRoutes = Router().get(
  '/',
  validate({ query: listQuery }),
  list(() => ({})),
);
