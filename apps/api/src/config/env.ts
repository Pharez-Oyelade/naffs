import { existsSync } from 'node:fs';
import path from 'node:path';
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
  MEDIA_STORAGE_DRIVER: z.enum(['local', 's3']).default('local'),
  MEDIA_LOCAL_DIR: z.string().optional(),
  MEDIA_AUDIO_MAX_BYTES: z.coerce.number().int().positive().default(83886080),
  MEDIA_S3_ENDPOINT: z.string().url().optional(),
  MEDIA_S3_REGION: z.string().min(1).default('auto'),
  MEDIA_S3_BUCKET: z.string().min(1).optional(),
  MEDIA_S3_ACCESS_KEY_ID: z.string().min(1).optional(),
  MEDIA_S3_SECRET_ACCESS_KEY: z.string().min(1).optional(),
  MEDIA_S3_PUBLIC_BASE_URL: z.string().url().optional(),
  MEDIA_S3_FORCE_PATH_STYLE: z
    .enum(['true', 'false'])
    .default('false')
    .transform((v) => v === 'true'),
});

export type AppEnv = z.infer<typeof EnvSchema>;

let localEnvLoaded = false;

function loadDotEnvIfPresent(): void {
  if (localEnvLoaded || process.env.NODE_ENV === 'test') {
    return;
  }
  localEnvLoaded = true;

  if (typeof process.loadEnvFile !== 'function') {
    return;
  }

  const candidates = [
    path.resolve(process.cwd(), '.env'),
    path.resolve(import.meta.dirname, '../../.env'),
  ];

  for (const candidate of candidates) {
    if (existsSync(candidate)) {
      process.loadEnvFile(candidate);
      break;
    }
  }
}

export function loadEnv(source: Record<string, string | undefined> = process.env): AppEnv {
  if (source === process.env) {
    loadDotEnvIfPresent();
  }

  // Treat empty-string placeholders from .env files as undefined so defaults/optionals apply
  const normalizedSource: Record<string, string | undefined> = {};
  for (const [key, val] of Object.entries(source)) {
    normalizedSource[key] = val === '' ? undefined : val;
  }

  const parsed = EnvSchema.safeParse(normalizedSource);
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
