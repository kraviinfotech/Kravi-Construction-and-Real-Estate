import 'dotenv/config';
import mongoose from 'mongoose';
import { env } from './config/env.js';
import { app } from './app.js';

async function start() {
  if (!env.accessSecret || !env.refreshSecret) throw new Error('JWT_ACCESS_SECRET and JWT_REFRESH_SECRET are required');
  await mongoose.connect(env.mongoUri, env.mongoDatabase ? { dbName: env.mongoDatabase } : {});
  const server = app.listen(env.port, () => console.log(`KRAVI BUILD API listening on port ${env.port} (database: ${mongoose.connection.name})`));
  const shutdown = async (signal) => {
    console.log(`${signal} received; shutting down`);
    server.close(async () => { await mongoose.disconnect(); process.exit(0); });
  };
  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}
start().catch((error) => { console.error('Failed to start API', error); process.exit(1); });
