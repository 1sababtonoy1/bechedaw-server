import { Router } from 'express';
import { validate } from '../../middleware/validate.js';
import { idParams } from '../../utils/validation.js';
import * as controller from './category.controller.js';
import { createCategoryBody, updateCategoryBody } from './category.validation.js';

// /api/categories, public
export const categoryRoutes = Router()
  .get('/', controller.listActive)
  .get('/:id', validate({ params: idParams }), controller.getActive);

// /api/admin/categories, behind requireAuth and requireRole('admin')
export const adminCategoryRoutes = Router()
  .get('/', controller.listAll)
  .post('/', validate({ body: createCategoryBody }), controller.create)
  .patch('/:id', validate({ params: idParams, body: updateCategoryBody }), controller.update)
  .delete('/:id', validate({ params: idParams }), controller.remove);
