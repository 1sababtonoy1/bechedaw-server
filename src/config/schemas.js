import {
  APPLICATION_STATUSES,
  CONDITIONS,
  LISTING_STATUSES,
  ORDER_PAYMENT_STATUSES,
  ORDER_STATUSES,
  PAYMENT_STATUSES,
  ROLES,
  SELLER_STATUSES,
} from './constants.js';

const id = { bsonType: 'objectId' };
const string = { bsonType: 'string' };
const text = { bsonType: 'string', minLength: 1 };
const date = { bsonType: 'date' };
const bool = { bsonType: 'bool' };
const money = { bsonType: ['int', 'long', 'double'], minimum: 0 };
const oneOf = (values) => ({ enum: values });

const schema = (required, properties) => ({
  $jsonSchema: { bsonType: 'object', required, properties },
});

export const collectionDefinitions = {
  // BetterAuth writes this collection too, so only shared rules live here.
  users: {
    validator: schema(['name', 'email'], {
      name: string,
      email: text,
      role: oneOf(ROLES),
      sellerStatus: oneOf([...SELLER_STATUSES, null]),
      isBanned: { bsonType: ['bool', 'null'] },
      isSuspended: { bsonType: ['bool', 'null'] },
      wishlist: { bsonType: 'array', items: id },
    }),
    indexes: [
      { key: { email: 1 }, unique: true },
      { key: { role: 1, sellerStatus: 1, createdAt: -1 } },
    ],
  },

  categories: {
    validator: schema(['name', 'description', 'image', 'isActive', 'createdAt'], {
      name: text,
      description: string,
      image: string,
      isActive: bool,
      createdAt: date,
    }),
    indexes: [
      // Case-insensitive, so "Books" and "books" cannot both exist.
      { key: { name: 1 }, unique: true, collation: { locale: 'en', strength: 2 } },
    ],
  },

  listings: {
    validator: schema(
      [
        'title',
        'description',
        'images',
        'price',
        'categoryId',
        'condition',
        'location',
        'sellerId',
        'status',
        'isFeatured',
        'views',
        'createdAt',
        'updatedAt',
      ],
      {
        title: text,
        description: text,
        images: { bsonType: 'array', minItems: 1, items: text },
        price: { ...money, minimum: 1 },
        categoryId: id,
        condition: oneOf(CONDITIONS),
        location: text,
        sellerId: id,
        status: oneOf(LISTING_STATUSES),
        isFeatured: bool,
        views: { bsonType: ['int', 'long', 'double'], minimum: 0 },
        createdAt: date,
        updatedAt: date,
      },
    ),
    indexes: [
      { key: { status: 1, createdAt: -1 } },
      { key: { status: 1, price: 1 } },
      { key: { status: 1, views: -1 } },
      { key: { status: 1, categoryId: 1 } },
      { key: { sellerId: 1, createdAt: -1 } },
      { key: { categoryId: 1 } },
    ],
  },

  orders: {
    validator: schema(
      [
        'buyerId',
        'sellerId',
        'listingId',
        'amount',
        'status',
        'paymentStatus',
        'shippingAddress',
        'createdAt',
        'updatedAt',
      ],
      {
        buyerId: id,
        sellerId: id,
        listingId: id,
        amount: money,
        status: oneOf(ORDER_STATUSES),
        paymentStatus: oneOf(ORDER_PAYMENT_STATUSES),
        shippingAddress: { bsonType: 'object' },
        createdAt: date,
        updatedAt: date,
      },
    ),
    indexes: [
      { key: { buyerId: 1, createdAt: -1 } },
      { key: { sellerId: 1, createdAt: -1 } },
      { key: { status: 1, createdAt: -1 } },
      // Every item is one of a kind, so only one checkout can be open.
      {
        key: { listingId: 1 },
        name: 'one_open_order_per_listing',
        unique: true,
        partialFilterExpression: { status: 'pending' },
      },
      // An item can be sold once. A refund frees it to be sold again.
      {
        key: { listingId: 1 },
        name: 'one_paid_order_per_listing',
        unique: true,
        partialFilterExpression: { paymentStatus: 'paid' },
      },
    ],
  },

  payments: {
    validator: schema(
      ['orderId', 'transactionId', 'amount', 'method', 'status', 'createdAt'],
      {
        orderId: id,
        transactionId: text,
        amount: money,
        method: text,
        status: oneOf(PAYMENT_STATUSES),
        createdAt: date,
      },
    ),
    indexes: [
      { key: { transactionId: 1 }, unique: true },
      { key: { orderId: 1, createdAt: -1 } },
      { key: { status: 1, createdAt: -1 } },
      {
        key: { orderId: 1 },
        name: 'one_paid_payment_per_order',
        unique: true,
        partialFilterExpression: { status: 'paid' },
      },
    ],
  },

  reviews: {
    validator: schema(
      ['orderId', 'reviewerId', 'sellerId', 'listingId', 'rating', 'comment', 'createdAt'],
      {
        orderId: id,
        reviewerId: id,
        sellerId: id,
        listingId: id,
        rating: { bsonType: ['int', 'long', 'double'], minimum: 1, maximum: 5 },
        comment: string,
        createdAt: date,
      },
    ),
    indexes: [
      { key: { orderId: 1 }, unique: true },
      { key: { sellerId: 1, createdAt: -1 } },
      { key: { reviewerId: 1, createdAt: -1 } },
    ],
  },

  notifications: {
    validator: schema(['userId', 'type', 'title', 'message', 'isRead', 'createdAt'], {
      userId: id,
      type: text,
      title: text,
      message: string,
      isRead: bool,
      createdAt: date,
    }),
    indexes: [{ key: { userId: 1, createdAt: -1 } }],
  },

  sellerApplications: {
    validator: schema(
      ['userId', 'businessName', 'businessDescription', 'nidOrDocument', 'status', 'createdAt'],
      {
        userId: id,
        businessName: text,
        businessDescription: text,
        nidOrDocument: {
          bsonType: 'object',
          required: ['data', 'contentType'],
          properties: { data: { bsonType: 'binData' }, contentType: text },
        },
        status: oneOf(APPLICATION_STATUSES),
        createdAt: date,
      },
    ),
    indexes: [
      { key: { status: 1, createdAt: -1 } },
      { key: { userId: 1, createdAt: -1 } },
      {
        key: { userId: 1 },
        name: 'one_pending_application_per_user',
        unique: true,
        partialFilterExpression: { status: 'pending' },
      },
    ],
  },
};
