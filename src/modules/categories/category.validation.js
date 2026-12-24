import { z } from 'zod';
import { atLeastOneField, imageUrl, trimmed } from '../../utils/validation.js';

const fields = {
  name: trimmed('Name', 2, 40),
  description: trimmed('Description', 10, 200),
  image: imageUrl,
};

export const createCategoryBody = z.strictObject({ ...fields, isActive: z.boolean().default(true) });

export const updateCategoryBody = atLeastOneField(
  z.strictObject({ ...fields, isActive: z.boolean() }).partial(),
);
