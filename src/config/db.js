import { MongoClient } from 'mongodb';
import { env } from './env.js';

const uri = `mongodb+srv://${encodeURIComponent(env.dbUser)}:${encodeURIComponent(env.dbPassword)}@${env.dbHost}/`;

const client = new MongoClient(uri, {
  maxPoolSize: 10,
  serverSelectionTimeoutMS: 10000,
});

let connection;

// Reuses one connection per process, and per warm serverless instance.
// A failed attempt is cleared so the next request can try again.
export function connectToMongoDB() {
  connection ??= client.connect().catch((error) => {
    connection = undefined;
    throw error;
  });
  return connection;
}

export const db = client.db(env.dbName);

export const collections = {
  users: db.collection('users'),
  categories: db.collection('categories'),
  listings: db.collection('listings'),
  orders: db.collection('orders'),
  payments: db.collection('payments'),
  reviews: db.collection('reviews'),
  notifications: db.collection('notifications'),
  sellerApplications: db.collection('sellerApplications'),
  // Owned by BetterAuth. Express only ends the sessions of banned users.
  sessions: db.collection('session'),
};

export function withTransaction(work) {
  return client.withSession((session) =>
    session.withTransaction(() => work(session)),
  );
}

export function closeMongoDB() {
  connection = undefined;
  return client.close();
}
