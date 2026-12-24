import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import { connectToMongoDB } from './config/db.js';
import { env } from './config/env.js';
import { requireAuth, requireRole } from './middleware/auth.js';
import { errorHandler, notFound } from './middleware/errorHandler.js';
import { apiLimiter } from './middleware/rateLimit.js';
import { adminCategoryRoutes, categoryRoutes } from './modules/categories/category.routes.js';
import {
  adminSellerApplicationRoutes,
  sellerApplicationRoutes,
} from './modules/sellerApplications/sellerApplication.routes.js';
import { adminUserRoutes, userRoutes } from './modules/users/user.routes.js';

export const app = express();

// Vercel puts one proxy in front of the app; rate limits need the client IP.
app.set('trust proxy', 1);

app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));
// Requests carry a Bearer token, not cookies, so credentials stay off.
app.use(cors({ origin: env.clientOrigins, maxAge: 86400 }));
app.use(express.json({ limit: '100kb' }));

app.get('/', (req, res) => {
  res.send('bechedaw is running');
});

app.use('/api', apiLimiter, async (req, res, next) => {
  await connectToMongoDB();
  next();
});

app.get('/api/health', (req, res) => res.json({ success: true, message: 'ok' }));

app.use('/api/users', userRoutes);
app.use('/api/seller-applications', sellerApplicationRoutes);
app.use('/api/categories', categoryRoutes);

app.use(
  '/api/admin',
  requireAuth,
  requireRole('admin'),
  express
    .Router()
    .use('/seller-applications', adminSellerApplicationRoutes)
    .use('/categories', adminCategoryRoutes)
    .use('/', adminUserRoutes),
);

app.use(notFound);
app.use(errorHandler);
