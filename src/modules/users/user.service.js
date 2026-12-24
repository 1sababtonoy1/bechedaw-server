import { collections, withTransaction } from '../../config/db.js';
import { ApiError } from '../../utils/ApiError.js';
import { escapeRegex, paginate } from '../../utils/query.js';
import { createNotification } from '../notifications/notification.service.js';

const accountFields = {
  name: 1,
  email: 1,
  profileImage: 1,
  phone: 1,
  address: 1,
  role: 1,
  sellerStatus: 1,
  businessName: 1,
  businessDescription: 1,
  isBanned: 1,
  isSuspended: 1,
  createdAt: 1,
};

export function toAccount(user) {
  return Object.fromEntries(
    ['_id', ...Object.keys(accountFields)].map((field) => [field, user[field] ?? null]),
  );
}

export async function updateAccount(userId, changes) {
  const user = await collections.users.findOneAndUpdate(
    { _id: userId },
    { $set: { ...changes, updatedAt: new Date() } },
    { returnDocument: 'after' },
  );
  if (!user) throw new ApiError(404, 'User not found');
  return toAccount(user);
}

function listAccounts(match, { search, page, limit }) {
  if (search) {
    const pattern = { $regex: escapeRegex(search), $options: 'i' };
    match.$or = [{ name: pattern }, { email: pattern }];
  }
  return paginate(collections.users, {
    match,
    sort: { createdAt: -1 },
    page,
    limit,
    stages: [{ $project: accountFields }],
  });
}

export function listUsers({ banned, ...query }) {
  const match = { role: 'user' };
  if (banned) match.isBanned = banned === 'true' ? true : { $ne: true };
  return listAccounts(match, query);
}

export function listSellers({ sellerStatus, ...query }) {
  return listAccounts({ role: 'seller', ...(sellerStatus && { sellerStatus }) }, query);
}

async function findManagedUser(userId) {
  const user = await collections.users.findOne({ _id: userId });
  if (!user) throw new ApiError(404, 'User not found');
  return user;
}

export async function getAccount(userId) {
  return toAccount(await findManagedUser(userId));
}

export async function setBanned(userId, isBanned) {
  const user = await findManagedUser(userId);
  if (user.role === 'admin') throw new ApiError(403, 'Admin accounts cannot be banned');

  const account = await updateAccount(userId, { isBanned });
  // Requests are refused already; this also ends the frontend session.
  if (isBanned) await collections.sessions.deleteMany({ userId });
  return account;
}

export async function setSuspended(userId, isSuspended) {
  const user = await findManagedUser(userId);
  if (user.role !== 'seller' || user.sellerStatus !== 'approved') {
    throw new ApiError(400, 'Only approved sellers can be suspended');
  }

  const account = await updateAccount(userId, { isSuspended });
  await createNotification({
    userId,
    type: isSuspended ? 'seller-suspended' : 'seller-restored',
    title: isSuspended ? 'Selling access suspended' : 'Selling access restored',
    message: isSuspended
      ? 'Your listings are hidden and you cannot create new ones. Contact support for details.'
      : 'You can sell on Bechedaw again.',
    link: '/dashboard/seller',
  });
  return account;
}

export async function promoteToSeller(userId, adminId) {
  const user = await findManagedUser(userId);
  if (user.role !== 'user') throw new ApiError(400, 'Only buyer accounts can be promoted');

  return withTransaction(async (session) => {
    const now = new Date();
    // An open application is settled by the promotion.
    const application = await collections.sellerApplications.findOneAndUpdate(
      { userId, status: 'pending' },
      { $set: { status: 'approved', reviewedBy: adminId, reviewedAt: now } },
      { session },
    );

    const promoted = await collections.users.findOneAndUpdate(
      { _id: userId, role: 'user' },
      {
        $set: {
          role: 'seller',
          sellerStatus: 'approved',
          businessName: application?.businessName ?? user.businessName ?? user.name,
          businessDescription: application?.businessDescription ?? user.businessDescription ?? '',
          updatedAt: now,
        },
      },
      { session, returnDocument: 'after' },
    );
    if (!promoted) throw new ApiError(409, 'This account changed. Refresh and try again.');

    await createNotification(
      {
        userId,
        type: 'seller-approved',
        title: 'You are now a seller',
        message: 'An admin gave your account selling access. You can create your first listing.',
        link: '/dashboard/seller',
      },
      session,
    );
    return toAccount(promoted);
  });
}
