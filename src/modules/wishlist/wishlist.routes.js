import { Router } from 'express';
import { collections } from '../../config/db.js';
import { requireAuth, requireRole } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import { ApiError } from '../../utils/ApiError.js';
import { idParams } from '../../utils/validation.js';
import { cardStages, onSaleFilter } from '../listings/listing.query.js';

const MAX_SAVED = 100;

async function list(req, res) {
  const { sellerId: goodStanding } = await onSaleFilter();
  // Sold items stay visible so buyers learn what happened to them.
  const data = await collections.listings
    .aggregate([
      {
        $match: {
          _id: { $in: req.user.wishlist ?? [] },
          status: { $in: ['active', 'sold'] },
          deletedAt: null,
          sellerId: goodStanding,
        },
      },
      { $sort: { status: 1, createdAt: -1 } },
      ...cardStages,
    ])
    .toArray();
  res.json({ success: true, data });
}

async function save(req, res) {
  const { id } = req.valid.params;
  const listing = await collections.listings.findOne({ _id: id, ...(await onSaleFilter()) });
  if (!listing) throw new ApiError(404, 'This listing is not available');
  if (listing.sellerId.equals(req.user._id)) {
    throw new ApiError(400, 'You cannot save your own listing');
  }

  const { matchedCount } = await collections.users.updateOne(
    { _id: req.user._id, [`wishlist.${MAX_SAVED - 1}`]: { $exists: false } },
    { $addToSet: { wishlist: id } },
  );
  if (!matchedCount) throw new ApiError(400, `You can save up to ${MAX_SAVED} listings`);
  res.json({ success: true, message: 'Saved to your wishlist' });
}

async function remove(req, res) {
  await collections.users.updateOne(
    { _id: req.user._id },
    { $pull: { wishlist: req.valid.params.id } },
  );
  res.json({ success: true, message: 'Removed from your wishlist' });
}

// /api/wishlist
export const wishlistRoutes = Router()
  .use(requireAuth, requireRole('user', 'seller'))
  .get('/', list)
  .put('/:id', validate({ params: idParams }), save)
  .delete('/:id', validate({ params: idParams }), remove);
