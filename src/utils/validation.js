import { ObjectId } from 'mongodb';
import { z } from 'zod';
import { IMAGE_HOSTS } from '../config/constants.js';

export const objectId = z
  .string()
  .regex(/^[a-f\d]{24}$/i, 'Invalid id')
  .transform((value) => new ObjectId(value));

export const idParams = z.object({ id: objectId });

export const pageQuery = {
  page: z.coerce.number().int().min(1).max(100000).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(10),
};

export const trimmed = (label, min, max) =>
  z
    .string({ error: `${label} is required` })
    .trim()
    .min(min, min === 1 ? `${label} is required` : `${label} must be at least ${min} characters`)
    .max(max, `${label} must be at most ${max} characters`);

export const imageUrl = z
  .url({ protocol: /^https$/, error: 'Upload an image first' })
  .refine((value) => IMAGE_HOSTS.includes(new URL(value).hostname), 'Upload an image first');

export const atLeastOneField = (schema) =>
  schema.refine((value) => Object.keys(value).length > 0, 'Send at least one field to update');

export const phoneNumber = z
  .string({ error: 'Phone number is required' })
  .trim()
  .regex(/^(\+?880|0)1[3-9]\d{8}$/, 'Enter a valid Bangladeshi mobile number');
