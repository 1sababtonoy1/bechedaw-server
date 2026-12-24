import { randomBytes } from 'node:crypto';
import { ObjectId } from 'mongodb';
import { collections, withTransaction } from '../../config/db.js';
import { env } from '../../config/env.js';
import { ApiError } from '../../utils/ApiError.js';
import { createNotification } from '../notifications/notification.service.js';
import { CHECKOUT_MINUTES, CURRENCY, stripe, toMinorUnits } from './stripe.js';

const newTransactionId = () => `BD-${Date.now().toString(36)}-${randomBytes(6).toString('hex')}`.toUpperCase();

export const checkoutDeadline = () => new Date(Date.now() + CHECKOUT_MINUTES * 60 * 1000);

export function newPayment(orderId, amount) {
  return {
    orderId,
    transactionId: newTransactionId(),
    amount,
    method: 'stripe',
    status: 'pending',
    stripeSessionId: null,
    gatewayResponse: null,
    createdAt: new Date(),
  };
}

// The amount comes from the stored order, which copied it from the listing.
export async function openStripeSession(order, payment, buyer) {
  const session = await stripe.checkout.sessions.create(
    {
      mode: 'payment',
      allowed_payment_method_types: ['card'],
      customer_email: buyer.email,
      client_reference_id: order._id.toString(),
      metadata: { orderId: order._id.toString(), transactionId: payment.transactionId },
      line_items: [
        {
          quantity: 1,
          price_data: {
            currency: CURRENCY,
            unit_amount: toMinorUnits(order.amount),
            product_data: { name: order.listing.title, images: [order.listing.image] },
          },
        },
      ],
      expires_at: Math.floor(order.expiresAt.getTime() / 1000),
      success_url: `${env.apiUrl}/api/payments/callback?session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${env.clientUrl}/payment/cancelled?orderId=${order._id}`,
    },
    { idempotencyKey: `session-${payment.transactionId}` },
  );
  await collections.payments.updateOne(
    { _id: payment._id },
    { $set: { stripeSessionId: session.id } },
  );
  return session;
}

const summarize = (session) => ({
  sessionId: session.id,
  paymentIntent: session.payment_intent,
  paymentStatus: session.payment_status,
  amountTotal: session.amount_total,
  currency: session.currency,
  livemode: session.livemode,
});

export const refundInStripe = (payment) =>
  stripe.refunds.create(
    { payment_intent: payment.gatewayResponse.paymentIntent },
    { idempotencyKey: `refund-${payment.transactionId}` },
  );

// The buyer paid, but the order was closed in the meantime: return the money.
async function returnLatePayment(payment, gatewayResponse) {
  await refundInStripe({ ...payment, gatewayResponse });
  await collections.payments.updateOne(
    { _id: payment._id },
    { $set: { status: 'refunded', gatewayResponse } },
  );
}

// The only place an order becomes paid. The session is always read from
// Stripe, never from the request, and running it twice changes nothing.
export async function confirmPayment(sessionId) {
  const payment = await collections.payments.findOne({ stripeSessionId: sessionId });
  if (!payment) throw new ApiError(404, 'Payment not found');
  if (payment.status !== 'pending') return payment;

  const session = await stripe.checkout.sessions.retrieve(sessionId);
  if (session.payment_status !== 'paid') return payment;

  const matches =
    session.metadata?.transactionId === payment.transactionId &&
    session.currency === CURRENCY &&
    session.amount_total === toMinorUnits(payment.amount) &&
    session.livemode === false;
  if (!matches) {
    console.error(`Payment ${payment.transactionId} does not match its Stripe session`);
    throw new ApiError(409, 'This payment could not be verified. Contact support.');
  }

  const gatewayResponse = summarize(session);
  const confirmed = await withTransaction(async (dbSession) => {
    const now = new Date();
    const order = await collections.orders.findOneAndUpdate(
      { _id: payment.orderId, status: 'pending', paymentStatus: 'unpaid' },
      {
        $set: { status: 'confirmed', paymentStatus: 'paid', updatedAt: now },
        $push: { timeline: { status: 'confirmed', at: now } },
      },
      { session: dbSession, returnDocument: 'after' },
    );
    if (!order) return false;

    await collections.payments.updateOne(
      { _id: payment._id, status: 'pending' },
      { $set: { status: 'paid', paidAt: now, gatewayResponse } },
      { session: dbSession },
    );
    await collections.listings.updateOne(
      { _id: order.listingId },
      {
        $set: {
          status: 'sold',
          isFeatured: false,
          reservedBy: null,
          reservedUntil: null,
          updatedAt: now,
        },
      },
      { session: dbSession },
    );
    await createNotification(
      {
        userId: order.sellerId,
        type: 'order-placed',
        title: 'New order',
        message: `${order.listing.title} was sold. Ship it to the buyer.`,
        link: '/dashboard/seller/sales',
      },
      dbSession,
    );
    await createNotification(
      {
        userId: order.buyerId,
        type: 'payment-successful',
        title: 'Payment successful',
        message: `Your payment for ${order.listing.title} went through.`,
        link: `/dashboard/user/orders/${order._id}`,
      },
      dbSession,
    );
    return true;
  });

  const current = await collections.payments.findOne({ _id: payment._id });
  // Two confirmations can race. The loser finds the payment settled already.
  if (!confirmed && current.status === 'pending') {
    const order = await collections.orders.findOne({ _id: payment.orderId });
    if (order.status === 'cancelled') {
      await returnLatePayment(payment, gatewayResponse);
      return { ...current, status: 'refunded' };
    }
  }
  return current;
}

async function closeOrder(order) {
  await withTransaction(async (session) => {
    const now = new Date();
    const closed = await collections.orders.findOneAndUpdate(
      { _id: order._id, status: 'pending' },
      {
        $set: { status: 'cancelled', paymentStatus: 'failed', updatedAt: now },
        $push: { timeline: { status: 'cancelled', at: now } },
      },
      { session },
    );
    if (!closed) return;
    await collections.payments.updateMany(
      { orderId: order._id, status: 'pending' },
      { $set: { status: 'failed' } },
      { session },
    );
    await collections.listings.updateOne(
      { _id: order.listingId, reservedBy: order.buyerId },
      { $set: { reservedBy: null, reservedUntil: null } },
      { session },
    );
  });
}

// Closes an unpaid order and frees the item. Stripe is asked first, so an
// order the buyer has just paid is confirmed instead of cancelled.
export async function cancelPendingOrder(order) {
  const payment = await collections.payments.findOne({ orderId: order._id, status: 'pending' });
  if (payment?.stripeSessionId) {
    const session = await stripe.checkout.sessions.retrieve(payment.stripeSessionId);
    if (session.status === 'open') {
      // Expiring fails if the buyer pays at this very moment.
      await stripe.checkout.sessions.expire(session.id).catch(() => null);
    }
    const settled = await confirmPayment(payment.stripeSessionId);
    if (settled.status === 'paid') return { cancelled: false };
  }
  await closeOrder(order);
  return { cancelled: true };
}

// Brings unpaid orders in line with Stripe when they are looked at. This covers
// buyers who close the tab before returning, with or without a webhook.
export async function syncPendingOrders(filter) {
  const pending = await collections.orders
    .find({ ...filter, status: 'pending' })
    .limit(10)
    .toArray();
  await Promise.all(
    pending.map(async (order) => {
      try {
        if (order.expiresAt <= new Date()) return await cancelPendingOrder(order);
        const payment = await collections.payments.findOne({ orderId: order._id, status: 'pending' });
        if (payment?.stripeSessionId) await confirmPayment(payment.stripeSessionId);
      } catch (error) {
        // Showing the order matters more; the next read tries again.
        console.error(`Could not sync order ${order._id}:`, error.message);
      }
    }),
  );
}

// Lets a buyer return to a payment page they left.
export async function getOpenSessionUrl(order) {
  const payment = await collections.payments.findOne({ orderId: order._id, status: 'pending' });
  if (order.status !== 'pending' || !payment?.stripeSessionId) {
    throw new ApiError(409, 'This order can no longer be paid');
  }
  const session = await stripe.checkout.sessions.retrieve(payment.stripeSessionId);
  if (session.status !== 'open') throw new ApiError(409, 'This order can no longer be paid');
  return session.url;
}

export async function handleWebhook(rawBody, signature) {
  let event;
  try {
    event = stripe.webhooks.constructEvent(rawBody, signature, env.stripeWebhookSecret);
  } catch {
    throw new ApiError(400, 'Invalid webhook signature');
  }
  const session = event.data.object;
  if (event.type === 'checkout.session.completed') await confirmPayment(session.id);
  if (event.type === 'checkout.session.expired' && ObjectId.isValid(session.metadata?.orderId)) {
    const order = await collections.orders.findOne({
      _id: new ObjectId(session.metadata.orderId),
      status: 'pending',
    });
    if (order) await cancelPendingOrder(order);
  }
}
