import { Router } from 'express';
import { requireAuth, requireRole } from '../../middleware/auth.js';
import * as service from './analytics.service.js';

const send = (load) => async (req, res) => {
  res.json({ success: true, data: await load(req) });
};

// /api/analytics
export const buyerAnalyticsRoutes = Router()
  .use(requireAuth, requireRole('user', 'seller'))
  .get('/', send((req) => service.forBuyer(req.user)));

// /api/seller/analytics, behind requireAuth and requireApprovedSeller
export const sellerAnalyticsRoutes = Router()
  .get('/', send((req) => service.forSeller(req.user._id)));

// /api/admin/analytics, behind requireAuth and requireRole('admin')
export const adminAnalyticsRoutes = Router()
  .get('/overview', send(service.overview))
  .get('/insights', send(service.insights));
