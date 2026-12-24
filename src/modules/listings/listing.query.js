import { collections } from '../../config/db.js';
import { escapeRegex, paginate } from '../../utils/query.js';

const sorts = {
  newest: { createdAt: -1 },
  oldest: { createdAt: 1 },
  'price-asc': { price: 1 },
  'price-desc': { price: -1 },
  popular: { views: -1 },
};

const contains = (value) => ({ $regex: escapeRegex(value), $options: 'i' });

const lookupOne = (from, localField, as, project) => [
  {
    $lookup: {
      from,
      localField,
      foreignField: '_id',
      pipeline: [{ $project: project }],
      as,
    },
  },
  { $set: { [as]: { $first: `$${as}` } } },
];

export const withCategoryAndSeller = [
  ...lookupOne('categories', 'categoryId', 'category', { name: 1 }),
  ...lookupOne('users', 'sellerId', 'seller', { name: 1, businessName: 1, profileImage: 1 }),
];

// What a listing card needs. Full descriptions stay on the details page.
export const cardStages = [
  ...withCategoryAndSeller,
  {
    $project: {
      title: 1,
      shortDescription: { $substrCP: ['$description', 0, 140] },
      image: { $first: '$images' },
      price: 1,
      condition: 1,
      location: 1,
      status: 1,
      isFeatured: 1,
      views: 1,
      createdAt: 1,
      category: 1,
      seller: 1,
      isReserved: { $gt: ['$reservedUntil', '$$NOW'] },
    },
  },
];

// On sale means: approved by an admin, not removed, and the seller is in good
// standing. Few sellers are blocked at a time, so their ids are read first.
export async function onSaleFilter() {
  const blockedSellers = await collections.users.distinct('_id', {
    role: 'seller',
    $or: [{ isBanned: true }, { isSuspended: true }],
  });
  return { status: 'active', deletedAt: null, sellerId: { $nin: blockedSellers } };
}

export function buildFilter({ search, category, minPrice, maxPrice, condition, location }) {
  const and = [];
  // Every word must appear in the title or the description, in any order.
  for (const word of search?.split(/\s+/).filter(Boolean) ?? []) {
    and.push({ $or: [{ title: contains(word) }, { description: contains(word) }] });
  }
  if (category) and.push({ categoryId: category });
  if (minPrice !== undefined) and.push({ price: { $gte: minPrice } });
  if (maxPrice !== undefined) and.push({ price: { $lte: maxPrice } });
  if (condition?.length) and.push({ condition: { $in: condition } });
  if (location) and.push({ location: contains(location) });
  return and.length ? { $and: and } : {};
}

export async function browse({ page, limit, sort, seller, ...filters }) {
  const match = { ...(await onSaleFilter()), ...buildFilter(filters) };
  if (seller) match.$and = [...(match.$and ?? []), { sellerId: seller }];
  return paginate(collections.listings, {
    match,
    sort: sorts[sort],
    page,
    limit,
    stages: cardStages,
  });
}

export async function featured(limit) {
  return collections.listings
    .aggregate([
      { $match: { ...(await onSaleFilter()), isFeatured: true } },
      { $sort: { createdAt: -1 } },
      { $limit: limit },
      ...cardStages,
    ])
    .toArray();
}

// Used by the seller and admin tables.
export function manage({ page, limit, sort, status, seller, featured: isFeatured, ...filters }) {
  return paginate(collections.listings, {
    match: {
      deletedAt: null,
      ...(status && { status }),
      ...(seller && { sellerId: seller }),
      ...(isFeatured && { isFeatured: isFeatured === 'true' }),
      ...buildFilter(filters),
    },
    sort: sorts[sort],
    page,
    limit,
    stages: [...cardStages.slice(0, -1), { $project: { reservedBy: 0 } }],
  });
}
