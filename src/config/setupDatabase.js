import { db } from './db.js';
import { collectionDefinitions } from './schemas.js';

const NAMESPACE_EXISTS = 48;

// Creates missing collections and indexes and refreshes validators.
// Safe to run again: it never drops data.
export async function setupDatabase() {
  for (const [name, { validator, indexes }] of Object.entries(collectionDefinitions)) {
    try {
      await db.createCollection(name, { validator });
    } catch (error) {
      if (error.code !== NAMESPACE_EXISTS) throw error;
      await db.command({ collMod: name, validator });
    }

    const existing = await db.collection(name).indexes();
    for (const { key, ...options } of indexes) {
      // BetterAuth creates its own unique index on users.email under another
      // name, and MongoDB refuses a second index with the same definition.
      const alreadyThere = existing.some(
        (index) =>
          JSON.stringify(index.key) === JSON.stringify(key) &&
          Boolean(index.unique) === Boolean(options.unique) &&
          JSON.stringify(index.partialFilterExpression) ===
            JSON.stringify(options.partialFilterExpression),
      );
      if (!alreadyThere) await db.collection(name).createIndex(key, options);
    }
  }
}
