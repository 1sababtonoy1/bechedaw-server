import { closeMongoDB, connectToMongoDB } from '../src/config/db.js';
import { setupDatabase } from '../src/config/setupDatabase.js';

try {
  await connectToMongoDB();
  await setupDatabase();
  console.log('Collections, validators and indexes are ready');
} finally {
  await closeMongoDB();
}
