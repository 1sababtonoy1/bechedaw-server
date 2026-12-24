import { createHash, randomBytes, scrypt } from 'node:crypto';
import { promisify } from 'node:util';
import { ObjectId } from 'mongodb';
import { closeMongoDB, collections, connectToMongoDB, db } from '../src/config/db.js';
import { setupDatabase } from '../src/config/setupDatabase.js';
import { accounts, categories } from './seed-data.js';
import { applications, listings, orders, people } from './seed-listings.js';

const DAY = 24 * 60 * 60 * 1000;
const ago = (days) => new Date(Date.now() - days * DAY);
const photo = (id) => `https://images.unsplash.com/photo-${id}?auto=format&fit=crop&w=1200&h=900&q=80`;

// The same key always gives the same id, so a second run finds its own records.
const seedId = (kind, key) =>
  new ObjectId(createHash('sha256').update(`bechedaw:${kind}:${key}`).digest('hex').slice(0, 24));

// Adds a record only if it is missing. Demo listings that visitors have bought
// or edited since the last run stay as they are.
const insertIfMissing = (collection, { _id, ...record }) =>
  collection.updateOne({ _id }, { $setOnInsert: record }, { upsert: true });

// Same format and cost settings as BetterAuth's password hasher, so seeded
// accounts log in through the normal form.
async function hashPassword(password) {
  const salt = randomBytes(16).toString('hex');
  const key = await promisify(scrypt)(password.normalize('NFKC'), salt, 64, {
    N: 16384,
    r: 16,
    p: 1,
    maxmem: 128 * 16384 * 16 * 2,
  });
  return `${salt}:${key.toString('hex')}`;
}

// Upserts by email, so running the seed again resets the demo accounts and
// leaves every other account alone.
async function seedAccount({ email, password, ...profile }) {
  const now = new Date();
  const user = await collections.users.findOneAndUpdate(
    { email },
    {
      $set: {
        profileImage: null,
        sellerStatus: null,
        ...profile,
        emailVerified: true,
        isBanned: false,
        isSuspended: false,
        // Older than the demo listings.
        createdAt: ago(320),
        updatedAt: now,
      },
      $setOnInsert: { wishlist: [] },
    },
    { upsert: true, returnDocument: 'after' },
  );

  await db.collection('account').updateOne(
    { userId: user._id, providerId: 'credential' },
    {
      $set: { password: await hashPassword(password), updatedAt: now },
      $setOnInsert: { accountId: user._id.toString(), createdAt: now },
    },
    { upsert: true },
  );
}

async function seedCategory({ name, ...details }) {
  await collections.categories.updateOne(
    { name },
    { $set: details, $setOnInsert: { isActive: true, createdAt: new Date() } },
    { upsert: true },
  );
}

// People who appear in listings and reviews. They have no password, so nobody
// can log in as them.
const seedPerson = ({ key, ...profile }) =>
  insertIfMissing(collections.users, {
    _id: seedId('user', key),
    email: `${key}@bechedaw.example`,
    profileImage: null,
    sellerStatus: null,
    ...profile,
    emailVerified: true,
    isBanned: false,
    isSuspended: false,
    wishlist: [],
    createdAt: ago(320),
    updatedAt: ago(320),
  });

function demoDocument() {
  const text = 'BT /F1 18 Tf 60 720 Td (Demo document. Not a real identity card.) Tj ET';
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>',
    `<< /Length ${text.length} >>\nstream\n${text}\nendstream`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
  ];
  let pdf = '%PDF-1.4\n';
  const offsets = objects.map((body, index) => {
    const offset = pdf.length;
    pdf += `${index + 1} 0 obj\n${body}\nendobj\n`;
    return offset;
  });
  const table = offsets.map((offset) => `${String(offset).padStart(10, '0')} 00000 n \n`).join('');
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${table}`;
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${pdf.indexOf('xref\n')}\n%%EOF`;
  return Buffer.from(pdf, 'latin1');
}

async function seedContent() {
  await Promise.all(people.map(seedPerson));

  // Demo accounts are looked up by email because BetterAuth may own their ids.
  const users = Object.fromEntries(people.map((person) => [person.key, { ...person, _id: seedId('user', person.key) }]));
  for (const { email } of accounts) {
    users[email.split('@')[0]] = await collections.users.findOne({ email });
  }
  const categoryIds = Object.fromEntries(
    (await collections.categories.find().toArray()).map(({ name, _id }) => [name, _id]),
  );
  const listingByKey = Object.fromEntries(listings.map((listing) => [listing.key, listing]));

  const data = demoDocument();
  await Promise.all(
    applications.map(({ user, status, daysAgo, rejectionReason = null, ...details }) =>
      insertIfMissing(collections.sellerApplications, {
        _id: seedId('application', user),
        userId: users[user]._id,
        businessName: details.businessName ?? users[user].businessName,
        businessDescription: details.businessDescription ?? users[user].businessDescription,
        nidOrDocument: { data, contentType: 'application/pdf', size: data.length },
        status,
        rejectionReason,
        reviewedBy: status === 'pending' ? null : users.admin._id,
        reviewedAt: status === 'pending' ? null : ago(daysAgo - 1),
        createdAt: ago(daysAgo),
      }),
    ),
  );

  await Promise.all(
    listings.map(({ key, seller, category, photo: photoId, daysAgo, rejectionReason = null, ...details }) =>
      insertIfMissing(collections.listings, {
        _id: seedId('listing', key),
        ...details,
        images: [photo(photoId)],
        categoryId: categoryIds[category],
        sellerId: users[seller]._id,
        rejectionReason,
        reservedBy: null,
        reservedUntil: null,
        deletedAt: null,
        createdAt: ago(daysAgo),
        updatedAt: ago(daysAgo),
      }),
    ),
  );

  await Promise.all(
    orders.map(async ({ listing: key, buyer, daysAgo, status, review, shippingAddress }) => {
      const listing = listingByKey[key];
      const orderId = seedId('order', key);
      const ids = {
        sellerId: users[listing.seller]._id,
        listingId: seedId('listing', key),
      };
      const isRefunded = status === 'refunded';
      const paymentStatus = isRefunded ? 'refunded' : 'paid';
      const steps = ['pending', 'confirmed', 'shipped', 'delivered', ...(isRefunded ? ['refunded'] : [])];

      await insertIfMissing(collections.orders, {
        _id: orderId,
        buyerId: users[buyer]._id,
        ...ids,
        listing: {
          title: listing.title,
          image: photo(listing.photo),
          condition: listing.condition,
          location: listing.location,
        },
        amount: listing.price,
        status,
        paymentStatus,
        shippingAddress,
        refund: isRefunded
          ? {
              status: 'approved',
              reason: 'One shelf arrived cracked and cannot hold books.',
              requestedAt: ago(daysAgo - 3),
              resolvedBy: users.admin._id,
              resolvedAt: ago(daysAgo - 4),
              adminNote: 'The photos show the damage.',
            }
          : null,
        timeline: steps.map((step, index) => ({ status: step, at: ago(daysAgo - index) })),
        expiresAt: ago(daysAgo),
        deliveredAt: ago(daysAgo - 3),
        isReviewed: Boolean(review),
        createdAt: ago(daysAgo),
        updatedAt: ago(daysAgo - steps.length + 1),
      });
      await insertIfMissing(collections.payments, {
        _id: seedId('payment', key),
        orderId,
        // Marked as demo data: no such payment exists at Stripe.
        transactionId: `DEMO-${key.toUpperCase()}`,
        amount: listing.price,
        method: 'stripe',
        status: paymentStatus,
        stripeSessionId: null,
        gatewayResponse: { demo: true },
        createdAt: ago(daysAgo),
        paidAt: ago(daysAgo),
      });
      if (review) {
        await insertIfMissing(collections.reviews, {
          _id: seedId('review', key),
          orderId,
          reviewerId: users[buyer]._id,
          ...ids,
          ...review,
          createdAt: ago(daysAgo - 5),
        });
      }
    }),
  );
}

try {
  await connectToMongoDB();
  await setupDatabase();
  await Promise.all(accounts.map(seedAccount));
  await Promise.all(categories.map(seedCategory));
  await seedContent();
  console.log(
    `Seeded ${accounts.length} demo accounts, ${categories.length} categories, ${listings.length} listings and ${orders.length} orders`,
  );
} finally {
  await closeMongoDB();
}
