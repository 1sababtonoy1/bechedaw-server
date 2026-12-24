import { Router } from 'express';
import { z } from 'zod';
import { collections } from '../../config/db.js';
import { requireAuth } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import { ApiError } from '../../utils/ApiError.js';
import { paginate } from '../../utils/query.js';
import { idParams, pageQuery } from '../../utils/validation.js';

async function list(req, res) {
  const userId = req.user._id;
  const [{ items, meta }, unread] = await Promise.all([
    paginate(collections.notifications, {
      match: { userId },
      sort: { createdAt: -1 },
      ...req.valid.query,
    }),
    collections.notifications.countDocuments({ userId, isRead: false }),
  ]);
  res.json({ success: true, data: items, meta: { ...meta, unread } });
}

async function markRead(req, res) {
  const { matchedCount } = await collections.notifications.updateOne(
    { _id: req.valid.params.id, userId: req.user._id },
    { $set: { isRead: true } },
  );
  if (!matchedCount) throw new ApiError(404, 'Notification not found');
  res.json({ success: true });
}

async function markAllRead(req, res) {
  await collections.notifications.updateMany(
    { userId: req.user._id, isRead: false },
    { $set: { isRead: true } },
  );
  res.json({ success: true, message: 'All notifications marked as read' });
}

// /api/notifications
export const notificationRoutes = Router()
  .use(requireAuth)
  .get('/', validate({ query: z.object(pageQuery) }), list)
  .patch('/read-all', markAllRead)
  .patch('/:id/read', validate({ params: idParams }), markRead);
