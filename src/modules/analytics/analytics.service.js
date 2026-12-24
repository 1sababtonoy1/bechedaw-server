import { collections } from '../../config/db.js';
import { getSellerRating, listByReviewer } from '../reviews/review.service.js';
import { countIf, isPaid, listingTotals, monthlyTrend, sumIf } from './pipelines.js';

const first = async (collection, pipeline, empty) => {
  const [result] = await collection.aggregate([...pipeline, { $unset: '_id' }]).toArray();
  return result ?? empty;
};
const all = (collection, pipeline) => collection.aggregate(pipeline).toArray();

const noListings = { total: 0, active: 0, paused: 0, pending: 0, sold: 0, rejected: 0 };

const recentOrders = (match) => [
  { $match: match },
  { $sort: { createdAt: -1 } },
  { $limit: 5 },
  { $project: { listing: 1, amount: 1, status: 1, paymentStatus: 1, createdAt: 1 } },
];

export async function forBuyer(user) {
  const mine = { buyerId: user._id };
  const [orders, monthly, recent, reviews, wishlist] = await Promise.all([
    first(
      collections.orders,
      [
        { $match: mine },
        {
          $group: {
            _id: null,
            total: { $sum: 1 },
            spent: sumIf(isPaid, '$amount'),
            delivered: countIf({ $eq: ['$status', 'delivered'] }),
          },
        },
      ],
      { total: 0, spent: 0, delivered: 0 },
    ),
    all(
      collections.orders,
      monthlyTrend({
        match: { ...mine, paymentStatus: 'paid' },
        totals: { orders: { $sum: 1 }, spent: { $sum: '$amount' } },
      }),
    ),
    all(collections.orders, recentOrders(mine)),
    listByReviewer(user._id, { page: 1, limit: 3 }),
    // The wishlist page hides removed items, so they are not counted either.
    collections.listings.countDocuments({
      _id: { $in: user.wishlist ?? [] },
      status: { $in: ['active', 'sold'] },
      deletedAt: null,
    }),
  ]);
  return {
    orders,
    wishlistCount: wishlist,
    monthly,
    recentOrders: recent,
    recentReviews: reviews.items,
  };
}

export async function forSeller(sellerId) {
  const sales = { sellerId, paymentStatus: { $in: ['paid', 'refunded'] } };
  const [listings, orders, monthly, recent, rating] = await Promise.all([
    first(
      collections.listings,
      [{ $match: { sellerId, deletedAt: null } }, { $group: { _id: null, ...listingTotals } }],
      noListings,
    ),
    first(
      collections.orders,
      [
        { $match: sales },
        {
          $group: {
            _id: null,
            total: { $sum: 1 },
            revenue: sumIf(isPaid, '$amount'),
            pendingShipments: countIf({ $eq: ['$status', 'confirmed'] }),
          },
        },
      ],
      { total: 0, revenue: 0, pendingShipments: 0 },
    ),
    all(
      collections.orders,
      monthlyTrend({
        match: sales,
        totals: { orders: { $sum: 1 }, revenue: sumIf(isPaid, '$amount') },
      }),
    ),
    all(collections.orders, recentOrders(sales)),
    getSellerRating(sellerId),
  ]);
  return { listings, orders, monthly, recentOrders: recent, ...rating };
}

export async function overview() {
  const [
    users,
    listings,
    { averageOrder, ...orders },
    monthlyOrders,
    monthlyListings,
    { pending: pendingApplications },
  ] = await Promise.all([
    first(
      collections.users,
      [
        {
          $group: {
            _id: null,
            total: { $sum: 1 },
            buyers: countIf({ $eq: ['$role', 'user'] }),
            sellers: countIf({ $eq: ['$role', 'seller'] }),
            pendingSellers: countIf({ $eq: ['$sellerStatus', 'pending'] }),
            approvedSellers: countIf({ $eq: ['$sellerStatus', 'approved'] }),
            banned: countIf({ $eq: ['$isBanned', true] }),
          },
        },
      ],
      {},
    ),
    first(
      collections.listings,
      [{ $match: { deletedAt: null } }, { $group: { _id: null, ...listingTotals } }],
      noListings,
    ),
    first(
      collections.orders,
      [
        {
          $group: {
            _id: null,
            total: { $sum: 1 },
            revenue: sumIf(isPaid, '$amount'),
            refunded: sumIf({ $eq: ['$paymentStatus', 'refunded'] }, '$amount'),
            openRefundRequests: countIf({ $eq: ['$refund.status', 'requested'] }),
            // $avg skips the nulls of unpaid orders.
            averageOrder: { $avg: { $cond: [isPaid, '$amount', null] } },
          },
        },
        { $set: { averageOrder: { $round: [{ $ifNull: ['$averageOrder', 0] }, 0] } } },
      ],
      { total: 0, revenue: 0, refunded: 0, openRefundRequests: 0, averageOrder: 0 },
    ),
    all(
      collections.orders,
      monthlyTrend({ totals: { orders: { $sum: 1 }, revenue: sumIf(isPaid, '$amount') } }),
    ),
    all(collections.listings, monthlyTrend({ totals: { listings: { $sum: 1 } } })),
    // Buyers can apply too, so this is not the number of pending sellers.
    first(
      collections.sellerApplications,
      [{ $match: { status: 'pending' } }, { $group: { _id: null, pending: { $sum: 1 } } }],
      { pending: 0 },
    ),
  ]);
  return {
    users,
    listings,
    orders,
    averageOrder,
    pendingApplications,
    monthlyOrders,
    monthlyListings,
  };
}

const popularCategories = [
  { $match: { deletedAt: null } },
  {
    $group: {
      _id: '$categoryId',
      listings: { $sum: 1 },
      sold: countIf({ $eq: ['$status', 'sold'] }),
    },
  },
  { $lookup: { from: 'categories', localField: '_id', foreignField: '_id', as: 'category' } },
  { $unwind: '$category' },
  { $project: { name: '$category.name', listings: 1, sold: 1 } },
  { $sort: { listings: -1, name: 1 } },
  { $limit: 8 },
];

const sellerPerformance = [
  { $match: { role: 'seller', sellerStatus: 'approved' } },
  {
    $lookup: {
      from: 'listings',
      localField: '_id',
      foreignField: 'sellerId',
      pipeline: [{ $match: { deletedAt: null } }, { $count: 'total' }],
      as: 'listings',
    },
  },
  {
    $lookup: {
      from: 'orders',
      localField: '_id',
      foreignField: 'sellerId',
      pipeline: [
        { $match: { paymentStatus: 'paid' } },
        { $group: { _id: null, total: { $sum: 1 }, revenue: { $sum: '$amount' } } },
      ],
      as: 'orders',
    },
  },
  {
    $project: {
      name: 1,
      businessName: 1,
      listings: { $ifNull: [{ $first: '$listings.total' }, 0] },
      orders: { $ifNull: [{ $first: '$orders.total' }, 0] },
      revenue: { $ifNull: [{ $first: '$orders.revenue' }, 0] },
    },
  },
  { $sort: { revenue: -1, listings: -1 } },
  { $limit: 10 },
];

export async function insights() {
  const [categories, sellers, applications, applicationTrend] = await Promise.all([
    all(collections.listings, popularCategories),
    all(collections.users, sellerPerformance),
    first(
      collections.sellerApplications,
      [
        {
          $group: {
            _id: null,
            total: { $sum: 1 },
            pending: countIf({ $eq: ['$status', 'pending'] }),
            approved: countIf({ $eq: ['$status', 'approved'] }),
            rejected: countIf({ $eq: ['$status', 'rejected'] }),
          },
        },
      ],
      { total: 0, pending: 0, approved: 0, rejected: 0 },
    ),
    all(
      collections.sellerApplications,
      monthlyTrend({
        match: { reviewedAt: { $type: 'date' } },
        dateField: '$reviewedAt',
        totals: {
          approved: countIf({ $eq: ['$status', 'approved'] }),
          rejected: countIf({ $eq: ['$status', 'rejected'] }),
        },
      }),
    ),
  ]);
  return { popularCategories: categories, sellers, applications, applicationTrend };
}
