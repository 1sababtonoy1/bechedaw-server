import { ObjectId } from 'mongodb';
import { collections } from '../../config/db.js';
import { escapeRegex } from '../../utils/query.js';

const person = (localField, as) => [
  {
    $lookup: {
      from: 'users',
      localField,
      foreignField: '_id',
      pipeline: [{ $project: { name: 1, email: 1 } }],
      as,
    },
  },
  { $set: { [as]: { $first: `$${as}` } } },
];

// Payments joined with their order, buyer and seller. orderMatch limits the
// result to one buyer or seller; revenue covers every match, not just one page.
export async function listPayments({ page, limit, status, search, orderMatch = {} }) {
  const pattern = search && { $regex: escapeRegex(search), $options: 'i' };
  const searchMatch = pattern && {
    $or: [
      { transactionId: pattern },
      { 'buyer.name': pattern },
      { 'buyer.email': pattern },
      { 'seller.name': pattern },
      ...(ObjectId.isValid(search) ? [{ orderId: new ObjectId(search) }] : []),
    ],
  };

  const [result] = await collections.payments
    .aggregate([
      { $match: status ? { status } : {} },
      {
        $lookup: {
          from: 'orders',
          localField: 'orderId',
          foreignField: '_id',
          pipeline: [
            { $match: orderMatch },
            { $project: { buyerId: 1, sellerId: 1, status: 1, 'listing.title': 1 } },
          ],
          as: 'order',
        },
      },
      { $unwind: '$order' },
      ...person('order.buyerId', 'buyer'),
      ...person('order.sellerId', 'seller'),
      ...(searchMatch ? [{ $match: searchMatch }] : []),
      {
        $facet: {
          items: [
            { $sort: { createdAt: -1, _id: -1 } },
            { $skip: (page - 1) * limit },
            { $limit: limit },
            { $project: { gatewayResponse: 0, stripeSessionId: 0 } },
          ],
          totals: [
            {
              $group: {
                _id: null,
                total: { $sum: 1 },
                paidAmount: { $sum: { $cond: [{ $eq: ['$status', 'paid'] }, '$amount', 0] } },
                refundedAmount: {
                  $sum: { $cond: [{ $eq: ['$status', 'refunded'] }, '$amount', 0] },
                },
              },
            },
          ],
        },
      },
    ])
    .toArray();

  const { total = 0, paidAmount = 0, refundedAmount = 0 } = result.totals[0] ?? {};
  return {
    items: result.items,
    meta: { page, limit, total, totalPages: Math.ceil(total / limit), paidAmount, refundedAmount },
  };
}
