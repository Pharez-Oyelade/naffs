import { createHash } from 'node:crypto';
import type { CloudinarySignUploadInput } from '@naffs/shared';
import type { AppEnv } from '../../config/env.js';
import { AppError } from '../../middleware/errorHandler.js';
import { recordAudit } from '../audit/audit.service.js';
import type { AuditActorCtx } from '../users/user.service.js';

export interface SignedUploadParams {
  cloudName: string;
  apiKey: string;
  timestamp: number;
  folder: string;
  publicId?: string;
  signature: string;
  uploadUrl: string;
}

export async function createSignedCloudinaryUpload(params: {
  input: CloudinarySignUploadInput;
  env: AppEnv;
  audit: AuditActorCtx;
}): Promise<SignedUploadParams> {
  const { CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, CLOUDINARY_API_SECRET } = params.env;
  if (!CLOUDINARY_CLOUD_NAME || !CLOUDINARY_API_KEY || !CLOUDINARY_API_SECRET) {
    throw new AppError(
      503,
      'CLOUDINARY_NOT_CONFIGURED',
      'Cloudinary credentials are not configured on this environment',
    );
  }

  const timestamp = Math.floor(Date.now() / 1000);
  const folder = `naffs/${params.input.folder}`;
  const signEntries: Array<[string, string | number]> = [['folder', folder]];

  if (params.input.publicIdHint) {
    signEntries.push(['public_id', params.input.publicIdHint]);
  }
  signEntries.push(['timestamp', timestamp]);
  signEntries.sort(([a], [b]) => a.localeCompare(b));

  const payloadToSign = signEntries.map(([k, v]) => `${k}=${v}`).join('&');
  const signature = createHash('sha1')
    .update(`${payloadToSign}${CLOUDINARY_API_SECRET}`, 'utf8')
    .digest('hex');

  await recordAudit({
    actorId: params.audit.actorId,
    actorEmail: params.audit.actorEmail,
    action: 'media.upload_signed',
    entity: 'media',
    entityId: folder,
    diff: { folder, publicIdHint: params.input.publicIdHint ?? null },
    requestId: params.audit.requestId,
    ip: params.audit.ip,
  });

  return {
    cloudName: CLOUDINARY_CLOUD_NAME,
    apiKey: CLOUDINARY_API_KEY,
    timestamp,
    folder,
    ...(params.input.publicIdHint ? { publicId: params.input.publicIdHint } : {}),
    signature,
    uploadUrl: `https://api.cloudinary.com/v1_1/${CLOUDINARY_CLOUD_NAME}/image/upload`,
  };
}
