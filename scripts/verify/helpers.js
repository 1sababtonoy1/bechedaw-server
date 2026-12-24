import { collections, db } from '../../src/config/db.js';
import { env } from '../../src/config/env.js';

export const web = env.clientUrl;
export const api = process.env.API_URL || `http://localhost:${env.port}`;
export const tag = `verify-${Date.now()}`;
let failures = 0;

export function check(label, actual, expected) {
  const passed = actual === expected;
  if (!passed) failures += 1;
  console.log(`${passed ? 'ok  ' : 'FAIL'} ${label}${passed ? '' : `: got ${actual}, expected ${expected}`}`);
}

export async function authRequest(path, { body, cookie } = {}) {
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

export async function login(email, password) {
  const { status, cookie } = await authRequest('/sign-in/email', { body: { email, password } });
  if (status !== 200) return { status };
  const { data } = await authRequest('/token', { cookie });
  return { status, cookie, token: data.token };
}

export async function call(method, path, { token, body, form } = {}) {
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

const password = 'Verify1';
export const register = (kind, extra = {}) =>
  authRequest('/sign-up/email', {
    body: {
      name: `Verify ${kind}`,
      email: `${tag}-${kind}@bechedaw.example`,
      password,
      accountType: kind === 'seller' ? 'sell' : 'buy',
      ...extra,
    },
  });
export const loginTemporary = (kind) => login(`${tag}-${kind}@bechedaw.example`, password);

// Removes everything that belongs to the accounts of this run.
export async function removeTemporaryData() {
  const users = await collections.users.find({ email: { $regex: `^${tag}` } }).toArray();
  const ids = { $in: users.map(({ _id }) => _id) };
  const orders = await collections.orders
    .find({ $or: [{ buyerId: ids }, { sellerId: ids }] }, { projection: { _id: 1 } })
    .toArray();
  const orderId = { $in: orders.map(({ _id }) => _id) };
  await Promise.all([
    collections.sellerApplications.deleteMany({ userId: ids }),
    collections.notifications.deleteMany({ userId: ids }),
    collections.sessions.deleteMany({ userId: ids }),
    db.collection('account').deleteMany({ userId: ids }),
    collections.payments.deleteMany({ orderId }),
    collections.reviews.deleteMany({ orderId }),
    collections.orders.deleteMany({ _id: orderId }),
    collections.listings.deleteMany({ $or: [{ sellerId: ids }, { title: tag }] }),
  ]);
  await collections.users.deleteMany({ _id: ids });
}

export function finish() {
  console.log(failures ? `\n${failures} checks failed` : '\nAll checks passed');
  process.exitCode = failures ? 1 : 0;
}
