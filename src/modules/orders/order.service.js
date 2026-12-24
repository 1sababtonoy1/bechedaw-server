import { REFUND_WINDOW_DAYS } from '../../config/constants.js';
import { collections, withTransaction } from '../../config/db.js';
import { ApiError } from '../../utils/ApiError.js';
import { onSaleFilter } from '../listings/listing.query.js';
import { createNotification } from '../notifications/notification.service.js';
import {
  cancelPendingOrder,
  checkoutDeadline,
  newPayment,
  openStripeSession,
  refundInStripe,
  syncPendingOrders,
} from '../payments/payment.service.js';

const DUPLICATE_KEY = 11000;
const beingBought = () => new ApiError(409, 'Another buyer is paying for this item right now');

export async function checkout(buyer, { listingId, shippingAddress }) {
  // Frees the item if its last checkout ran out, and settles late payments.
  await syncPendingOrders({ listingId });

  const earlier = await collections.orders.findOne({
    listingId,
    buyerId: buyer._id,
    status: 'pending',
  });
  // Starting again replaces the buyer's own unfinished checkout.
  if (earlier && !(await cancelPendingOrder(earlier)).cancelled) {
    throw new ApiError(409, 'You have already paid for this item');
  }

  const available = { _id: listingId, ...(await onSaleFilter()) };
  const { order, payment } = await withTransaction(async (session) => {
    const now = new Date();
    const expiresAt = checkoutDeadline();
    const listing = await collections.listings.findOneAndUpdate(
      { ...available, $or: [{ reservedUntil: null }, { reservedUntil: { $lte: now } }] },
      { $set: { reservedBy: buyer._id, reservedUntil: expiresAt } },
      { session },
    );
    if (!listing) {
      const exists = await collections.listings.findOne(available, { session });
      throw exists ? beingBought() : new ApiError(404, 'This item is no longer available');
    }
    if (listing.sellerId.equals(buyer._id)) {
      throw new ApiError(400, 'You cannot buy your own listing');
    }

    const newOrder = {
      buyerId: buyer._id,
      sellerId: listing.sellerId,
      listingId,
      // A copy, so later edits or removal never change order history.
      listing: {
        title: listing.title,
        image: listing.images[0],
        condition: listing.condition,
        location: listing.location,
      },
      amount: listing.price,
      status: 'pending',
      paymentStatus: 'unpaid',
      shippingAddress,
      refund: null,
      timeline: [{ status: 'pending', at: now }],
      expiresAt,
      deliveredAt: null,
      createdAt: now,
      updatedAt: now,
    };
    await collections.orders.insertOne(newOrder, { session });
    const firstPayment = newPayment(newOrder._id, newOrder.amount);
    await collections.payments.insertOne(firstPayment, { session });
    return { order: newOrder, payment: firstPayment };
  }).catch((error) => {
    throw error.code === DUPLICATE_KEY ? beingBought() : error;
  });

  try {
    const { url } = await openStripeSession(order, payment, buyer);
    return { orderId: order._id, url };
  } catch (error) {
    console.error('Stripe session failed:', error.message);
    await cancelPendingOrder(order);
    throw new ApiError(502, 'The payment page could not be opened. You were not charged.');
  }
}

export async function cancel(order) {
  if (order.status !== 'pending') {
    throw new ApiError(409, 'Paid orders cannot be cancelled. Request a refund instead.');
  }
  const { cancelled } = await cancelPendingOrder(order);
  if (!cancelled) {
    throw new ApiError(409, 'This order was just paid. Request a refund instead.');
  }
}

async function moveTo(order, { from, status, set = {}, by, notification }) {
  const now = new Date();
  const updated = await collections.orders.findOneAndUpdate(
    {
      _id: order._id,
      status: from,
      paymentStatus: 'paid',
      'refund.status': { $nin: ['requested', 'processing'] },
    },
    {
      $set: { status, updatedAt: now, ...set },
      $push: { timeline: { status, at: now, by } },
    },
    { returnDocument: 'after' },
  );
  if (!updated) return null;
  await createNotification(notification);
  return updated;
}

const refundOpen = (order) => ['requested', 'processing'].includes(order.refund?.status);

export async function ship(order) {
  const updated = await moveTo(order, {
    from: 'confirmed',
    status: 'shipped',
    by: 'seller',
    notification: {
      userId: order.buyerId,
      type: 'order-shipped',
      title: 'Order shipped',
      message: `${order.listing.title} is on its way.`,
      link: `/dashboard/user/orders/${order._id}`,
    },
  });
  if (!updated) {
    throw new ApiError(
      409,
      refundOpen(order)
        ? 'The buyer asked for a refund. Wait for the admin decision before shipping.'
        : 'Only paid orders waiting for shipment can be shipped',
    );
  }
  return updated;
}

// Buyers and sellers can both do this; the timeline records who did.
export async function deliver(order, by) {
  const updated = await moveTo(order, {
    from: 'shipped',
    status: 'delivered',
    by,
    set: { deliveredAt: new Date() },
    notification:
      by === 'buyer'
        ? {
            userId: order.sellerId,
            type: 'order-delivered',
            title: 'Order delivered',
            message: `The buyer received ${order.listing.title}.`,
            link: '/dashboard/seller/sales',
          }
        : {
            userId: order.buyerId,
            type: 'order-delivered',
            title: 'Order marked as delivered',
            message: `Leave a review for ${order.listing.title}.`,
            link: `/dashboard/user/orders/${order._id}`,
          },
  });
  if (!updated) {
    throw new ApiError(
      409,
      refundOpen(order)
        ? 'A refund request is open for this order'
        : 'Only shipped orders can be marked as delivered',
    );
  }
  return updated;
}

export async function requestRefund(order, reason) {
  if (order.paymentStatus !== 'paid') throw new ApiError(409, 'Only paid orders can be refunded');
  if (order.refund) throw new ApiError(409, 'A refund was already requested for this order');
  const windowEnd = order.deliveredAt?.getTime() + REFUND_WINDOW_DAYS * 24 * 60 * 60 * 1000;
  if (windowEnd < Date.now()) {
    throw new ApiError(409, `Refunds can be requested within ${REFUND_WINDOW_DAYS} days of delivery`);
  }

  const refund = {
    status: 'requested',
    reason,
    requestedAt: new Date(),
    resolvedBy: null,
    resolvedAt: null,
    adminNote: '',
  };
  const updated = await collections.orders.findOneAndUpdate(
    { _id: order._id, paymentStatus: 'paid', refund: null },
    { $set: { refund, updatedAt: new Date() } },
    { returnDocument: 'after' },
  );
  if (!updated) throw new ApiError(409, 'A refund was already requested for this order');

  await createNotification({
    userId: order.sellerId,
    type: 'refund-requested',
    title: 'Refund requested',
    message: `The buyer of ${order.listing.title} asked for a refund. An admin will decide.`,
    link: '/dashboard/seller/sales',
  });
  return updated;
}

async function notifyRefund(order, approved, note, session) {
  const reason = note ? ` ${note}` : '';
  await createNotification(
    {
      userId: order.buyerId,
      type: approved ? 'refund-approved' : 'refund-rejected',
      title: approved ? 'Refund approved' : 'Refund not approved',
      message: `${order.listing.title}:${approved ? ' your payment was returned.' : ''}${reason}`,
      link: `/dashboard/user/orders/${order._id}`,
    },
    session,
  );
  await createNotification(
    {
      userId: order.sellerId,
      type: approved ? 'refund-approved' : 'refund-rejected',
      title: approved ? 'Order refunded' : 'Refund request rejected',
      message: approved
        ? `The payment for ${order.listing.title} was returned to the buyer.`
        : `The order for ${order.listing.title} continues.`,
      link: '/dashboard/seller/sales',
    },
    session,
  );
}

async function rejectRefund(orderId, adminId, note) {
  const now = new Date();
  const order = await collections.orders.findOneAndUpdate(
    { _id: orderId, 'refund.status': 'requested' },
    {
      $set: {
        'refund.status': 'rejected',
        'refund.adminNote': note,
        'refund.resolvedBy': adminId,
        'refund.resolvedAt': now,
        updatedAt: now,
      },
    },
    { returnDocument: 'after' },
  );
  if (!order) throw new ApiError(409, 'This order has no open refund request');
  await notifyRefund(order, false, note);
  return order;
}

async function approveRefund(orderId, adminId, note) {
  // "processing" blocks a rejection while Stripe works. It can be retried,
  // because Stripe treats the repeated refund as the same one.
  const order = await collections.orders.findOneAndUpdate(
    { _id: orderId, paymentStatus: 'paid', 'refund.status': { $in: ['requested', 'processing'] } },
    { $set: { 'refund.status': 'processing' } },
    { returnDocument: 'after' },
  );
  if (!order) throw new ApiError(409, 'This order has no open refund request');

  const payment = await collections.payments.findOne({ orderId, status: 'paid' });
  if (!payment?.gatewayResponse?.paymentIntent) {
    await collections.orders.updateOne({ _id: orderId }, { $set: { 'refund.status': 'requested' } });
    throw new ApiError(409, 'This order has no Stripe payment to refund');
  }
  try {
    await refundInStripe(payment);
  } catch (error) {
    // Money already returned, for example from the Stripe dashboard, is fine.
    if (error.code !== 'charge_already_refunded') {
      console.error('Stripe refund failed:', error.message);
      await collections.orders.updateOne(
        { _id: orderId, 'refund.status': 'processing' },
        { $set: { 'refund.status': 'requested' } },
      );
      throw new ApiError(502, 'Stripe could not process the refund. Try again.');
    }
  }

  return withTransaction(async (session) => {
    const now = new Date();
    const refunded = await collections.orders.findOneAndUpdate(
      { _id: orderId, paymentStatus: 'paid' },
      {
        $set: {
          status: 'refunded',
          paymentStatus: 'refunded',
          'refund.status': 'approved',
          'refund.adminNote': note,
          'refund.resolvedBy': adminId,
          'refund.resolvedAt': now,
          updatedAt: now,
        },
        $push: { timeline: { status: 'refunded', at: now, by: 'admin' } },
      },
      { session, returnDocument: 'after' },
    );
    if (!refunded) throw new ApiError(409, 'This order was already refunded');
    await collections.payments.updateOne(
      { _id: payment._id },
      { $set: { status: 'refunded', refundedAt: now } },
      { session },
    );
    // The seller still has an item that never shipped, so it goes back on sale.
    if (order.status === 'confirmed') {
      await collections.listings.updateOne(
        { _id: order.listingId, status: 'sold' },
        { $set: { status: 'active', updatedAt: now } },
        { session },
      );
    }
    await notifyRefund(refunded, true, note, session);
    return refunded;
  });
}

export const resolveRefund = (orderId, adminId, { decision, note }) =>
  decision === 'approve'
    ? approveRefund(orderId, adminId, note)
    : rejectRefund(orderId, adminId, note);
