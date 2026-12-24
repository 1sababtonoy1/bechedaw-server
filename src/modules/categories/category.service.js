import { collections } from '../../config/db.js';
import { ApiError } from '../../utils/ApiError.js';

const DUPLICATE_KEY = 11000;

const rejectDuplicateName = (error) => {
  if (error.code === DUPLICATE_KEY) {
    throw new ApiError(409, 'A category with this name already exists');
  }
  throw error;
};

const countListings = (match) => ({
  $lookup: {
    from: 'listings',
    localField: '_id',
    foreignField: 'categoryId',
    pipeline: [{ $match: match }, { $count: 'total' }],
    as: 'listingCount',
  },
});

const flattenCount = {
  $set: { listingCount: { $ifNull: [{ $first: '$listingCount.total' }, 0] } },
};

// Popular categories first, by the number of items on sale.
export function listActive() {
  return collections.categories
    .aggregate([
      { $match: { isActive: true } },
      countListings({ status: 'active' }),
      flattenCount,
      { $sort: { listingCount: -1, name: 1 } },
    ])
    .toArray();
}

export function listAll() {
  return collections.categories
    .aggregate([countListings({}), flattenCount, { $sort: { name: 1 } }])
    .toArray();
}

export async function getActive(id) {
  const category = await collections.categories.findOne({ _id: id, isActive: true });
  if (!category) throw new ApiError(404, 'Category not found');
  return category;
}

export async function create(details) {
  const category = { ...details, createdAt: new Date() };
  await collections.categories.insertOne(category).catch(rejectDuplicateName);
  return category;
}

export async function update(id, changes) {
  const category = await collections.categories
    .findOneAndUpdate({ _id: id }, { $set: changes }, { returnDocument: 'after' })
    .catch(rejectDuplicateName);
  if (!category) throw new ApiError(404, 'Category not found');
  return category;
}

export async function remove(id) {
  // Counts every listing, including sold and removed ones, because order
  // history still refers to them.
  const listing = await collections.listings.findOne(
    { categoryId: id },
    { projection: { _id: 1 } },
  );
  if (listing) {
    throw new ApiError(409, 'This category has listings. Deactivate it instead of deleting it.');
  }
  const { deletedCount } = await collections.categories.deleteOne({ _id: id });
  if (!deletedCount) throw new ApiError(404, 'Category not found');
}
