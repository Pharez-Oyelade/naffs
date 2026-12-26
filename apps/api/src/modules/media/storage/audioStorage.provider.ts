import { randomBytes } from 'node:crypto';
import { createWriteStream } from 'node:fs';
import { mkdir, rename, stat, unlink, writeFile } from 'node:fs/promises';
import path from 'node:path';
import type { Readable } from 'node:stream';
import {
  DeleteObjectCommand,
  GetObjectCommand,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import type { AudioStorageDriver } from '@naffs/shared';
import type { AppEnv } from '../../../config/env.js';
import { AppError } from '../../../middleware/errorHandler.js';

export type ParsedByteRange =
  | { kind: 'full'; start: number; end: number; chunkLength: number }
  | { kind: 'partial'; start: number; end: number; chunkLength: number }
  | { kind: 'unsatisfiable' };

export type AudioUploadSlot =
  | {
      mode: 'local_put';
      driver: 'local';
      storageKey: string;
      uploadUrl: string;
      method: 'PUT';
      expiresInSec: number;
      headers: Record<string, string>;
      maxBytes: number;
    }
  | {
      mode: 's3_presigned_put';
      driver: 's3';
      storageKey: string;
      uploadUrl: string;
      method: 'PUT';
      expiresInSec: number;
      headers: Record<string, string>;
      maxBytes: number;
    };

export type AudioStreamTarget =
  | {
      mode: 'local_file';
      filePath: string;
      sizeBytes: number;
      mtimeMs: number;
    }
  | {
      mode: 'redirect';
      url: string;
    };

export interface LocalImageTarget {
  filePath: string;
  mimeType: string;
  sizeBytes: number;
  mtimeMs: number;
}

export interface IAudioStorageProvider {
  readonly driver: AudioStorageDriver;
  readonly maxBytes: number;
  readonly localBaseDir: string;
  createUploadSlot(params: {
    fileName: string;
    mimeType: 'audio/mpeg';
    sizeBytes: number;
    sermonSlugHint?: string;
  }): Promise<AudioUploadSlot>;
  saveLocalAudio(storageKey: string, data: Buffer): Promise<{ sizeBytes: number }>;
  saveLocalAudioStream(storageKey: string, stream: Readable): Promise<{ sizeBytes: number }>;
  resolveStreamTarget(storageKey: string): Promise<AudioStreamTarget>;
  resolveDownloadTarget(storageKey: string, downloadFilename: string): Promise<AudioStreamTarget>;
  deleteObject(storageKey: string): Promise<void>;
  saveLocalImage(params: {
    folder: string;
    data: Buffer;
    ext: string;
  }): Promise<{ imageKey: string; publicPath: string; sizeBytes: number }>;
  resolveLocalImage(imageKey: string): Promise<LocalImageTarget>;
}

/**
 * Validates that a binary buffer begins with a valid MP3 header:
 * either an ID3v2 tag ("ID3") or an MPEG audio frame sync word (11 set bits,
 * valid version != 01 and valid layer != 00). Scans past leading null padding.
 */
export function isValidMp3Header(buffer: Buffer): boolean {
  if (buffer.length < 4) return false;

  // ID3v2 header at start of file: 'I' 'D' '3' + valid major/revision (< 0xFF)
  if (
    buffer[0] === 0x49 &&
    buffer[1] === 0x44 &&
    buffer[2] === 0x33 &&
    buffer[3] !== 0xff &&
    (buffer.length < 5 || buffer[4] !== 0xff)
  ) {
    return true;
  }

  // Scan first 4 KB for MPEG frame sync (skips leading zero padding common in encoders)
  const scanLimit = Math.min(buffer.length - 2, 4096);
  for (let i = 0; i < scanLimit; i++) {
    const b0 = buffer[i] ?? 0;
    const b1 = buffer[i + 1] ?? 0;
    if (b0 === 0x00) continue;
    if (b0 === 0xff && (b1 & 0xe0) === 0xe0) {
      const mpegVersion = (b1 >> 3) & 0x03; // 0x01 is reserved
      const layer = (b1 >> 1) & 0x03; // 0x00 is reserved
      if (mpegVersion !== 0x01 && layer !== 0x00) {
        return true;
      }
    }
    // Non-null garbage before frame sync indicates a non-MP3 file
    return false;
  }

  return false;
}

/**
 * Validates common web image magic bytes for the local dev fallback uploader.
 */
export function inspectImageMagicBytes(
  buffer: Buffer,
): { valid: true; mimeType: string; ext: string } | { valid: false } {
  if (buffer.length < 12) return { valid: false };

  // JPEG: FF D8 FF
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return { valid: true, mimeType: 'image/jpeg', ext: 'jpg' };
  }
  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47
  ) {
    return { valid: true, mimeType: 'image/png', ext: 'png' };
  }
  // WebP: RIFF....WEBP
  if (
    buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buffer.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return { valid: true, mimeType: 'image/webp', ext: 'webp' };
  }
  // GIF: GIF87a / GIF89a
  const gifSig = buffer.subarray(0, 6).toString('ascii');
  if (gifSig === 'GIF87a' || gifSig === 'GIF89a') {
    return { valid: true, mimeType: 'image/gif', ext: 'gif' };
  }
  // AVIF: ....ftypavif or ....ftypavis
  if (buffer.subarray(4, 8).toString('ascii') === 'ftyp') {
    const brand = buffer.subarray(8, 12).toString('ascii');
    if (brand === 'avif' || brand === 'avis') {
      return { valid: true, mimeType: 'image/avif', ext: 'avif' };
    }
  }

  return { valid: false };
}

/**
 * Parses a single RFC 9110 `Range: bytes=...` HTTP request header against a known file size.
 * Supports `bytes=start-end`, `bytes=start-`, and suffix `bytes=-suffix`.
 */
export function parseHttpByteRange(
  rangeHeader: string | undefined,
  totalSize: number,
): ParsedByteRange {
  if (!Number.isInteger(totalSize) || totalSize <= 0) {
    return { kind: 'unsatisfiable' };
  }

  if (!rangeHeader || !rangeHeader.trim()) {
    return { kind: 'full', start: 0, end: totalSize - 1, chunkLength: totalSize };
  }

  const trimmed = rangeHeader.trim();
  if (!trimmed.toLowerCase().startsWith('bytes=')) {
    return { kind: 'unsatisfiable' };
  }

  const spec = trimmed.slice(6).trim();
  // Reject multi-range specs or empty specs
  if (!spec || spec.includes(',')) {
    return { kind: 'unsatisfiable' };
  }

  const dashIdx = spec.indexOf('-');
  if (dashIdx === -1) {
    return { kind: 'unsatisfiable' };
  }

  const startStr = spec.slice(0, dashIdx).trim();
  const endStr = spec.slice(dashIdx + 1).trim();

  if (startStr === '' && endStr === '') {
    return { kind: 'unsatisfiable' };
  }

  let start: number;
  let end: number;

  if (startStr === '') {
    // Suffix byte range: bytes=-<suffixLength>
    if (!/^\d+$/.test(endStr)) return { kind: 'unsatisfiable' };
    const suffixLen = Number.parseInt(endStr, 10);
    if (!Number.isSafeInteger(suffixLen) || suffixLen <= 0) {
      return { kind: 'unsatisfiable' };
    }
    start = Math.max(0, totalSize - suffixLen);
    end = totalSize - 1;
  } else {
    if (!/^\d+$/.test(startStr)) return { kind: 'unsatisfiable' };
    start = Number.parseInt(startStr, 10);
    if (!Number.isSafeInteger(start) || start < 0 || start >= totalSize) {
      return { kind: 'unsatisfiable' };
    }
    if (endStr === '') {
      end = totalSize - 1;
    } else {
      if (!/^\d+$/.test(endStr)) return { kind: 'unsatisfiable' };
      const parsedEnd = Number.parseInt(endStr, 10);
      if (!Number.isSafeInteger(parsedEnd) || parsedEnd < start) {
        return { kind: 'unsatisfiable' };
      }
      end = Math.min(parsedEnd, totalSize - 1);
    }
  }

  return {
    kind: 'partial',
    start,
    end,
    chunkLength: end - start + 1,
  };
}

export function sanitizeStorageKey(rawKey: string): string {
  const normalized = rawKey.replace(/\\/g, '/').replace(/^\/+/, '').trim();
  if (
    !normalized ||
    normalized.includes('..') ||
    normalized.includes('//') ||
    !/^[a-zA-Z0-9/_.-]+$/.test(normalized)
  ) {
    throw new AppError(400, 'INVALID_STORAGE_KEY', 'Invalid media storage key');
  }
  return normalized;
}

export function buildAudioStorageKey(fileName: string, slugHint?: string): string {
  const now = new Date();
  const ym = `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, '0')}`;
  const rawBase = slugHint?.trim() || fileName.replace(/\.[^.]+$/, '');
  const slug =
    rawBase
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 64) || 'sermon';
  const suffix = randomBytes(5).toString('hex');
  return `sermons/${ym}/${slug}-${suffix}.mp3`;
}

function sanitizeDownloadFilename(rawName: string): string {
  const cleaned = rawName
    .toLowerCase()
    .replace(/[^a-z0-9-_]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);
  return `${cleaned || 'naffs-sermon'}.mp3`;
}

function resolveContainedPath(baseDir: string, relativeKey: string): string {
  const safeKey = sanitizeStorageKey(relativeKey);
  const resolvedBase = path.resolve(baseDir);
  const fullPath = path.resolve(resolvedBase, safeKey);
  if (!fullPath.startsWith(`${resolvedBase}${path.sep}`)) {
    throw new AppError(400, 'INVALID_STORAGE_KEY', 'Storage path escapes upload root');
  }
  return fullPath;
}

const MIME_BY_IMAGE_EXT: Record<string, string> = {
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
  gif: 'image/gif',
  avif: 'image/avif',
};

export class LocalDiskAudioStorageProvider implements IAudioStorageProvider {
  readonly driver = 'local' as const;
  readonly maxBytes: number;
  readonly localBaseDir: string;

  constructor(options: { localBaseDir: string; maxBytes: number }) {
    this.localBaseDir = path.resolve(options.localBaseDir);
    this.maxBytes = options.maxBytes;
  }

  async createUploadSlot(params: {
    fileName: string;
    mimeType: 'audio/mpeg';
    sizeBytes: number;
    sermonSlugHint?: string;
  }): Promise<AudioUploadSlot> {
    if (params.sizeBytes <= 0 || params.sizeBytes > this.maxBytes) {
      throw new AppError(
        413,
        'AUDIO_FILE_TOO_LARGE',
        `MP3 file exceeds the ${Math.round(this.maxBytes / (1024 * 1024))} MB upload limit`,
      );
    }

    const storageKey = buildAudioStorageKey(params.fileName, params.sermonSlugHint);
    return {
      mode: 'local_put',
      driver: 'local',
      storageKey,
      uploadUrl: `/api/v1/admin/media/audio/upload?key=${encodeURIComponent(storageKey)}`,
      method: 'PUT',
      expiresInSec: 600,
      headers: {
        'Content-Type': 'audio/mpeg',
      },
      maxBytes: this.maxBytes,
    };
  }

  async saveLocalAudio(storageKey: string, data: Buffer): Promise<{ sizeBytes: number }> {
    if (data.length === 0 || data.length > this.maxBytes) {
      throw new AppError(
        413,
        'AUDIO_FILE_TOO_LARGE',
        `MP3 file must be between 1 byte and ${Math.round(this.maxBytes / (1024 * 1024))} MB`,
      );
    }
    if (!isValidMp3Header(data)) {
      throw new AppError(
        400,
        'INVALID_AUDIO_FORMAT',
        'Uploaded file does not have a valid MP3 (ID3 or MPEG frame) header',
      );
    }

    const filePath = resolveContainedPath(path.join(this.localBaseDir, 'audio'), storageKey);
    await mkdir(path.dirname(filePath), { recursive: true });
    await writeFile(filePath, data);
    return { sizeBytes: data.length };
  }

  async saveLocalAudioStream(storageKey: string, stream: Readable): Promise<{ sizeBytes: number }> {
    const filePath = resolveContainedPath(path.join(this.localBaseDir, 'audio'), storageKey);
    await mkdir(path.dirname(filePath), { recursive: true });
    const tempPath = `${filePath}.${randomBytes(4).toString('hex')}.tmp`;

    const writer = createWriteStream(tempPath);
    let totalBytes = 0;
    const headerChunks: Buffer[] = [];
    let headerBytes = 0;
    let headerChecked = false;

    const cleanupTemp = async () => {
      writer.destroy();
      await unlink(tempPath).catch(() => {});
    };

    try {
      for await (const rawChunk of stream) {
        const chunk = Buffer.isBuffer(rawChunk) ? rawChunk : Buffer.from(rawChunk as Uint8Array);
        totalBytes += chunk.length;

        if (totalBytes > this.maxBytes) {
          throw new AppError(
            413,
            'AUDIO_FILE_TOO_LARGE',
            `MP3 file exceeds the ${Math.round(this.maxBytes / (1024 * 1024))} MB upload limit`,
          );
        }

        if (!headerChecked) {
          headerChunks.push(chunk);
          headerBytes += chunk.length;
          if (headerBytes >= 4096) {
            headerChecked = true;
            if (!isValidMp3Header(Buffer.concat(headerChunks))) {
              throw new AppError(
                400,
                'INVALID_AUDIO_FORMAT',
                'Uploaded file does not have a valid MP3 (ID3 or MPEG frame) header',
              );
            }
          }
        }

        if (!writer.write(chunk)) {
          await new Promise<void>((resolve, reject) => {
            writer.once('drain', resolve);
            writer.once('error', reject);
          });
        }
      }

      if (totalBytes === 0) {
        throw new AppError(400, 'EMPTY_AUDIO_UPLOAD', 'Uploaded audio file is empty');
      }

      if (!headerChecked && !isValidMp3Header(Buffer.concat(headerChunks))) {
        throw new AppError(
          400,
          'INVALID_AUDIO_FORMAT',
          'Uploaded file does not have a valid MP3 (ID3 or MPEG frame) header',
        );
      }

      await new Promise<void>((resolve, reject) => {
        writer.end(() => resolve());
        writer.once('error', reject);
      });

      await rename(tempPath, filePath);
      return { sizeBytes: totalBytes };
    } catch (err) {
      await cleanupTemp();
      throw err;
    }
  }

  async resolveStreamTarget(storageKey: string): Promise<AudioStreamTarget> {
    const filePath = resolveContainedPath(path.join(this.localBaseDir, 'audio'), storageKey);
    try {
      const info = await stat(filePath);
      if (!info.isFile()) {
        throw new AppError(404, 'AUDIO_NOT_FOUND', 'Audio file not found');
      }
      return {
        mode: 'local_file',
        filePath,
        sizeBytes: info.size,
        mtimeMs: info.mtimeMs,
      };
    } catch (err) {
      if (err instanceof AppError) throw err;
      throw new AppError(404, 'AUDIO_NOT_FOUND', 'Audio file not found on storage');
    }
  }

  async resolveDownloadTarget(storageKey: string): Promise<AudioStreamTarget> {
    return this.resolveStreamTarget(storageKey);
  }

  async deleteObject(storageKey: string): Promise<void> {
    try {
      const filePath = resolveContainedPath(path.join(this.localBaseDir, 'audio'), storageKey);
      await unlink(filePath);
    } catch {
      // Best-effort cleanup; ignore missing files
    }
  }

  async saveLocalImage(params: {
    folder: string;
    data: Buffer;
    ext: string;
  }): Promise<{ imageKey: string; publicPath: string; sizeBytes: number }> {
    const safeFolder = params.folder.replace(/[^a-z0-9_-]/gi, '').toLowerCase() || 'media';
    const imageKey = `${safeFolder}/${Date.now()}-${randomBytes(4).toString('hex')}.${params.ext}`;
    const filePath = resolveContainedPath(path.join(this.localBaseDir, 'images'), imageKey);
    await mkdir(path.dirname(filePath), { recursive: true });
    await writeFile(filePath, params.data);
    return {
      imageKey,
      publicPath: `/api/v1/public/media/local-images/${imageKey}`,
      sizeBytes: params.data.length,
    };
  }

  async resolveLocalImage(imageKey: string): Promise<LocalImageTarget> {
    const filePath = resolveContainedPath(path.join(this.localBaseDir, 'images'), imageKey);
    try {
      const info = await stat(filePath);
      if (!info.isFile()) {
        throw new AppError(404, 'IMAGE_NOT_FOUND', 'Image not found');
      }
      const ext = path.extname(filePath).replace('.', '').toLowerCase();
      return {
        filePath,
        mimeType: MIME_BY_IMAGE_EXT[ext] ?? 'application/octet-stream',
        sizeBytes: info.size,
        mtimeMs: info.mtimeMs,
      };
    } catch (err) {
      if (err instanceof AppError) throw err;
      throw new AppError(404, 'IMAGE_NOT_FOUND', 'Image not found');
    }
  }
}

export class S3CompatibleAudioStorageProvider implements IAudioStorageProvider {
  readonly driver = 's3' as const;
  readonly maxBytes: number;
  readonly localBaseDir: string;
  private readonly bucket: string;
  private readonly publicBaseUrl?: string;
  private readonly client: S3Client;
  private readonly localImageDelegate: LocalDiskAudioStorageProvider;

  constructor(options: {
    endpoint: string;
    region: string;
    bucket: string;
    accessKeyId: string;
    secretAccessKey: string;
    publicBaseUrl?: string;
    forcePathStyle?: boolean;
    maxBytes: number;
    localBaseDir: string;
  }) {
    this.bucket = options.bucket;
    this.publicBaseUrl = options.publicBaseUrl?.replace(/\/+$/, '');
    this.maxBytes = options.maxBytes;
    this.localBaseDir = path.resolve(options.localBaseDir);
    this.localImageDelegate = new LocalDiskAudioStorageProvider({
      localBaseDir: this.localBaseDir,
      maxBytes: options.maxBytes,
    });

    // Disable automatic SDK checksum headers so browser presigned PUTs work seamlessly
    // on Cloudflare R2, Backblaze B2, Supabase Storage, and MinIO.
    this.client = new S3Client({
      endpoint: options.endpoint,
      region: options.region,
      forcePathStyle: options.forcePathStyle ?? false,
      credentials: {
        accessKeyId: options.accessKeyId,
        secretAccessKey: options.secretAccessKey,
      },
      requestChecksumCalculation: 'WHEN_REQUIRED',
      responseChecksumValidation: 'WHEN_REQUIRED',
    });
  }

  async createUploadSlot(params: {
    fileName: string;
    mimeType: 'audio/mpeg';
    sizeBytes: number;
    sermonSlugHint?: string;
  }): Promise<AudioUploadSlot> {
    if (params.sizeBytes <= 0 || params.sizeBytes > this.maxBytes) {
      throw new AppError(
        413,
        'AUDIO_FILE_TOO_LARGE',
        `MP3 file exceeds the ${Math.round(this.maxBytes / (1024 * 1024))} MB upload limit`,
      );
    }

    const storageKey = buildAudioStorageKey(params.fileName, params.sermonSlugHint);
    const command = new PutObjectCommand({
      Bucket: this.bucket,
      Key: storageKey,
      ContentType: 'audio/mpeg',
      ContentLength: params.sizeBytes,
      CacheControl: 'public, max-age=31536000, immutable',
    });

    const uploadUrl = await getSignedUrl(this.client, command, { expiresIn: 600 });
    return {
      mode: 's3_presigned_put',
      driver: 's3',
      storageKey,
      uploadUrl,
      method: 'PUT',
      expiresInSec: 600,
      headers: {
        'Content-Type': 'audio/mpeg',
      },
      maxBytes: this.maxBytes,
    };
  }

  async saveLocalAudio(): Promise<{ sizeBytes: number }> {
    throw new AppError(
      400,
      'DIRECT_S3_UPLOAD_REQUIRED',
      'S3 storage driver is active; upload directly using the presigned PUT URL',
    );
  }

  async saveLocalAudioStream(): Promise<{ sizeBytes: number }> {
    throw new AppError(
      400,
      'DIRECT_S3_UPLOAD_REQUIRED',
      'S3 storage driver is active; upload directly using the presigned PUT URL',
    );
  }

  async resolveStreamTarget(storageKey: string): Promise<AudioStreamTarget> {
    const safeKey = sanitizeStorageKey(storageKey);
    if (this.publicBaseUrl) {
      const encodedKey = safeKey.split('/').map(encodeURIComponent).join('/');
      return {
        mode: 'redirect',
        url: `${this.publicBaseUrl}/${encodedKey}`,
      };
    }

    // Works on private buckets (e.g. Backblaze B2 zero-card tier):
    // browsers forward `Range: bytes=...` headers automatically to presigned S3 GET URLs.
    const command = new GetObjectCommand({
      Bucket: this.bucket,
      Key: safeKey,
    });
    const url = await getSignedUrl(this.client, command, { expiresIn: 900 });
    return { mode: 'redirect', url };
  }

  async resolveDownloadTarget(
    storageKey: string,
    downloadFilename: string,
  ): Promise<AudioStreamTarget> {
    const safeKey = sanitizeStorageKey(storageKey);
    const safeFilename = sanitizeDownloadFilename(downloadFilename);
    const command = new GetObjectCommand({
      Bucket: this.bucket,
      Key: safeKey,
      ResponseContentDisposition: `attachment; filename="${safeFilename}"`,
      ResponseContentType: 'audio/mpeg',
    });
    const url = await getSignedUrl(this.client, command, { expiresIn: 600 });
    return { mode: 'redirect', url };
  }

  async deleteObject(storageKey: string): Promise<void> {
    try {
      const safeKey = sanitizeStorageKey(storageKey);
      await this.client.send(
        new DeleteObjectCommand({
          Bucket: this.bucket,
          Key: safeKey,
        }),
      );
    } catch {
      // Best-effort cleanup
    }
  }

  async saveLocalImage(params: {
    folder: string;
    data: Buffer;
    ext: string;
  }): Promise<{ imageKey: string; publicPath: string; sizeBytes: number }> {
    return this.localImageDelegate.saveLocalImage(params);
  }

  async resolveLocalImage(imageKey: string): Promise<LocalImageTarget> {
    return this.localImageDelegate.resolveLocalImage(imageKey);
  }
}

export function createAudioStorageProvider(env: AppEnv): IAudioStorageProvider {
  const defaultLocalDir = path.resolve(import.meta.dirname, '../../../../uploads');
  const localBaseDir = env.MEDIA_LOCAL_DIR
    ? path.resolve(env.MEDIA_LOCAL_DIR)
    : defaultLocalDir;

  if (env.MEDIA_STORAGE_DRIVER === 's3') {
    if (
      !env.MEDIA_S3_ENDPOINT ||
      !env.MEDIA_S3_BUCKET ||
      !env.MEDIA_S3_ACCESS_KEY_ID ||
      !env.MEDIA_S3_SECRET_ACCESS_KEY
    ) {
      throw new Error(
        'MEDIA_STORAGE_DRIVER=s3 requires MEDIA_S3_ENDPOINT, MEDIA_S3_BUCKET, MEDIA_S3_ACCESS_KEY_ID, and MEDIA_S3_SECRET_ACCESS_KEY',
      );
    }

    return new S3CompatibleAudioStorageProvider({
      endpoint: env.MEDIA_S3_ENDPOINT,
      region: env.MEDIA_S3_REGION,
      bucket: env.MEDIA_S3_BUCKET,
      accessKeyId: env.MEDIA_S3_ACCESS_KEY_ID,
      secretAccessKey: env.MEDIA_S3_SECRET_ACCESS_KEY,
      publicBaseUrl: env.MEDIA_S3_PUBLIC_BASE_URL,
      forcePathStyle: env.MEDIA_S3_FORCE_PATH_STYLE,
      maxBytes: env.MEDIA_AUDIO_MAX_BYTES,
      localBaseDir,
    });
  }

  return new LocalDiskAudioStorageProvider({
    localBaseDir,
    maxBytes: env.MEDIA_AUDIO_MAX_BYTES,
  });
}
