// Checks authentication, roles and the seller approval flow against running
// servers. Needs the web app, the API and a seeded database:
//   npm run verify:access
// Temporary accounts are created under a unique tag and removed at the end.
import { ObjectId } from 'mongodb';
import { closeMongoDB, collections, connectToMongoDB, db } from '../src/config/db.js';
import { env } from '../src/config/env.js';
import { accounts } from './seed-data.js';

const web = env.clientUrl;
const api = process.env.API_URL || `http://localhost:${env.port}`;
const tag = `verify-${Date.now()}`;
let failures = 0;

function check(label, actual, expected) {
  const passed = actual === expected;
  if (!passed) failures += 1;
  console.log(`${passed ? 'ok  ' : 'FAIL'} ${label}${passed ? '' : `: got ${actual}, expected ${expected}`}`);
}

async function authRequest(path, { body, cookie } = {}) {
  const response = await fetch(`${web}/api/auth${path}`, {
    method: body ? 'POST' : 'GET',
    headers: {
      Origin: web,
      ...(body && { 'Content-Type': 'application/json' }),
      ...(cookie && { Cookie: cookie }),
    },
    body: body && JSON.stringify(body),
  });
  return {
    status: response.status,
    data: await response.json().catch(() => null),
    cookie: response.headers
      .getSetCookie()
      .map((value) => value.split(';')[0])
      .join('; '),
  };
}

async function login(email, password) {
  const { status, cookie } = await authRequest('/sign-in/email', { body: { email, password } });
  if (status !== 200) return { status };
  const { data } = await authRequest('/token', { cookie });
  return { status, cookie, token: data.token };
}

async function call(method, path, { token, body, form } = {}) {
  const response = await fetch(`${api}/api${path}`, {
    method,
    headers: {
      ...(token && { Authorization: `Bearer ${token}` }),
      ...(body && { 'Content-Type': 'application/json' }),
    },
    body: form ?? (body && JSON.stringify(body)),
  });
  const isJson = response.headers.get('content-type')?.includes('json');
  return {
    status: response.status,
    headers: response.headers,
    body: isJson ? await response.json() : Buffer.from(await response.arrayBuffer()),
  };
}

const document = Buffer.concat([Buffer.from('%PDF-1.4\n'), Buffer.from(tag)]);
function applicationForm(file = document) {
  const form = new FormData();
  form.set('businessName', 'Verification Shop');
  form.set('businessDescription', 'Temporary shop created by the access check.');
  form.set('document', new Blob([file], { type: 'application/pdf' }), 'nid.pdf');
  return form;
}

const password = 'Verify1';
const register = (kind, extra = {}) =>
  authRequest('/sign-up/email', {
    body: {
      name: `Verify ${kind}`,
      email: `${tag}-${kind}@bechedaw.example`,
      password,
      accountType: kind === 'seller' ? 'sell' : 'buy',
      ...extra,
    },
  });
const loginTemporary = (kind) => login(`${tag}-${kind}@bechedaw.example`, password);

async function checkRegistration() {
  const expectRefusal = async (label, extra) =>
    check(label, (await register('refused', extra)).status, 400);
  await expectRefusal('weak password refused', { password: 'verify1' });
  await expectRefusal('short password refused', { password: 'Ver1' });
  await expectRefusal('missing account type refused', { accountType: undefined });
  await expectRefusal('non-https profile image refused', { image: 'javascript:alert(1)' });

  // BetterAuth replaces protected fields that have a default value.
  const escalation = await register('escalation', { role: 'admin', isBanned: true });
  check('role in the sign-up body is ignored', escalation.data?.user?.role, 'user');
  check(
    'sellerStatus in the sign-up body refused',
    (await register('refused', { sellerStatus: 'approved' })).status,
    400,
  );

  const buyer = await register('buyer');
  check('buyer registration', `${buyer.status} ${buyer.data?.user?.role}`, '200 user');
  const seller = await register('seller');
  check(
    'seller registration is pending',
    `${seller.data?.user?.role} ${seller.data?.user?.sellerStatus}`,
    'seller pending',
  );
  check('duplicate email refused', (await register('buyer')).status, 422);
}

async function checkRoles(tokens) {
  const matrix = [
    ['GET', '/users/me', { none: 401, admin: 200, seller: 200, buyer: 200, pending: 200 }],
    ['GET', '/admin/users', { none: 401, admin: 200, seller: 403, buyer: 403, pending: 403 }],
    ['GET', '/admin/sellers', { none: 401, admin: 200, seller: 403, buyer: 403, pending: 403 }],
    ['GET', '/admin/categories', { none: 401, admin: 200, seller: 403, buyer: 403, pending: 403 }],
    ['GET', '/admin/seller-applications', { none: 401, admin: 200, seller: 403, buyer: 403, pending: 403 }],
    ['GET', '/seller-applications/me', { none: 401, admin: 403, seller: 200, buyer: 200, pending: 200 }],
    ['GET', '/categories', { none: 200, buyer: 200 }],
  ];
  for (const [method, path, expected] of matrix) {
    for (const [who, status] of Object.entries(expected)) {
      const response = await call(method, path, { token: tokens[who] });
      check(`${method} ${path} as ${who}`, response.status, status);
    }
  }

  const business = { businessName: 'Second Chapter Goods' };
  for (const [who, status] of Object.entries({ admin: 403, seller: 200, buyer: 403, pending: 403 })) {
    const response = await call('PATCH', '/users/me/business', { token: tokens[who], body: business });
    check(`seller-only API as ${who}`, response.status, status);
  }

  const [header, payload, signature] = tokens.buyer.split('.');
  const claims = JSON.parse(Buffer.from(payload, 'base64url'));
  check('token carries no profile data', 'email' in claims || 'role' in claims, false);
  const admin = await collections.users.findOne({ email: accounts[0].email });
  const encode = (value) => Buffer.from(JSON.stringify(value)).toString('base64url');
  const forged = { ...claims, sub: admin._id.toString() };
  check(
    'token with swapped user refused',
    (await call('GET', '/users/me', { token: `${header}.${encode(forged)}.${signature}` })).status,
    401,
  );
  check(
    'unsigned token refused',
    (await call('GET', '/users/me', { token: `${encode({ alg: 'none' })}.${encode(forged)}.` })).status,
    401,
  );
}

async function checkProfile(token) {
  const update = (body) => call('PATCH', '/users/me', { token, body });
  check('profile update', (await update({ phone: '01712345678' })).body.data?.phone, '01712345678');
  check('invalid phone refused', (await update({ phone: '123' })).status, 400);
  check('role change through profile refused', (await update({ role: 'admin' })).status, 400);
  check('empty update refused', (await update({})).status, 400);
}

async function checkApplications(tokens) {
  const apply = (token, file) =>
    call('POST', '/seller-applications', { token, form: applicationForm(file) });

  check('fake document refused', (await apply(tokens.buyer2, Buffer.from('<script>'))).status, 400);
  check('oversized document refused', (await apply(tokens.buyer2, Buffer.alloc(1024 * 1024 + 1))).status, 413);

  const [first, second] = await Promise.all([apply(tokens.buyer2), apply(tokens.buyer2)]);
  check('two applications at once, one accepted', [first.status, second.status].sort().join(), '201,409');
  const fromBuyer = (first.status === 201 ? first : second).body.data;
  check('response leaves out the document', 'nidOrDocument' in fromBuyer, false);

  const fromSeller = (await apply(tokens.pending)).body.data;
  const review = (id, action, body, token = tokens.admin) =>
    call('PATCH', `/admin/seller-applications/${id}/${action}`, { token, body });

  const listed = await call('GET', '/admin/seller-applications?status=pending', { token: tokens.admin });
  check('admin list leaves out document data', JSON.stringify(listed.body).includes('"data":{'), false);

  const file = await call('GET', `/admin/seller-applications/${fromBuyer._id}/document`, { token: tokens.admin });
  check('admin reads the document unchanged', Buffer.compare(file.body, document), 0);
  check(
    'applicant cannot read the document route',
    (await call('GET', `/admin/seller-applications/${fromBuyer._id}/document`, { token: tokens.buyer2 })).status,
    403,
  );

  check('applicant cannot approve', (await review(fromSeller._id, 'approve', undefined, tokens.pending)).status, 403);
  check('rejection needs a reason', (await review(fromBuyer._id, 'reject', {})).status, 400);
  check('reject', (await review(fromBuyer._id, 'reject', { reason: 'Document is unreadable' })).status, 200);
  const rejected = (await call('GET', '/users/me', { token: tokens.buyer2 })).body.data;
  check('rejected buyer stays a buyer', rejected.role, 'user');

  check('approve', (await review(fromSeller._id, 'approve')).status, 200);
  check('second review refused', (await review(fromSeller._id, 'reject', { reason: 'Too late now' })).status, 409);
  check(
    'approval works with the token already issued',
    (await call('PATCH', '/users/me/business', { token: tokens.pending, body: { businessName: 'Approved Shop' } })).status,
    200,
  );

  const notified = await collections.notifications.distinct('type', {
    userId: { $in: [fromBuyer.userId, fromSeller.userId].map((id) => temporaryIds.get(id)) },
  });
  check('both applicants notified', notified.sort().join(), 'seller-approved,seller-rejected');
}

async function checkAdminActions(tokens, ids) {
  const patch = (path, body) => call('PATCH', `/admin${path}`, { token: tokens.admin, body });

  check('suspend seller', (await patch(`/sellers/${ids.seller}/suspend`, { isSuspended: true })).status, 200);
  check('suspend buyer refused', (await patch(`/sellers/${ids.buyer}/suspend`, { isSuspended: true })).status, 400);
  check('promote buyer', (await patch(`/users/${ids.buyer}/promote`)).body.data?.sellerStatus, 'approved');
  check('promote twice refused', (await patch(`/users/${ids.buyer}/promote`)).status, 400);

  const admin = await collections.users.findOne({ email: accounts[0].email });
  check('ban admin refused', (await patch(`/users/${admin._id}/ban`, { isBanned: true })).status, 403);
  check('ban user', (await patch(`/users/${ids.buyer2}/ban`, { isBanned: true })).status, 200);
  check('banned token refused', (await call('GET', '/users/me', { token: tokens.buyer2 })).status, 403);
  check('banned login refused', (await loginTemporary('buyer2')).status, 403);
  check('unban user', (await patch(`/users/${ids.buyer2}/ban`, { isBanned: false })).status, 200);
  check('login works after unban', (await loginTemporary('buyer2')).status, 200);
}

async function checkCategories(token) {
  const category = {
    name: `Verify ${tag}`,
    description: 'Temporary category for the access check.',
    image: 'https://images.unsplash.com/photo-1512820790803-83ca734da794',
  };
  const send = (method, path, body) => call(method, `/admin/categories${path}`, { token, body });

  const created = (await send('POST', '', category)).body.data;
  check('create category', created?.name, category.name);
  check('duplicate name refused', (await send('POST', '', { ...category, name: category.name.toUpperCase() })).status, 409);
  await send('PATCH', `/${created._id}`, { isActive: false });
  check('inactive category hidden from the public', (await call('GET', `/categories/${created._id}`)).status, 404);

  await db.collection('listings').insertOne(
    { title: tag, categoryId: temporaryCategoryId(created._id) },
    { bypassDocumentValidation: true },
  );
  check('category with listings cannot be deleted', (await send('DELETE', `/${created._id}`)).status, 409);
  await collections.listings.deleteMany({ title: tag });
  check('delete empty category', (await send('DELETE', `/${created._id}`)).status, 200);
}

async function checkHttp() {
  const origin = async (value) =>
    (await fetch(`${api}/api/categories`, { headers: { Origin: value } })).headers.get('access-control-allow-origin');
  check('CORS allows the client', await origin(web), web);
  check('CORS ignores other origins', await origin('https://evil.example'), null);
  check('unknown route', (await call('GET', '/nope')).status, 404);
  check('invalid id', (await call('GET', '/categories/123')).status, 400);
}

const temporaryCategoryId = (id) => new ObjectId(id);
const temporaryIds = new Map();

try {
  await connectToMongoDB();
  await checkHttp();
  await checkRegistration();
  await register('buyer2');

  const [admin, seller, seededBuyer] = await Promise.all(
    accounts.map((account) => login(account.email, account.password)),
  );
  check('all three demo accounts log in', [admin, seller, seededBuyer].every(({ token }) => token), true);
  check('wrong password refused', (await login(accounts[2].email, 'Wrong1')).status, 401);

  const [buyer, buyer2, pending] = await Promise.all(['buyer', 'buyer2', 'seller'].map(loginTemporary));
  const users = await collections.users.find({ email: { $regex: `^${tag}` } }).toArray();
  for (const user of users) temporaryIds.set(user._id.toString(), user._id);
  const idOf = (kind) => users.find(({ email }) => email.startsWith(`${tag}-${kind}@`))._id;

  const session = await authRequest('/get-session', { cookie: buyer.cookie });
  check('session survives a new request', session.data?.user?.role, 'user');

  const tokens = {
    admin: admin.token,
    seller: seller.token,
    buyer: buyer.token,
    buyer2: buyer2.token,
    pending: pending.token,
  };
  await checkRoles(tokens);
  await checkProfile(tokens.buyer);
  await checkApplications(tokens);
  await checkAdminActions(tokens, { seller: idOf('seller'), buyer: idOf('buyer'), buyer2: idOf('buyer2') });
  await checkCategories(tokens.admin);

  await authRequest('/sign-out', { body: {}, cookie: buyer.cookie });
  check('session ends on logout', (await authRequest('/token', { cookie: buyer.cookie })).status, 401);
} finally {
  const users = await collections.users.find({ email: { $regex: `^${tag}` } }).toArray();
  const userId = { $in: users.map(({ _id }) => _id) };
  await Promise.all([
    collections.sellerApplications.deleteMany({ userId }),
    collections.notifications.deleteMany({ userId }),
    collections.sessions.deleteMany({ userId }),
    db.collection('account').deleteMany({ userId }),
    collections.listings.deleteMany({ title: tag }),
    collections.categories.deleteMany({ name: `Verify ${tag}` }),
  ]);
  await collections.users.deleteMany({ _id: userId });
  await closeMongoDB();
}

console.log(failures ? `\n${failures} checks failed` : '\nAll checks passed');
process.exitCode = failures ? 1 : 0;
