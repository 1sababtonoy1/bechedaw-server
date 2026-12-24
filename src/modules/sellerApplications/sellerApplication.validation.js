import { z } from 'zod';
import { APPLICATION_STATUSES } from '../../config/constants.js';
import { objectId, pageQuery, trimmed } from '../../utils/validation.js';

export const applyBody = z.strictObject({
  businessName: trimmed('Business name', 2, 80),
  businessDescription: trimmed('Business description', 20, 600),
});

export const listApplicationsQuery = z.object({
  ...pageQuery,
  status: z.enum(APPLICATION_STATUSES).optional(),
  user: objectId.optional(),
});

export const rejectBody = z.strictObject({ reason: trimmed('Reason', 5, 300) });
