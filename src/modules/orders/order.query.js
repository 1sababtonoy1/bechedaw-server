import { ObjectId } from 'mongodb';
import { collections } from '../../config/db.js';
import { escapeRegex, paginate } from '../../utils/query.js';

const person = (localField, as, fields) => [
  {
    $lookup: {
      from: 'users',
      localField,
      foreignField: '_id',
      pipeline: [{ $project: fields }],
      as,
    },
  },
  { $set: { [as]: { $first: `$${as}` } } },
];

const withPeople = [
  ...person('buyerId', 'buyer', { name: 1, email: 1, profileImage: 1 }),
  ...person('sellerId', 'seller', {
    name: 1,
    businessName: 1,
    email: 1,
    phone: 1,
    profileImage: 1,
  }),
];

const withReview = [
  {
    $lookup: {
      from: 'reviews',
      localField: '_id',
      foreignField: 'orderId',
      pipeline: [{ $project: { rating: 1, comment: 1, createdAt: 1 } }],
      as: 'review',
    },
  },
  { $set: { review: { $ifNull: [{ $first: '$review' }, null] } } },
];

export const listOrders = (match, { page, limit }) =>
  paginate(collections.orders, {
    match,
    sort: { createdAt: -1 },
    page,
    limit,
    stages: [...withPeople, ...withReview, { $project: { timeline: 0 } }],
  });

export async function listForAdmin({ search, from, to, buyer, seller, refund, ...query }) {
  const match = {
    ...(query.status && { status: query.status }),
    ...(query.paymentStatus && { paymentStatus: query.paymentStatus }),
    ...(refund && { 'refund.status': refund }),
    ...(buyer && { buyerId: buyer }),
    ...(seller && { sellerId: seller }),
  };
  if (from || to) {
    // "to" is a calendar day, so include all of it.
    const end = to && new Date(to.getTime() + 24 * 60 * 60 * 1000);
    match.createdAt = { ...(from && { $gte: from }), ...(end && { $lt: end }) };
  }
  if (search) {
    if (/^[a-f\d]{24}$/i.test(search)) {
      match._id = new ObjectId(search);
    } else {
      const pattern = { $regex: escapeRegex(search), $options: 'i' };
      const people = await collections.users.distinct('_id', {
        $or: [{ name: pattern }, { email: pattern }, { businessName: pattern }],
      });
      match.$or = [
        { buyerId: { $in: people } },
        { sellerId: { $in: people } },
        { 'listing.title': pattern },
      ];
    }
  }
  return listOrders(match, query);
}

export async function getDetails(orderId) {
  const [order] = await collections.orders
    .aggregate([
      { $match: { _id: orderId } },
      ...withPeople,
      ...withReview,
      {
        $lookup: {
          from: 'payments',
          localField: '_id',
          foreignField: 'orderId',
          pipeline: [
            { $sort: { createdAt: -1 } },
            { $limit: 1 },
            { $project: { transactionId: 1, amount: 1, method: 1, status: 1, createdAt: 1, paidAt: 1 } },
          ],
          as: 'payment',
        },
      },
      { $set: { payment: { $ifNull: [{ $first: '$payment' }, null] } } },
    ])
    .toArray();
  return order;
}
