import { z } from 'zod';

const EnvSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(4000),
  MONGO_URI: z.string().min(1).default('mongodb://127.0.0.1:27017/naffs_dev'),
  CORS_ORIGINS: z.string().default('http://localhost:3000'),
  JWT_ACCESS_SECRET: z
    .string()
    .min(16)
    .default('dev-only-access-secret-change-in-production-32chars'),
  JWT_REFRESH_SECRET: z
    .string()
    .min(16)
    .default('dev-only-refresh-secret-change-in-production-32chars'),
  ED25519_KEY_ID: z.string().min(1).default('naffs-k1'),
  ED25519_PRIVATE_KEY: z.string().optional(),
  ED25519_PUBLIC_KEY: z.string().optional(),
  EMAIL_PROVIDER: z.enum(['console', 'resend', 'smtp']).default('console'),
  RESEND_API_KEY: z.string().optional(),
  PAYSTACK_SECRET_KEY: z.string().optional(),
  CLOUDINARY_CLOUD_NAME: z.string().optional(),
  CLOUDINARY_API_KEY: z.string().optional(),
  CLOUDINARY_API_SECRET: z.string().optional(),
});

export type AppEnv = z.infer<typeof EnvSchema>;

export function loadEnv(source: Record<string, string | undefined> = process.env): AppEnv {
  const parsed = EnvSchema.safeParse(source);
  if (!parsed.success) {
    const details = parsed.error.issues
      .map((issue) => `${issue.path.join('.')}: ${issue.message}`)
      .join('; ');
    throw new Error(`Invalid API environment configuration: ${details}`);
  }

  if (parsed.data.NODE_ENV === 'production') {
    const requiredProdVars: Array<keyof AppEnv> = [
      'MONGO_URI',
      'JWT_ACCESS_SECRET',
      'JWT_REFRESH_SECRET',
      'ED25519_PRIVATE_KEY',
      'ED25519_PUBLIC_KEY',
    ];
    for (const key of requiredProdVars) {
      const value = parsed.data[key];
      if (!value || String(value).includes('dev-only')) {
        throw new Error(`Missing or unsafe production environment variable: ${key}`);
      }
    }
  }

  return parsed.data;
}
