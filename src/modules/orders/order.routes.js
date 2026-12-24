import { Router } from 'express';
import { collections } from '../../config/db.js';
import { requireAuth, requireOwner, requireRole } from '../../middleware/auth.js';
import { checkoutLimiter } from '../../middleware/rateLimit.js';
import { validate } from '../../middleware/validate.js';
import { idParams } from '../../utils/validation.js';
import { createReview } from '../reviews/review.controller.js';
import { reviewBody } from '../reviews/review.validation.js';
import * as controller from './order.controller.js';
import {
  adminOrdersQuery,
  checkoutBody,
  listOrdersQuery,
  refundDecisionBody,
  refundRequestBody,
} from './order.validation.js';

const byId = validate({ params: idParams });
const asBuyer = requireOwner(collections.orders, 'buyerId', 'Order');
// Sellers never see unpaid checkouts, which hold a buyer's address.
const asSeller = requireOwner(
  {
    findOne: (filter) =>
      collections.orders.findOne({ ...filter, paymentStatus: { $in: ['paid', 'refunded'] } }),
  },
  'sellerId',
  'Order',
);

// /api/orders: the buyer's side. Sellers are buyers here too.
export const orderRoutes = Router()
  .use(requireAuth, requireRole('user', 'seller'))
  .get('/', validate({ query: listOrdersQuery }), controller.listPurchases)
  .post('/checkout', checkoutLimiter, validate({ body: checkoutBody }), controller.checkout)
  .get('/:id', byId, asBuyer, controller.getOne)
  .get('/:id/payment-link', byId, asBuyer, controller.resumePayment)
  .patch('/:id/cancel', byId, asBuyer, controller.cancel)
  .patch('/:id/deliver', byId, asBuyer, controller.deliver('buyer'))
  .post(
    '/:id/refund-request',
    validate({ params: idParams, body: refundRequestBody }),
    asBuyer,
    controller.requestRefund,
  )
  .post('/:id/review', validate({ params: idParams, body: reviewBody }), asBuyer, createReview);

// /api/seller/orders, behind requireAuth and requireApprovedSeller
export const sellerOrderRoutes = Router()
  .get('/', validate({ query: listOrdersQuery }), controller.listSales)
  .get('/:id', byId, asSeller, controller.getOne)
  .patch('/:id/ship', byId, asSeller, controller.ship)
  .patch('/:id/deliver', byId, asSeller, controller.deliver('seller'));

// /api/admin/orders, behind requireAuth and requireRole('admin')
export const adminOrderRoutes = Router()
  .get('/', validate({ query: adminOrdersQuery }), controller.listAll)
  .get('/:id', byId, controller.getForAdmin)
  .patch(
    '/:id/refund',
    validate({ params: idParams, body: refundDecisionBody }),
    controller.resolveRefund,
  );
