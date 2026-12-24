import { Router } from 'express';
import { requireApprovedSeller, requireAuth } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import { idParams } from '../../utils/validation.js';
import * as controller from './user.controller.js';
import {
  banBody,
  listSellersQuery,
  listUsersQuery,
  suspendBody,
  updateBusinessBody,
  updateProfileBody,
} from './user.validation.js';

// /api/users
export const userRoutes = Router()
  .use(requireAuth)
  .get('/me', controller.getMe)
  .patch('/me', validate({ body: updateProfileBody }), controller.updateMe)
  .patch(
    '/me/business',
    requireApprovedSeller,
    validate({ body: updateBusinessBody }),
    controller.updateBusiness,
  );

// /api/admin, behind requireAuth and requireRole('admin')
export const adminUserRoutes = Router()
  .get('/users', validate({ query: listUsersQuery }), controller.listUsers)
  .get('/users/:id', validate({ params: idParams }), controller.getUser)
  .patch('/users/:id/ban', validate({ params: idParams, body: banBody }), controller.banUser)
  .patch('/users/:id/promote', validate({ params: idParams }), controller.promoteUser)
  .get('/sellers', validate({ query: listSellersQuery }), controller.listSellers)
  .patch(
    '/sellers/:id/suspend',
    validate({ params: idParams, body: suspendBody }),
    controller.suspendSeller,
  );
