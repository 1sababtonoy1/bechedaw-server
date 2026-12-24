import { randomBytes, scrypt } from 'node:crypto';
import { promisify } from 'node:util';
import { closeMongoDB, collections, connectToMongoDB, db } from '../src/config/db.js';
import { setupDatabase } from '../src/config/setupDatabase.js';
import { accounts, categories } from './seed-data.js';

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
        updatedAt: now,
      },
      $setOnInsert: { wishlist: [], createdAt: now },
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

try {
  await connectToMongoDB();
  await setupDatabase();
  await Promise.all(accounts.map(seedAccount));
  await Promise.all(categories.map(seedCategory));
  console.log(`Seeded ${accounts.length} accounts and ${categories.length} categories`);
} finally {
  await closeMongoDB();
}
