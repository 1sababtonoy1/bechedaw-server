import { collections, withTransaction } from '../../config/db.js';
import { ApiError } from '../../utils/ApiError.js';
import { escapeRegex, paginate } from '../../utils/query.js';
import { createNotification } from '../notifications/notification.service.js';

const lookupOne = (from, localField, as, project) => [
  {
    $lookup: { from, localField, foreignField: '_id', pipeline: [{ $project: project }], as },
  },
  { $set: { [as]: { $first: `$${as}` } } },
];

const withReviewer = lookupOne('users', 'reviewerId', 'reviewer', { name: 1, profileImage: 1 });
const withSeller = lookupOne('users', 'sellerId', 'seller', { name: 1, businessName: 1 });
const withListing = [
  ...lookupOne('listings', 'listingId', 'listing', { title: 1, image: { $first: '$images' } }),
];

export async function getSellerRating(sellerId) {
  const [rating] = await collections.reviews
    .aggregate([
      { $match: { sellerId } },
      { $group: { _id: null, average: { $avg: '$rating' }, reviewCount: { $sum: 1 } } },
      { $project: { _id: 0, reviewCount: 1, rating: { $round: ['$average', 1] } } },
    ])
    .toArray();
  return rating ?? { rating: null, reviewCount: 0 };
}

export function create(order, { rating, comment }) {
  if (order.status !== 'delivered') {
    throw new ApiError(409, 'You can review an order after it is delivered');
  }
  const alreadyReviewed = () => new ApiError(409, 'You have already reviewed this order');

  return withTransaction(async (session) => {
    // The mark on the order outlives the review, so a review removed by an
    // admin cannot simply be posted again.
    const marked = await collections.orders.updateOne(
      { _id: order._id, status: 'delivered', isReviewed: { $ne: true } },
      { $set: { isReviewed: true } },
      { session },
    );
    if (!marked.modifiedCount) throw alreadyReviewed();

    const review = {
      orderId: order._id,
      reviewerId: order.buyerId,
      sellerId: order.sellerId,
      listingId: order.listingId,
      rating,
      comment,
      createdAt: new Date(),
    };
    await collections.reviews.insertOne(review, { session });
    await createNotification(
      {
        userId: order.sellerId,
        type: 'review-received',
        title: 'New review',
        message: `You got ${rating} out of 5 for ${order.listing.title}.`,
        link: '/dashboard/seller',
      },
      session,
    );
    return review;
  }).catch((error) => {
    throw error.code === 11000 ? alreadyReviewed() : error;
  });
}

export const listByReviewer = (reviewerId, page) =>
  paginate(collections.reviews, {
    match: { reviewerId },
    sort: { createdAt: -1 },
    ...page,
    stages: [...withSeller, ...withListing],
  });

export const listBySeller = (sellerId, page) =>
  paginate(collections.reviews, {
    match: { sellerId },
    sort: { createdAt: -1 },
    ...page,
    stages: [
      ...withReviewer,
      ...withListing,
      { $project: { orderId: 0, reviewerId: 0 } },
    ],
  });

export async function listForAdmin({ search, rating, ...page }) {
  const match = rating ? { rating } : {};
  if (search) match.comment = { $regex: escapeRegex(search), $options: 'i' };
  return paginate(collections.reviews, {
    match,
    sort: { createdAt: -1 },
    ...page,
    stages: [...withReviewer, ...withSeller, ...withListing],
  });
}

// Real reviews for the home page.
export function listTestimonials() {
  return collections.reviews
    .aggregate([
      { $match: { rating: { $gte: 4 }, comment: { $regex: /^.{30,}/ } } },
      { $sort: { rating: -1, createdAt: -1 } },
      { $limit: 6 },
      ...withReviewer,
      ...withListing,
      {
        $project: {
          rating: 1,
          comment: 1,
          createdAt: 1,
          'reviewer.name': 1,
          'reviewer.profileImage': 1,
          'listing.title': 1,
        },
      },
    ])
    .toArray();
}

export async function remove(id) {
  const { deletedCount } = await collections.reviews.deleteOne({ _id: id });
  if (!deletedCount) throw new ApiError(404, 'Review not found');
}
