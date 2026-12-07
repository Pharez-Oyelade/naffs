import bcrypt from 'bcryptjs';
import { connectDb, disconnectDb } from '../config/db.js';
import { loadEnv } from '../config/env.js';
import { recordAudit } from '../modules/audit/audit.service.js';
import { UserModel } from '../modules/users/user.model.js';

async function main() {
  const env = loadEnv();
  const email = process.env.BOOTSTRAP_ADMIN_EMAIL?.trim().toLowerCase();
  const password = process.env.BOOTSTRAP_ADMIN_PASSWORD;
  const name = process.env.BOOTSTRAP_ADMIN_NAME?.trim() || 'NaFFS National Admin';

  if (!email || !password || password.length < 10) {
    throw new Error(
      'Set BOOTSTRAP_ADMIN_EMAIL and BOOTSTRAP_ADMIN_PASSWORD (min 10 chars) to bootstrap an admin',
    );
  }

  await connectDb(env.MONGO_URI);

  const existing = await UserModel.findOne({ email }).lean();
  if (existing) {
    console.info(`Bootstrap admin ${email} already exists.`);
    await disconnectDb();
    return;
  }

  const passwordHash = await bcrypt.hash(password, 12);
  const admin = await UserModel.create({
    name,
    email,
    passwordHash,
    roles: [{ role: 'national_admin', scope: 'national' }],
    status: 'active',
  });

  await recordAudit({
    actorId: String(admin._id),
    actorEmail: admin.email,
    action: 'user.bootstrapped',
    entity: 'user',
    entityId: String(admin._id),
    diff: { email: admin.email, roles: admin.roles },
  });

  console.info(`Created bootstrap national_admin: ${admin.email}`);
  await disconnectDb();
}

main().catch(async (err) => {
  console.error('Failed to seed bootstrap admin:', err);
  await disconnectDb();
  process.exit(1);
});
