import { Router } from 'express';
import { requireAuth } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import { idParams } from '../../utils/validation.js';
import * as controller from './review.controller.js';
import { adminReviewsQuery, listReviewsQuery } from './review.validation.js';

// /api/reviews. Posting a review is POST /api/orders/:id/review.
export const reviewRoutes = Router()
  .get('/testimonials', controller.listTestimonials)
  .get(
    '/seller/:id',
    validate({ params: idParams, query: listReviewsQuery }),
    controller.listBySeller,
  )
  .get('/me', requireAuth, validate({ query: listReviewsQuery }), controller.listMine);

// /api/admin/reviews, behind requireAuth and requireRole('admin')
export const adminReviewRoutes = Router()
  .get('/', validate({ query: adminReviewsQuery }), controller.listAll)
  .delete('/:id', validate({ params: idParams }), controller.remove);
