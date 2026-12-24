import { z } from 'zod';
import { pageQuery, trimmed } from '../../utils/validation.js';

export const reviewBody = z.strictObject({
  rating: z.number().int().min(1, 'Choose a rating from 1 to 5').max(5, 'Choose a rating from 1 to 5'),
  comment: trimmed('Comment', 5, 500),
});

export const listReviewsQuery = z.object(pageQuery);

export const adminReviewsQuery = z.object({
  ...pageQuery,
  search: z.string().trim().max(100).optional(),
  rating: z.coerce.number().int().min(1).max(5).optional(),
});
