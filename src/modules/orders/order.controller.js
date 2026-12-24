import { ApiError } from '../../utils/ApiError.js';
import { getOpenSessionUrl, syncPendingOrders } from '../payments/payment.service.js';
import * as query from './order.query.js';
import * as service from './order.service.js';

const sendPage = (res, { items, meta }) => res.json({ success: true, data: items, meta });

export async function checkout(req, res) {
  const data = await service.checkout(req.user, req.valid.body);
  res.status(201).json({ success: true, message: 'Order created', data });
}

const listFor = (ownerField) => async (req, res) => {
  const owner = { [ownerField]: req.user._id };
  await syncPendingOrders(owner);
  const { status, ...page } = req.valid.query;
  sendPage(res, await query.listOrders({ ...owner, ...(status && { status }) }, page));
};

export const listPurchases = listFor('buyerId');

// Sellers only see orders that were paid at some point.
export async function listSales(req, res) {
  await syncPendingOrders({ sellerId: req.user._id });
  const { status, ...page } = req.valid.query;
  const match = {
    sellerId: req.user._id,
    paymentStatus: { $in: ['paid', 'refunded'] },
    ...(status && { status }),
  };
  sendPage(res, await query.listOrders(match, page));
}

export async function listAll(req, res) {
  sendPage(res, await query.listForAdmin(req.valid.query));
}

export async function getOne(req, res) {
  if (req.resource.status === 'pending') await syncPendingOrders({ _id: req.resource._id });
  res.json({ success: true, data: await query.getDetails(req.resource._id) });
}

export async function getForAdmin(req, res) {
  const data = await query.getDetails(req.valid.params.id);
  if (!data) throw new ApiError(404, 'Order not found');
  res.json({ success: true, data });
}

export async function resumePayment(req, res) {
  res.json({ success: true, data: { url: await getOpenSessionUrl(req.resource) } });
}

export async function cancel(req, res) {
  await service.cancel(req.resource);
  res.json({ success: true, message: 'Order cancelled' });
}

export async function ship(req, res) {
  const data = await service.ship(req.resource);
  res.json({ success: true, message: 'Order marked as shipped', data });
}

export const deliver = (by) => async (req, res) => {
  const data = await service.deliver(req.resource, by);
  res.json({ success: true, message: 'Order marked as delivered', data });
};

export async function requestRefund(req, res) {
  const data = await service.requestRefund(req.resource, req.valid.body.reason);
  res.status(201).json({ success: true, message: 'Refund requested', data });
}

export async function resolveRefund(req, res) {
  const { decision } = req.valid.body;
  const data = await service.resolveRefund(req.valid.params.id, req.user._id, req.valid.body);
  const message = decision === 'approve' ? 'Refund approved' : 'Refund rejected';
  res.json({ success: true, message, data });
}
