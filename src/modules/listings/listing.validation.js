import { z } from 'zod';
import { CONDITIONS, LISTING_STATUSES, MAX_PRICE, MIN_PRICE } from '../../config/constants.js';
import { atLeastOneField, imageUrl, objectId, pageQuery, trimmed } from '../../utils/validation.js';

const fields = {
  title: trimmed('Title', 5, 100),
  description: trimmed('Description', 20, 3000),
  images: z.array(imageUrl).min(1, 'Add at least one image').max(6, 'Add at most 6 images'),
  price: z
    .number({ error: 'Price is required' })
    .int('Price must be a whole number of taka')
    .min(MIN_PRICE, `Price must be at least ৳${MIN_PRICE}`)
    .max(MAX_PRICE, `Price must be at most ৳${MAX_PRICE.toLocaleString('en-US')}`),
  categoryId: objectId,
  condition: z.enum(CONDITIONS, 'Choose a condition'),
  location: trimmed('Location', 3, 80),
};

// Strict: a status, sellerId or isFeatured in the body is an error.
export const createListingBody = z.strictObject(fields);
export const updateListingBody = atLeastOneField(z.strictObject(fields).partial());

const optionalText = z.string().trim().max(100).optional();
const optionalPrice = z.coerce.number().min(0).optional();
const conditionList = z
  .string()
  .transform((value) => value.split(',').filter(Boolean))
  .pipe(z.array(z.enum(CONDITIONS)))
  .optional();

const filters = {
  search: optionalText,
  category: objectId.optional(),
  minPrice: optionalPrice,
  maxPrice: optionalPrice,
  condition: conditionList,
  location: optionalText,
  sort: z.enum(['newest', 'oldest', 'price-asc', 'price-desc', 'popular']).default('newest'),
};

export const browseQuery = z.object({
  ...pageQuery,
  limit: z.coerce.number().int().min(1).max(48).default(12),
  ...filters,
  seller: objectId.optional(),
});

export const manageQuery = z.object({
  ...pageQuery,
  ...filters,
  status: z.enum(LISTING_STATUSES).optional(),
  seller: objectId.optional(),
  featured: z.enum(['true', 'false']).optional(),
});

export const featuredQuery = z.object({ limit: z.coerce.number().int().min(1).max(12).default(8) });
export const pauseBody = z.strictObject({ isPaused: z.boolean() });
export const featureBody = z.strictObject({ isFeatured: z.boolean() });
export const reasonBody = z.strictObject({ reason: trimmed('Reason', 5, 300) });
