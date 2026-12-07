import { connectDb, disconnectDb } from '../config/db.js';
import { loadEnv } from '../config/env.js';
import { seedNigerianStates } from '../modules/orgs/orgs.service.js';

async function main() {
  const env = loadEnv();
  await connectDb(env.MONGO_URI);
  const res = await seedNigerianStates();
  console.info('Seeded Nigerian states:', res);
  await disconnectDb();
}

main().catch(async (err) => {
  console.error('Failed to seed states:', err);
  await disconnectDb();
  process.exit(1);
});
