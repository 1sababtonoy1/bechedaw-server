export const ROLES = ['admin', 'user', 'seller'];
export const SELLER_STATUSES = ['pending', 'approved', 'rejected'];
export const CONDITIONS = ['new', 'like-new', 'used', 'refurbished'];
export const LISTING_STATUSES = ['pending', 'approved', 'rejected', 'sold', 'active'];
export const ORDER_STATUSES = [
  'pending',
  'confirmed',
  'shipped',
  'delivered',
  'cancelled',
  'refunded',
];
export const ORDER_PAYMENT_STATUSES = ['unpaid', 'paid', 'failed', 'refunded'];
export const PAYMENT_STATUSES = ['pending', 'paid', 'failed', 'refunded'];
// A paid order can be refunded until this many days after delivery.
export const REFUND_WINDOW_DAYS = 7;
// Whole taka. Stripe rejects charges outside roughly this range.
export const MIN_PRICE = 100;
export const MAX_PRICE = 999999;
// Hosts the frontend is configured to load images from.
export const IMAGE_HOSTS = ['i.ibb.co', 'images.unsplash.com', 'lh3.googleusercontent.com'];
export const APPLICATION_STATUSES = ['pending', 'approved', 'rejected'];
