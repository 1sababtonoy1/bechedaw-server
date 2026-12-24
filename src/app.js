import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import { connectToMongoDB } from './config/db.js';
import { env } from './config/env.js';
import { requireApprovedSeller, requireAuth, requireRole } from './middleware/auth.js';
import { errorHandler, notFound } from './middleware/errorHandler.js';
import { apiLimiter } from './middleware/rateLimit.js';
import {
  adminAnalyticsRoutes,
  buyerAnalyticsRoutes,
  sellerAnalyticsRoutes,
} from './modules/analytics/analytics.routes.js';
import { assistantRoutes } from './modules/assistant/assistant.routes.js';
import { adminCategoryRoutes, categoryRoutes } from './modules/categories/category.routes.js';
import {
  adminListingRoutes,
  listingRoutes,
  sellerListingRoutes,
} from './modules/listings/listing.routes.js';
import { notificationRoutes } from './modules/notifications/notification.routes.js';
import { adminOrderRoutes, orderRoutes, sellerOrderRoutes } from './modules/orders/order.routes.js';
import {
  adminPaymentRoutes,
  paymentRoutes,
  sellerPaymentRoutes,
  webhookRoute,
} from './modules/payments/payment.routes.js';
import { adminReviewRoutes, reviewRoutes } from './modules/reviews/review.routes.js';
import {
  adminSellerApplicationRoutes,
  sellerApplicationRoutes,
} from './modules/sellerApplications/sellerApplication.routes.js';
import { uploadRoutes } from './modules/uploads/upload.routes.js';
import { adminUserRoutes, userRoutes } from './modules/users/user.routes.js';
import { wishlistRoutes } from './modules/wishlist/wishlist.routes.js';

const app = express();

// Vercel puts one proxy in front of the app; rate limits need the client IP.
app.set('trust proxy', 1);

app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));
// Requests carry a Bearer token, not cookies, so credentials stay off.
app.use(cors({ origin: env.clientOrigins, maxAge: 86400 }));

app.get('/', (req, res) => {
  res.send('bechedaw is running');
});

const connect = async (req, res, next) => {
  await connectToMongoDB();
  next();
};

app.use('/api/payments/webhook', connect, webhookRoute);
app.use('/api', apiLimiter, express.json({ limit: '100kb' }), connect);

app.get('/api/health', (req, res) => res.json({ success: true, message: 'ok' }));

app.use('/api/users', userRoutes);
app.use('/api/seller-applications', sellerApplicationRoutes);
app.use('/api/categories', categoryRoutes);
app.use('/api/listings', listingRoutes);
app.use('/api/wishlist', wishlistRoutes);
app.use('/api/uploads', uploadRoutes);
app.use('/api/orders', orderRoutes);
app.use('/api/payments', paymentRoutes);
app.use('/api/reviews', reviewRoutes);
app.use('/api/notifications', notificationRoutes);
app.use('/api/analytics', buyerAnalyticsRoutes);
app.use('/api/assistant', assistantRoutes);

app.use(
  '/api/seller',
  requireAuth,
  requireApprovedSeller,
  express
    .Router()
    .use('/listings', sellerListingRoutes)
    .use('/orders', sellerOrderRoutes)
    .use('/payments', sellerPaymentRoutes)
    .use('/analytics', sellerAnalyticsRoutes),
);

app.use(
  '/api/admin',
  requireAuth,
  requireRole('admin'),
  express
    .Router()
    .use('/seller-applications', adminSellerApplicationRoutes)
    .use('/categories', adminCategoryRoutes)
    .use('/listings', adminListingRoutes)
    .use('/orders', adminOrderRoutes)
    .use('/transactions', adminPaymentRoutes)
    .use('/reviews', adminReviewRoutes)
    .use('/analytics', adminAnalyticsRoutes)
    .use('/', adminUserRoutes),
);

app.use(notFound);
app.use(errorHandler);

// Vercel finds this file by itself and serves the default export.
export default app;
