import { z } from 'zod';
import { ORDER_PAYMENT_STATUSES, ORDER_STATUSES } from '../../config/constants.js';
import { objectId, pageQuery, phoneNumber, trimmed } from '../../utils/validation.js';

// Strict: an amount or price in the body is an error, not ignored.
export const checkoutBody = z.strictObject({
  listingId: objectId,
  shippingAddress: z.strictObject({
    fullName: trimmed('Full name', 2, 60),
    phone: phoneNumber,
    address: trimmed('Address', 5, 200),
    city: trimmed('City', 2, 60),
    note: z.string().trim().max(300, 'Note must be at most 300 characters').default(''),
  }),
});

export const listOrdersQuery = z.object({
  ...pageQuery,
  status: z.enum(ORDER_STATUSES).optional(),
});

export const adminOrdersQuery = z.object({
  ...pageQuery,
  search: z.string().trim().max(100).optional(),
  status: z.enum(ORDER_STATUSES).optional(),
  paymentStatus: z.enum(ORDER_PAYMENT_STATUSES).optional(),
  refund: z.enum(['requested', 'approved', 'rejected']).optional(),
  from: z.coerce.date().optional(),
  to: z.coerce.date().optional(),
  buyer: objectId.optional(),
  seller: objectId.optional(),
});

export const refundRequestBody = z.strictObject({ reason: trimmed('Reason', 10, 500) });

export const refundDecisionBody = z
  .strictObject({
    decision: z.enum(['approve', 'reject']),
    note: z.string().trim().max(300, 'Note must be at most 300 characters').default(''),
  })
  .refine(({ decision, note }) => decision === 'approve' || note.length >= 5, {
    path: ['note'],
    message: 'Tell the buyer why the refund was rejected',
  });
