import 'dotenv/config';
import mongoose from 'mongoose';
import { readConfig } from './config/env.js';
import { ensureTransactionSupport } from './config/db.js';
import { createApp } from './app.js';
try {
  const config = readConfig(process.env);
  await mongoose.connect(config.MONGODB_URI, {
    serverSelectionTimeoutMS: 5000,
  });
  await ensureTransactionSupport();
  await Promise.all(
    mongoose.modelNames().map((name) => mongoose.model(name).init()),
  );
  const server = createApp(config).listen(config.PORT, () =>
    console.info('DevTrack API listening on port', config.PORT),
  );
  const stop = () =>
    server.close(async () => {
      await mongoose.disconnect();
    });
  process.once('SIGINT', stop);
  process.once('SIGTERM', stop);
} catch (error) {
  console.error(
    'Backend startup failed. Check environment settings and database connectivity.',
    error.name,
  );
  await mongoose.disconnect();
  process.exitCode = 1;
}
