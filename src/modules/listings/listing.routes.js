import { Router } from 'express';
import { collections } from '../../config/db.js';
import { requireNotSuspended, requireOwner } from '../../middleware/auth.js';
import { viewLimiter } from '../../middleware/rateLimit.js';
import { validate } from '../../middleware/validate.js';
import { idParams } from '../../utils/validation.js';
import * as controller from './listing.controller.js';
import {
  browseQuery,
  createListingBody,
  featureBody,
  featuredQuery,
  manageQuery,
  pauseBody,
  reasonBody,
  updateListingBody,
} from './listing.validation.js';

const byId = validate({ params: idParams });

// /api/listings, public
export const listingRoutes = Router()
  .get('/', validate({ query: browseQuery }), controller.browse)
  .get('/featured', validate({ query: featuredQuery }), controller.featured)
  .get('/:id', byId, controller.getPublic)
  .post('/:id/views', viewLimiter, byId, controller.addView);

const own = requireOwner(
  { findOne: (filter) => collections.listings.findOne({ ...filter, deletedAt: null }) },
  'sellerId',
  'Listing',
);

// /api/seller/listings, behind requireAuth and requireApprovedSeller
export const sellerListingRoutes = Router()
  .get('/', validate({ query: manageQuery }), controller.listOwn)
  .get('/:id', byId, own, controller.getOwn)
  .post('/', requireNotSuspended, validate({ body: createListingBody }), controller.create)
  .patch(
    '/:id',
    requireNotSuspended,
    validate({ params: idParams, body: updateListingBody }),
    own,
    controller.update,
  )
  .patch(
    '/:id/pause',
    requireNotSuspended,
    validate({ params: idParams, body: pauseBody }),
    own,
    controller.pause,
  )
  .delete('/:id', byId, own, controller.removeOwn);

// /api/admin/listings, behind requireAuth and requireRole('admin')
export const adminListingRoutes = Router()
  .get('/', validate({ query: manageQuery }), controller.listAll)
  .get('/:id', byId, controller.getForAdmin)
  .patch('/:id/approve', byId, controller.approve)
  .patch('/:id/reject', validate({ params: idParams, body: reasonBody }), controller.reject)
  .patch('/:id/feature', validate({ params: idParams, body: featureBody }), controller.feature)
  .delete('/:id', validate({ params: idParams, body: reasonBody }), controller.removeAsAdmin);
