// Checks listings, search, orders, refunds, reviews, notifications and
// analytics against running servers and a seeded database:
//   npm run verify:marketplace
// Card payments need a browser. Paid orders are set up in the database here;
// Stripe itself is only asked to open and close checkout pages.
import { closeMongoDB, collections, connectToMongoDB } from '../../src/config/db.js';
import { accounts } from '../seed-data.js';
import {
  call,
  check,
  finish,
  login,
  loginTemporary,
  register,
  removeTemporaryData,
  tag,
} from './helpers.js';

const image = 'https://images.unsplash.com/photo-1512820790803-83ca734da794';
const statusOf = async (request) => (await request).status;

async function checkBrowse() {
  const browse = async (query) => (await call('GET', `/listings?${query}`)).body;

  const [first, second] = await Promise.all([browse('page=1'), browse('page=2')]);
  check('at least two pages of listings', first.meta.totalPages >= 2, true);
  const firstIds = new Set(first.data.map(({ _id }) => _id));
  check('pages do not repeat items', second.data.some(({ _id }) => firstIds.has(_id)), false);
  check('only listings on sale are public', first.data.every(({ status }) => status === 'active'), true);

  const phones = await browse('search=iphone&maxPrice=30000&location=dhaka&condition=used');
  check('combined search and filters', phones.data.map(({ title }) => title).join(), 'iPhone X 64GB, silver');
  check('words match in any order', (await browse('search=silver iphone')).meta.total, 1);
  check('description is searched', (await browse('search=grandmother')).meta.total, 1);
  check('search treats symbols as text', (await browse('search=.*')).meta.total, 0);
  check('no operator injection', (await call('GET', '/listings?category[$ne]=x')).status < 500, true);
  check('invalid price refused', await statusOf(call('GET', '/listings?minPrice=abc')), 400);

  const sorted = async (sort, field, direction) => {
    const { data } = await browse(`sort=${sort}&limit=48`);
    const values = data.map((listing) => (field === 'createdAt' ? Date.parse(listing[field]) : listing[field]));
    const inOrder = values.every((value, i) => !i || (value - values[i - 1]) * direction >= 0);
    check(`sort ${sort}`, inOrder && values.length > 12, true);
  };
  await Promise.all([
    sorted('price-asc', 'price', 1),
    sorted('price-desc', 'price', -1),
    sorted('newest', 'createdAt', -1),
    sorted('popular', 'views', -1),
  ]);

  const { data: categories } = (await call('GET', '/categories')).body;
  const books = categories.find(({ name }) => name === 'Books');
  const inBooks = await browse(`category=${books._id}`);
  check('category filter matches the category count', inBooks.meta.total, books.listingCount);
  const range = await browse('minPrice=5000&maxPrice=10000&limit=48');
  check('price range', range.data.every(({ price }) => price >= 5000 && price <= 10000), true);
  const both = await browse('condition=used,refurbished&limit=48');
  check('several conditions', new Set(both.data.map(({ condition }) => condition)).size, 2);

  const { data: featured } = (await call('GET', '/listings/featured')).body;
  check('featured listings', featured.length > 0 && featured.every(({ isFeatured }) => isFeatured), true);
  const card = featured[0];
  check('cards have every field', Boolean(card.image && card.title && card.shortDescription && card.price && card.category.name && card.condition && card.location), true);
}

const newListing = (categoryId, changes) => ({
  title: `Verify item ${tag}`,
  description: 'Temporary listing created by the marketplace check.',
  images: [image],
  price: 1500,
  categoryId,
  condition: 'used',
  location: 'Test Area, Dhaka',
  ...changes,
});

async function createActive(tokens, categoryId, changes) {
  const { body } = await call('POST', '/seller/listings', {
    token: tokens.seller,
    body: newListing(categoryId, changes),
  });
  await call('PATCH', `/admin/listings/${body.data._id}/approve`, { token: tokens.admin });
  return body.data._id;
}

async function checkListings(tokens, categoryId) {
  const post = (token, body) => call('POST', '/seller/listings', { token, body });
  const refused = async (label, changes) =>
    check(label, await statusOf(post(tokens.seller, newListing(categoryId, changes))), 400);
  await Promise.all([
    refused('price below minimum refused', { price: 5 }),
    refused('price as text refused', { price: '1500' }),
    refused('fractional price refused', { price: 1500.5 }),
    refused('missing images refused', { images: [] }),
    refused('image from another host refused', { images: ['https://evil.example/a.jpg'] }),
    refused('unknown category refused', { categoryId: 'a'.repeat(24) }),
    refused('status in the body refused', { status: 'active' }),
    refused('sellerId in the body refused', { sellerId: 'a'.repeat(24) }),
  ]);
  check('buyer cannot create a listing', await statusOf(post(tokens.buyer, newListing(categoryId))), 403);

  const created = (await post(tokens.seller, newListing(categoryId))).body.data;
  const path = `/seller/listings/${created._id}`;
  check('new listing is pending', created.status, 'pending');
  check('pending listing is not public', await statusOf(call('GET', `/listings/${created._id}`)), 404);
  check('seller cannot approve', await statusOf(call('PATCH', `/admin/listings/${created._id}/approve`, { token: tokens.seller })), 403);
  check('another seller cannot read it', await statusOf(call('GET', path, { token: tokens.otherSeller })), 404);
  check('another seller cannot edit it', await statusOf(call('PATCH', path, { token: tokens.otherSeller, body: { price: 200 } })), 404);
  check('another seller cannot delete it', await statusOf(call('DELETE', path, { token: tokens.otherSeller })), 404);

  const admin = (action, body) => call('PATCH', `/admin/listings/${created._id}/${action}`, { token: tokens.admin, body });
  const edit = async (body) => (await call('PATCH', path, { token: tokens.seller, body })).body.data;

  check('reject', await statusOf(admin('reject', { reason: 'Photo is unclear' })), 200);
  check('editing resubmits a rejected listing', (await edit({ title: `Verify edited ${tag}` })).status, 'pending');
  check('feature before approval refused', await statusOf(admin('feature', { isFeatured: true })), 409);
  check('approve', (await admin('approve')).body.data.status, 'active');
  check('approve twice refused', await statusOf(admin('approve')), 409);
  check('public after approval', await statusOf(call('GET', `/listings/${created._id}`)), 200);

  await call('POST', `/listings/${created._id}/views`);
  check('views are counted', (await call('GET', `/listings/${created._id}`)).body.data.views, 1);

  await call('PUT', `/wishlist/${created._id}`, { token: tokens.buyer });
  await call('PUT', `/wishlist/${created._id}`, { token: tokens.buyer });
  check('saving twice keeps one entry', (await call('GET', '/wishlist', { token: tokens.buyer })).body.data.length, 1);
  check('own listing cannot be saved', await statusOf(call('PUT', `/wishlist/${created._id}`, { token: tokens.seller })), 400);

  check('price change keeps it on sale', (await edit({ price: 1200 })).status, 'active');
  const { data: notes } = (await call('GET', '/notifications', { token: tokens.buyer })).body;
  check('price drop notification', notes.some(({ type }) => type === 'price-drop'), true);

  check('pause hides the listing', await statusOf(call('PATCH', `${path}/pause`, { token: tokens.seller, body: { isPaused: true } })), 200);
  check('paused listing is not public', await statusOf(call('GET', `/listings/${created._id}`)), 404);
  check('resume needs no new review', (await call('PATCH', `${path}/pause`, { token: tokens.seller, body: { isPaused: false } })).body.data.status, 'active');
  check('content change needs a new review', (await edit({ title: `Verify again ${tag}` })).status, 'pending');
  await admin('approve');

  const seller = await collections.users.findOne({ email: `${tag}-seller@bechedaw.example` });
  const suspend = (isSuspended) =>
    call('PATCH', `/admin/sellers/${seller._id}/suspend`, { token: tokens.admin, body: { isSuspended } });
  await suspend(true);
  check('suspended seller is hidden', await statusOf(call('GET', `/listings/${created._id}`)), 404);
  check('suspended seller cannot list', await statusOf(post(tokens.seller, newListing(categoryId))), 403);
  check('suspended seller can still see sales', await statusOf(call('GET', '/seller/orders', { token: tokens.seller })), 200);
  await suspend(false);

  check('delete', await statusOf(call('DELETE', path, { token: tokens.seller })), 200);
  check('deleted listing is not public', await statusOf(call('GET', `/listings/${created._id}`)), 404);
}

const shippingAddress = { fullName: 'Verify Buyer', phone: '01712345678', address: 'House 1, Road 2', city: 'Dhaka' };

async function checkCheckout(tokens, categoryId) {
  const listingId = await createActive(tokens, categoryId, { price: 2500 });
  const checkout = (token, extra = {}) =>
    call('POST', '/orders/checkout', { token, body: { listingId, shippingAddress, ...extra } });

  check('amount in the body refused', await statusOf(checkout(tokens.buyer, { amount: 1 })), 400);
  check('invalid phone refused', await statusOf(checkout(tokens.buyer, { shippingAddress: { ...shippingAddress, phone: '1' } })), 400);
  check('own listing cannot be bought', await statusOf(checkout(tokens.seller)), 400);
  check('admin cannot buy', await statusOf(checkout(tokens.admin)), 403);

  const attempts = await Promise.all([checkout(tokens.buyer), checkout(tokens.buyer2)]);
  check('two buyers at once, one gets the item', attempts.map(({ status }) => status).sort().join(), '201,409');
  const winner = attempts[0].status === 201 ? 'buyer' : 'buyer2';
  const other = winner === 'buyer' ? 'buyer2' : 'buyer';
  const { orderId, url } = attempts.find(({ status }) => status === 201).body.data;
  check('checkout opens a Stripe page', new URL(url).hostname, 'checkout.stripe.com');

  const order = await collections.orders.findOne({ listingId: (await collections.listings.findOne({ title: `Verify item ${tag}`, price: 2500 }))._id, status: 'pending' });
  check('order starts unpaid with the stored price', `${order.status} ${order.paymentStatus} ${order.amount}`, 'pending unpaid 2500');
  check('listing shows as reserved', (await call('GET', `/listings/${listingId}`)).body.data.isReserved, true);
  check('reserved listing cannot be edited', await statusOf(call('PATCH', `/seller/listings/${listingId}`, { token: tokens.seller, body: { price: 100 } })), 409);
  check('reserved listing cannot be deleted', await statusOf(call('DELETE', `/seller/listings/${listingId}`, { token: tokens.seller })), 409);
  check('unpaid order is hidden from the seller', await statusOf(call('GET', `/seller/orders/${orderId}`, { token: tokens.seller })), 404);
  check('another buyer cannot read the order', await statusOf(call('GET', `/orders/${orderId}`, { token: tokens[other] })), 404);
  check('payment page can be reopened', (await call('GET', `/orders/${orderId}/payment-link`, { token: tokens[winner] })).body.data.url, url);

  const payment = await collections.payments.findOne({ orderId: order._id });
  const callback = (id) => fetch(`${process.env.API_URL || 'http://localhost:5001'}/api/payments/callback?session_id=${id}`, { redirect: 'manual' });
  const early = await callback(payment.stripeSessionId);
  check('callback without payment fails', new URL(early.headers.get('location')).pathname, '/payment/failed');
  check('callback without payment changes nothing', (await collections.orders.findOne({ _id: order._id })).paymentStatus, 'unpaid');
  check('made-up session fails', new URL((await callback('cs_test_fake')).headers.get('location')).pathname, '/payment/failed');

  const again = await checkout(tokens[winner]);
  check('same buyer can start again', again.status, 201);
  check('the first order is closed', (await collections.orders.findOne({ _id: order._id })).status, 'cancelled');
  check('cancelled order cannot be paid', await statusOf(call('GET', `/orders/${orderId}/payment-link`, { token: tokens[winner] })), 409);

  check('cancel', await statusOf(call('PATCH', `/orders/${again.body.data.orderId}/cancel`, { token: tokens[winner] })), 200);
  check('cancelling frees the item', (await call('GET', `/listings/${listingId}`)).body.data.isReserved, false);
  check('cancel twice refused', await statusOf(call('PATCH', `/orders/${again.body.data.orderId}/cancel`, { token: tokens[winner] })), 409);
}

// Puts an order in the state confirmPayment() leaves behind.
async function createPaidOrder(tokens, categoryId, price) {
  const listingId = await createActive(tokens, categoryId, { price });
  const { body } = await call('POST', '/orders/checkout', {
    token: tokens.buyer,
    body: { listingId, shippingAddress },
  });
  const order = await collections.orders.findOneAndUpdate(
    { amount: price, 'listing.title': `Verify item ${tag}`, status: 'pending' },
    { $set: { status: 'confirmed', paymentStatus: 'paid' } },
  );
  await collections.payments.updateOne({ orderId: order._id }, { $set: { status: 'paid' } });
  await collections.listings.updateOne(
    { _id: order.listingId },
    { $set: { status: 'sold', reservedBy: null, reservedUntil: null } },
  );
  return { id: body.data.orderId, listingId };
}

async function checkFulfilment(tokens, categoryId) {
  const { id, listingId } = await createPaidOrder(tokens, categoryId, 3100);
  const buyer = (method, action, body) => call(method, `/orders/${id}${action}`, { token: tokens.buyer, body });
  const seller = (action) => call('PATCH', `/seller/orders/${id}/${action}`, { token: tokens.seller });
  const review = { rating: 5, comment: 'Exactly as described.' };

  check('sold item cannot be bought again', await statusOf(call('POST', '/orders/checkout', { token: tokens.buyer2, body: { listingId, shippingAddress } })), 404);
  check('sold listing cannot be edited', await statusOf(call('PATCH', `/seller/listings/${listingId}`, { token: tokens.seller, body: { price: 200 } })), 409);
  check('paid order cannot be cancelled', await statusOf(buyer('PATCH', '/cancel')), 409);
  check('cannot deliver before shipping', await statusOf(buyer('PATCH', '/deliver')), 409);
  check('cannot review before delivery', await statusOf(buyer('POST', '/review', review)), 409);
  check('another seller cannot ship', await statusOf(call('PATCH', `/seller/orders/${id}/ship`, { token: tokens.otherSeller })), 404);
  check('buyer cannot ship', await statusOf(call('PATCH', `/seller/orders/${id}/ship`, { token: tokens.buyer })), 403);
  check('ship', (await seller('ship')).body.data?.status, 'shipped');
  check('ship twice refused', await statusOf(seller('ship')), 409);
  check('buyer marks delivered', (await buyer('PATCH', '/deliver')).body.data?.status, 'delivered');

  check('rating out of range refused', await statusOf(buyer('POST', '/review', { ...review, rating: 6 })), 400);
  check('another buyer cannot review', await statusOf(call('POST', `/orders/${id}/review`, { token: tokens.buyer2, body: review })), 404);
  const reviews = await Promise.all([buyer('POST', '/review', review), buyer('POST', '/review', review)]);
  check('two reviews at once, one accepted', reviews.map(({ status }) => status).sort().join(), '201,409');

  await call('DELETE', `/seller/listings/${listingId}`, { token: tokens.seller });
  const details = (await buyer('GET', '')).body.data;
  check('order history survives a deleted listing', details.listing.title, `Verify item ${tag}`);
  check('timeline', details.timeline.map(({ status }) => status).join(), 'pending,shipped,delivered');
  check('details include payment and review', `${details.payment.status} ${details.review.rating}`, 'paid 5');

  const [reviewDoc] = await collections.reviews.find({ comment: review.comment }).toArray();
  await call('DELETE', `/admin/reviews/${reviewDoc._id}`, { token: tokens.admin });
  check('removed review cannot be posted again', await statusOf(buyer('POST', '/review', review)), 409);
}

async function checkRefundRules(tokens, categoryId) {
  const { id } = await createPaidOrder(tokens, categoryId, 3300);
  const request = (token) =>
    call('POST', `/orders/${id}/refund-request`, { token, body: { reason: 'I no longer need this item.' } });
  const decide = (body) => call('PATCH', `/admin/orders/${id}/refund`, { token: tokens.admin, body });

  check('refund decision needs a request', await statusOf(decide({ decision: 'approve' })), 409);
  check('another buyer cannot request a refund', await statusOf(request(tokens.buyer2)), 404);
  check('request refund', await statusOf(request(tokens.buyer)), 201);
  check('request twice refused', await statusOf(request(tokens.buyer)), 409);
  check('no shipping during a refund request', await statusOf(call('PATCH', `/seller/orders/${id}/ship`, { token: tokens.seller })), 409);
  check('rejection needs a note', await statusOf(decide({ decision: 'reject' })), 400);
  check('reject refund', (await decide({ decision: 'reject', note: 'Item was described correctly' })).body.data?.refund.status, 'rejected');
  check('shipping continues after rejection', await statusOf(call('PATCH', `/seller/orders/${id}/ship`, { token: tokens.seller })), 200);
}

async function checkReports(tokens) {
  const get = async (path, token = tokens.admin) => (await call('GET', path, { token })).body;
  const [overview, insights, transactions, orders, reviews] = await Promise.all([
    get('/admin/analytics/overview'),
    get('/admin/analytics/insights'),
    get('/admin/transactions?limit=50'),
    get('/admin/orders?search=farhana'),
    get('/admin/reviews?rating=5'),
  ]);

  // Recount in plain JavaScript to check the pipelines.
  const [allOrders, allListings, allUsers] = await Promise.all([
    collections.orders.find().toArray(),
    collections.listings.find({ deletedAt: null }).toArray(),
    collections.users.find().toArray(),
  ]);
  const sum = (items, field) => items.reduce((total, item) => total + item[field], 0);
  const paid = allOrders.filter(({ paymentStatus }) => paymentStatus === 'paid');
  const { data } = overview;
  check('total revenue', data.orders.revenue, sum(paid, 'amount'));
  check('total orders', data.orders.total, allOrders.length);
  check('total users', data.users.total, allUsers.length);
  check('active listings', data.listings.active, allListings.filter(({ status }) => status === 'active').length);
  check('trend covers 12 months', data.monthlyOrders.length, 12);
  check('trend is ordered and unique', data.monthlyOrders.every(({ month }, i, all) => !i || month > all[i - 1].month), true);
  check('trend adds up to all orders', sum(data.monthlyOrders, 'orders'), allOrders.length);
  check('trend adds up to revenue', sum(data.monthlyOrders, 'revenue'), data.orders.revenue);
  check('transactions report the same revenue', transactions.meta.paidAmount, data.orders.revenue);
  check('transactions name buyer and seller', transactions.data.every(({ buyer, seller }) => buyer.name && seller.name), true);
  check('admin order search by buyer', orders.data.length > 0 && orders.data.every(({ buyer }) => buyer.name === 'Farhana Islam'), true);
  check('review filter', reviews.data.every(({ rating }) => rating === 5), true);
  const counts = insights.data.popularCategories.map(({ listings }) => listings);
  check('popular categories are sorted', counts.every((count, i) => !i || count <= counts[i - 1]), true);
  check('seller revenue adds up', sum(insights.data.sellers, 'revenue'), data.orders.revenue);
  check('application trend covers 12 months', insights.data.applicationTrend.length, 12);

  const [seller, empty, buyer] = await Promise.all([
    get('/seller/analytics', tokens.demoSeller),
    get('/analytics', tokens.otherSeller),
    get('/analytics', tokens.demoBuyer),
  ]);
  const demoSeller = allUsers.find(({ email }) => email === accounts[1].email);
  check('seller revenue', seller.data.orders.revenue, sum(paid.filter(({ sellerId }) => sellerId.equals(demoSeller._id)), 'amount'));
  check('seller has a rating', seller.data.rating > 0, true);
  check('account without orders gets an empty chart', `${empty.data.orders.total} ${empty.data.monthly.length}`, '0 12');
  check('buyer overview', buyer.data.orders.total >= 2 && buyer.data.recentReviews.length >= 1, true);
  check('buyer cannot read seller analytics', await statusOf(call('GET', '/seller/analytics', { token: tokens.buyer })), 403);

  const mine = await get('/payments', tokens.demoBuyer);
  check('payment history is the buyer’s own', mine.data.every(({ buyer: owner }) => owner.email === accounts[2].email), true);
  check('payment history hides gateway data', mine.data.some((payment) => 'gatewayResponse' in payment), false);
  const { data: testimonials } = (await call('GET', '/reviews/testimonials')).body;
  check('testimonials', testimonials.length >= 3 && !JSON.stringify(testimonials).includes('@'), true);
}

async function checkNotifications(tokens) {
  const list = async (token) => (await call('GET', '/notifications?limit=50', { token })).body;
  const seller = await list(tokens.seller);
  const types = new Set(seller.data.map(({ type }) => type));
  check('seller notified about reviews of listings', types.has('listing-approved') && types.has('listing-rejected'), true);
  const [note] = seller.data;
  check('cannot read another user’s notification', await statusOf(call('PATCH', `/notifications/${note._id}/read`, { token: tokens.buyer })), 404);
  await call('PATCH', `/notifications/${note._id}/read`, { token: tokens.seller });
  check('mark one as read', (await list(tokens.seller)).meta.unread, seller.meta.unread - 1);
  await call('PATCH', '/notifications/read-all', { token: tokens.seller });
  check('mark all as read', (await list(tokens.seller)).meta.unread, 0);
}

async function checkUpload(tokens) {
  const upload = (token, content, type = 'image/png') => {
    const form = new FormData();
    form.set('image', new Blob([content], { type }), 'photo.png');
    return statusOf(call('POST', '/uploads/image', { token, form }));
  };
  check('upload needs login', await upload(undefined, 'x'), 401);
  check('upload refuses a disguised file', await upload(tokens.buyer, '<svg onload=alert(1)>'), 400);
  check('upload refuses large files', await upload(tokens.buyer, Buffer.alloc(4 * 1024 * 1024 + 1)), 413);
}

// Waits for every group before failing, so cleanup never races with a check
// that is still creating data.
async function together(...groups) {
  const results = await Promise.allSettled(groups);
  const failed = results.find(({ status }) => status === 'rejected');
  if (failed) throw failed.reason;
}

try {
  await connectToMongoDB();
  await Promise.all(['seller', 'otherSeller', 'buyer', 'buyer2'].map((kind) => register(kind)));
  await collections.users.updateMany(
    { email: { $in: [`${tag}-seller@bechedaw.example`, `${tag}-otherseller@bechedaw.example`] } },
    { $set: { role: 'seller', sellerStatus: 'approved' } },
  );
  const sessions = await Promise.all([
    ...accounts.map(({ email, password }) => login(email, password)),
    ...['seller', 'otherSeller', 'buyer', 'buyer2'].map(loginTemporary),
  ]);
  const names = ['admin', 'demoSeller', 'demoBuyer', 'seller', 'otherSeller', 'buyer', 'buyer2'];
  const tokens = Object.fromEntries(names.map((name, i) => [name, sessions[i].token]));
  const { _id: categoryId } = await collections.categories.findOne({ name: 'Books' });

  await checkBrowse();
  await together(checkListings(tokens, categoryId), checkUpload(tokens));
  await together(
    checkCheckout(tokens, categoryId),
    checkFulfilment(tokens, categoryId),
    checkRefundRules(tokens, categoryId),
  );
  await together(checkReports(tokens), checkNotifications(tokens));
} finally {
  await removeTemporaryData();
  await closeMongoDB();
}

finish();
