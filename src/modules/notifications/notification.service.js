import { collections } from '../../config/db.js';

export function createNotification({ userId, type, title, message, link = null }, session) {
  return collections.notifications.insertOne(
    { userId, type, title, message, link, isRead: false, createdAt: new Date() },
    { session },
  );
}
