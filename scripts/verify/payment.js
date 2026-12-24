// Checks real Stripe test payments, including refunds:
//   npm run verify:payment
// It prints two checkout links. Pay both in a browser with Stripe's test card
// 4242 4242 4242 4242, any future date and any CVC. It waits up to 8 minutes.
import { closeMongoDB, collections, connectToMongoDB } from '../../src/config/db.js';
import { stripe } from '../../src/modules/payments/stripe.js';
import { accounts } from '../seed-data.js';
import {
  api,
  call,
  check,
  finish,
  login,
  loginTemporary,
  register,
  removeTemporaryData,
  tag,
} from './helpers.js';

const deadline = Date.now() + 8 * 60 * 1000;

async function openCheckout(tokens, categoryId, price) {
  const created = await call('POST', '/seller/listings', {
    token: tokens.seller,
    body: {
      title: `Payment check ${price}`,
      description: 'Temporary listing created by the payment check.',
      images: ['https://images.unsplash.com/photo-1512820790803-83ca734da794'],
      price,
      categoryId,
      condition: 'used',
      location: 'Test Area, Dhaka',
    },
  });
  const listingId = created.body.data._id;
  await call('PATCH', `/admin/listings/${listingId}/approve`, { token: tokens.admin });
  const { body } = await call('POST', '/orders/checkout', {
    token: tokens.buyer,
    body: {
      listingId,
      shippingAddress: { fullName: 'Verify Buyer', phone: '01712345678', address: 'House 1, Road 2', city: 'Dhaka' },
    },
  });
  const order = await collections.orders.findOne({ amount: price, 'listing.title': `Payment check ${price}`, status: 'pending' });
  const payment = await collections.payments.findOne({ orderId: order._id });
  return { url: body.data.url, order, payment };
}

async function waitUntilPaid({ payment }) {
  while (Date.now() < deadline) {
    const session = await stripe.checkout.sessions.retrieve(payment.stripeSessionId);
    if (session.payment_status === 'paid') return;
    await new Promise((resolve) => setTimeout(resolve, 3000));
  }
  throw new Error('Nobody paid in time');
}

const callback = async ({ payment }) => {
  const response = await fetch(`${api}/api/payments/callback?session_id=${payment.stripeSessionId}`, { redirect: 'manual' });
  return new URL(response.headers.get('location')).pathname;
};
const orderState = async ({ order }) => {
  const { status, paymentStatus } = await collections.orders.findOne({ _id: order._id });
  return `${status} ${paymentStatus}`;
};
const refunded = async ({ payment }) => {
  const session = await stripe.checkout.sessions.retrieve(payment.stripeSessionId, { expand: ['payment_intent.latest_charge'] });
  return session.payment_intent.latest_charge.refunded;
};

async function checkNormalPayment(purchase, tokens) {
  const { order } = purchase;
  await waitUntilPaid(purchase);

  // Undo what the browser's return may have done, to test a closed tab.
  await collections.orders.updateOne({ _id: order._id }, { $set: { status: 'pending', paymentStatus: 'unpaid', timeline: [] } });
  await collections.payments.updateOne({ orderId: order._id }, { $set: { status: 'pending' } });
  await collections.notifications.deleteMany({ userId: { $in: [order.buyerId, order.sellerId] }, type: { $in: ['order-placed', 'payment-successful'] } });
  await call('GET', '/orders', { token: tokens.buyer });
  check('payment is found even if the buyer never returned', await orderState(purchase), 'confirmed paid');

  const paths = await Promise.all([callback(purchase), callback(purchase), callback(purchase)]);
  check('repeated callbacks succeed', new Set(paths).size === 1 && paths[0], '/payment/success');
  const count = (type) => collections.notifications.countDocuments({ type, userId: { $in: [order.buyerId, order.sellerId] } });
  check('order is processed once', `${await count('order-placed')} ${await count('payment-successful')}`, '1 1');
  check('one payment record', await collections.payments.countDocuments({ orderId: order._id }), 1);
  check('listing is sold', (await collections.listings.findOne({ _id: order.listingId })).status, 'sold');

  await call('POST', `/orders/${order._id}/refund-request`, { token: tokens.buyer, body: { reason: 'I ordered this by mistake.' } });
  const decide = () => call('PATCH', `/admin/orders/${order._id}/refund`, { token: tokens.admin, body: { decision: 'approve' } });
  const decisions = await Promise.all([decide(), decide()]);
  check('refund approved once', decisions.map(({ status }) => status).sort().join(), '200,409');
  check('order is refunded', await orderState(purchase), 'refunded refunded');
  check('Stripe returned the money', await refunded(purchase), true);
  check('unshipped item is on sale again', (await collections.listings.findOne({ _id: order.listingId })).status, 'active');
}

async function checkLatePayment(purchase) {
  // The order was closed while the buyer was on the payment page.
  await collections.orders.updateOne({ _id: purchase.order._id }, { $set: { status: 'cancelled', paymentStatus: 'failed' } });
  await waitUntilPaid(purchase);
  await callback(purchase);
  check('late payment does not reopen the order', await orderState(purchase), 'cancelled failed');
  check('late payment is returned', await refunded(purchase), true);
  check('late payment is recorded', (await collections.payments.findOne({ _id: purchase.payment._id })).status, 'refunded');
}

try {
  await connectToMongoDB();
  await Promise.all([register('seller'), register('buyer')]);
  await collections.users.updateOne({ email: `${tag}-seller@bechedaw.example` }, { $set: { role: 'seller', sellerStatus: 'approved' } });
  const [admin, seller, buyer] = await Promise.all([
    login(accounts[0].email, accounts[0].password),
    loginTemporary('seller'),
    loginTemporary('buyer'),
  ]);
  const tokens = { admin: admin.token, seller: seller.token, buyer: buyer.token };
  const { _id: categoryId } = await collections.categories.findOne({ name: 'Books' });

  const normal = await openCheckout(tokens, categoryId, 1111);
  const late = await openCheckout(tokens, categoryId, 2222);
  console.log(`Pay this one:\n${normal.url}\n\nAnd this one:\n${late.url}\n`);

  const results = await Promise.allSettled([checkNormalPayment(normal, tokens), checkLatePayment(late)]);
  const failed = results.find(({ status }) => status === 'rejected');
  if (failed) throw failed.reason;
} finally {
  await removeTemporaryData();
  await closeMongoDB();
}

finish();
