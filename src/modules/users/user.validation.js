import { z } from 'zod';
import { SELLER_STATUSES } from '../../config/constants.js';
import { atLeastOneField, imageUrl, pageQuery, trimmed } from '../../utils/validation.js';

const phone = z
  .string()
  .trim()
  .regex(/^(\+?880|0)1[3-9]\d{8}$/, 'Enter a valid Bangladeshi mobile number');

// Strict: role, sellerStatus or isBanned in the body is an error, not ignored.
export const updateProfileBody = atLeastOneField(
  z.strictObject({
    name: trimmed('Name', 2, 60).optional(),
    profileImage: imageUrl.optional(),
    phone: phone.or(z.literal('')).optional(),
    address: z.string().trim().max(200, 'Address must be at most 200 characters').optional(),
  }),
);

export const updateBusinessBody = atLeastOneField(
  z.strictObject({
    businessName: trimmed('Business name', 2, 80).optional(),
    businessDescription: trimmed('Business description', 20, 600).optional(),
  }),
);

export const listUsersQuery = z.object({
  ...pageQuery,
  search: z.string().trim().max(100).optional(),
  banned: z.enum(['true', 'false']).optional(),
});

export const listSellersQuery = z.object({
  ...pageQuery,
  search: z.string().trim().max(100).optional(),
  sellerStatus: z.enum(SELLER_STATUSES).optional(),
});

export const banBody = z.strictObject({ isBanned: z.boolean() });
export const suspendBody = z.strictObject({ isSuspended: z.boolean() });
