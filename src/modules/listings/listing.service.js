import { collections, withTransaction } from '../../config/db.js';
import { ApiError } from '../../utils/ApiError.js';
import { createNotification } from '../notifications/notification.service.js';
import { getSellerRating } from '../reviews/review.service.js';
import { onSaleFilter, withCategoryAndSeller } from './listing.query.js';

// Matches listings that no buyer is paying for right now.
const notReserved = () => ({
  $or: [{ reservedUntil: null }, { reservedUntil: { $lte: new Date() } }],
});

export async function getPublic(id) {
  const [listing] = await collections.listings
    .aggregate([
      { $match: { _id: id, deletedAt: null, status: { $in: ['active', 'sold'] } } },
      ...withCategoryAndSeller,
      { $set: { isReserved: { $gt: ['$reservedUntil', '$$NOW'] } } },
      { $project: { reservedBy: 0, reservedUntil: 0, rejectionReason: 0, deletedAt: 0 } },
    ])
    .toArray();
  if (!listing) throw new ApiError(404, 'This listing is not available');

  const [seller, rating] = await Promise.all([
    collections.users.findOne({ _id: listing.sellerId }),
    getSellerRating(listing.sellerId),
  ]);
  if (!seller || seller.isBanned || seller.isSuspended) {
    throw new ApiError(404, 'This listing is not available');
  }
  return {
    ...listing,
    seller: { ...listing.seller, memberSince: seller.createdAt, ...rating },
  };
}

export async function addView(id) {
  await collections.listings.updateOne(
    { _id: id, ...(await onSaleFilter()) },
    { $inc: { views: 1 } },
  );
}

async function assertCategory(categoryId) {
  const category = await collections.categories.findOne({ _id: categoryId, isActive: true });
  if (!category) throw new ApiError(400, 'Choose a valid category');
}

export async function create(sellerId, details) {
  await assertCategory(details.categoryId);
  const now = new Date();
  const listing = {
    ...details,
    sellerId,
    status: 'pending',
    rejectionReason: null,
    isFeatured: false,
    views: 0,
    reservedBy: null,
    reservedUntil: null,
    deletedAt: null,
    createdAt: now,
    updatedAt: now,
  };
  await collections.listings.insertOne(listing);
  return listing;
}

const sameValue = (a, b) => JSON.stringify(a) === JSON.stringify(b);

async function notifyPriceDrop(listing, oldPrice) {
  const watchers = await collections.users
    .find({ wishlist: listing._id, isBanned: { $ne: true } }, { projection: { _id: 1 } })
    .toArray();
  if (!watchers.length) return;
  const format = (price) => `৳${price.toLocaleString('en-US')}`;
  await collections.notifications.insertMany(
    watchers.map(({ _id }) => ({
      userId: _id,
      type: 'price-drop',
      title: 'Price drop on a saved item',
      message: `${listing.title} went from ${format(oldPrice)} to ${format(listing.price)}.`,
      link: `/listings/${listing._id}`,
      isRead: false,
      createdAt: new Date(),
    })),
  );
}

export async function update(listing, changes) {
  if (listing.status === 'sold') {
    throw new ApiError(409, 'Sold listings cannot be edited. The order depends on these details.');
  }

  const changed = Object.keys(changes).filter((key) => !sameValue(changes[key], listing[key]));
  if (!changed.length) return listing;
  if (changed.includes('categoryId')) await assertCategory(changes.categoryId);

  // Reviewed content must be reviewed again. A new price alone need not be.
  const isPriceOnly = changed.every((key) => key === 'price');
  const wasReviewed = ['active', 'approved'].includes(listing.status);
  const status = isPriceOnly && wasReviewed ? listing.status : 'pending';

  const updated = await collections.listings.findOneAndUpdate(
    { _id: listing._id, status: listing.status, deletedAt: null, ...notReserved() },
    { $set: { ...changes, status, rejectionReason: null, updatedAt: new Date() } },
    { returnDocument: 'after' },
  );
  if (!updated) throw new ApiError(409, 'A buyer is paying for this item. Try again later.');

  if (updated.status === 'active' && updated.price < listing.price) {
    await notifyPriceDrop(updated, listing.price);
  }
  return updated;
}

export async function setPaused(listing, isPaused) {
  const [from, to] = isPaused ? ['active', 'approved'] : ['approved', 'active'];
  const updated = await collections.listings.findOneAndUpdate(
    { _id: listing._id, status: from, deletedAt: null, ...notReserved() },
    { $set: { status: to, updatedAt: new Date() } },
    { returnDocument: 'after' },
  );
  if (!updated) {
    throw new ApiError(
      409,
      isPaused ? 'Only listings on sale can be paused' : 'Only paused listings can be resumed',
    );
  }
  return updated;
}

// Soft delete: orders and reviews keep pointing at a real document.
async function softDelete(id) {
  const removed = await collections.listings.findOneAndUpdate(
    { _id: id, deletedAt: null, ...notReserved() },
    { $set: { deletedAt: new Date(), isFeatured: false } },
    { returnDocument: 'after' },
  );
  if (!removed) {
    throw new ApiError(409, 'This listing was already removed or a buyer is paying for it');
  }
  return removed;
}

export const removeOwn = (listing) => softDelete(listing._id);

export async function removeAsAdmin(id, reason) {
  const listing = await softDelete(id);
  await createNotification({
    userId: listing.sellerId,
    type: 'listing-removed',
    title: 'Listing removed',
    message: `${listing.title} was removed by an admin. Reason: ${reason}`,
    link: '/dashboard/seller/listings',
  });
}

function review(id, changes, notification) {
  return withTransaction(async (session) => {
    const listing = await collections.listings.findOneAndUpdate(
      { _id: id, status: 'pending', deletedAt: null },
      { $set: { ...changes, updatedAt: new Date() } },
      { session, returnDocument: 'after' },
    );
    if (!listing) throw new ApiError(409, 'This listing is not waiting for review');
    await createNotification({ userId: listing.sellerId, ...notification(listing) }, session);
    return listing;
  });
}

export const approve = (id) =>
  review(id, { status: 'active', rejectionReason: null }, ({ _id, title }) => ({
    type: 'listing-approved',
    title: 'Listing approved',
    message: `${title} is now on sale.`,
    link: `/listings/${_id}`,
  }));

export const reject = (id, reason) =>
  review(id, { status: 'rejected', rejectionReason: reason }, ({ _id, title }) => ({
    type: 'listing-rejected',
    title: 'Listing not approved',
    message: `${title}: ${reason}`,
    link: `/dashboard/seller/listings/${_id}/edit`,
  }));

export async function setFeatured(id, isFeatured) {
  const listing = await collections.listings.findOneAndUpdate(
    { _id: id, deletedAt: null, ...(isFeatured && { status: 'active' }) },
    { $set: { isFeatured } },
    { returnDocument: 'after' },
  );
  if (!listing) throw new ApiError(409, 'Only listings on sale can be featured');
  return listing;
}

export async function getForAdmin(id) {
  const [listing] = await collections.listings
    .aggregate([{ $match: { _id: id } }, ...withCategoryAndSeller])
    .toArray();
  if (!listing) throw new ApiError(404, 'Listing not found');
  return listing;
}
