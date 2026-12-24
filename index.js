import { app } from './src/app.js';
import { connectToMongoDB } from './src/config/db.js';
import { env } from './src/config/env.js';

// Vercel imports the exported app and handles requests itself.
if (!process.env.VERCEL) {
  await connectToMongoDB();
  app.listen(env.port, (error) => {
    if (error) throw error;
    console.log(`bechedaw is running on port ${env.port}`);
  });
}

export default app;
