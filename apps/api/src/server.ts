import { createApp } from './app.js';
import { connectDb, disconnectDb } from './config/db.js';
import { loadEnv } from './config/env.js';


async function start(): Promise<void> {
  const env = loadEnv();
  await connectDb(env.MONGO_URI);

  const { app } = createApp({ env });
  const server = app.listen(env.PORT, () => {
    console.info(`naffs-api listening on port ${env.PORT} (${env.NODE_ENV})`);
  });

  const shutdown = async (signal: string): Promise<void> => {
    console.info(`Received ${signal}, shutting down gracefully...`);
    server.close(async () => {
      await disconnectDb();
      process.exit(0);
    });
  };

  process.on('SIGINT', () => void shutdown('SIGINT'));
  process.on('SIGTERM', () => void shutdown('SIGTERM'));
}

start().catch((err) => {
  console.error('Failed to start naffs-api:', err);
  process.exit(1);
});
