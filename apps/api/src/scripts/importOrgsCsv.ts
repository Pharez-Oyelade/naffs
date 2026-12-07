import { readFileSync } from 'node:fs';
import path from 'node:path';
import { connectDb, disconnectDb } from '../config/db.js';
import { loadEnv } from '../config/env.js';
import { importOrgsFromCsv } from '../modules/orgs/orgs.csv.js';

async function main() {
  const csvPath = process.argv[2];
  if (!csvPath) {
    throw new Error('Usage: pnpm --filter @naffs/api import:orgs <path-to-orgs.csv>');
  }

  const env = loadEnv();
  await connectDb(env.MONGO_URI);
  const csvText = readFileSync(path.resolve(process.cwd(), csvPath), 'utf8');
  const summary = await importOrgsFromCsv(csvText);
  console.info('CSV import complete:', JSON.stringify(summary, null, 2));
  await disconnectDb();
}

main().catch(async (err) => {
  console.error('Failed to import orgs CSV:', err);
  await disconnectDb();
  process.exit(1);
});
