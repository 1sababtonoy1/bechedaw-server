import { Router } from 'express';
import { requireAuth, requireRole } from '../../middleware/auth.js';
import { applicationLimiter } from '../../middleware/rateLimit.js';
import { uploadDocument } from '../../middleware/uploadDocument.js';
import { validate } from '../../middleware/validate.js';
import { idParams } from '../../utils/validation.js';
import * as controller from './sellerApplication.controller.js';
import { applyBody, listApplicationsQuery, rejectBody } from './sellerApplication.validation.js';

// /api/seller-applications
export const sellerApplicationRoutes = Router()
  .use(requireAuth, requireRole('user', 'seller'))
  .get('/me', controller.getMine)
  .post('/', applicationLimiter, uploadDocument, validate({ body: applyBody }), controller.apply);

// /api/admin/seller-applications, behind requireAuth and requireRole('admin')
export const adminSellerApplicationRoutes = Router()
  .get('/', validate({ query: listApplicationsQuery }), controller.list)
  .get('/:id/document', validate({ params: idParams }), controller.getDocument)
  .patch('/:id/approve', validate({ params: idParams }), controller.approve)
  .patch('/:id/reject', validate({ params: idParams, body: rejectBody }), controller.reject);
