import { mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { Readable } from 'node:stream';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import {
  AudioUploadSignInputSchema,
  GalleryAlbumInputSchema,
  GalleryPhotoBatchCreateSchema,
  GalleryPhotoBulkActionSchema,
  HighlightInputSchema,
  SermonInputSchema,
  SermonListQuerySchema,
  hasPermission,
} from '@naffs/shared';
import { createApp } from '../src/app.js';
import { SermonModel } from '../src/modules/media/media.model.js';
import {
  resolveSermonCollectionLabel,
  slugifyCollectionLabel,
} from '../src/modules/media/media.service.js';
import {
  LocalDiskAudioStorageProvider,
  S3CompatibleAudioStorageProvider,
  inspectImageMagicBytes,
  isValidMp3Header,
  parseHttpByteRange,
  sanitizeStorageKey,
} from '../src/modules/media/storage/audioStorage.provider.js';

describe('Phase 6 Media Hub — Standardized MP3 Uploads, HTTP Range Streaming & RBAC', () => {
  let tempDir: string;

  beforeAll(async () => {
    tempDir = await mkdtemp(path.join(os.tmpdir(), 'naffs-phase6-media-'));
  });

  afterAll(async () => {
    await rm(tempDir, { recursive: true, force: true });
  });

  it('validates MP3 magic bytes (ID3v2 & MPEG sync) and rejects disguised non-audio files', () => {
    // Valid ID3v2 header
    const id3Buf = Buffer.concat([Buffer.from([0x49, 0x44, 0x33, 0x03, 0x00]), Buffer.alloc(64)]);
    expect(isValidMp3Header(id3Buf)).toBe(true);

    // Valid raw MPEG1 Layer 3 frame sync (0xFF 0xFB)
    const mpegBuf = Buffer.concat([Buffer.from([0xff, 0xfb, 0x90, 0x64]), Buffer.alloc(64)]);
    expect(isValidMp3Header(mpegBuf)).toBe(true);

    // Valid MPEG frame preceded by leading zero padding
    const paddedMpeg = Buffer.concat([Buffer.alloc(16), Buffer.from([0xff, 0xf3, 0x44, 0xc4])]);
    expect(isValidMp3Header(paddedMpeg)).toBe(true);

    // Reject plain text / HTML / PNG pretending to be .mp3
    expect(isValidMp3Header(Buffer.from('<html>not audio</html>'))).toBe(false);
    expect(isValidMp3Header(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))).toBe(
      false,
    );
    expect(isValidMp3Header(Buffer.alloc(2))).toBe(false);
  });

  it('validates common web image magic bytes for local fallback uploads', () => {
    const png = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47]), Buffer.alloc(16)]);
    expect(inspectImageMagicBytes(png)).toEqual({ valid: true, mimeType: 'image/png', ext: 'png' });

    const webp = Buffer.concat([
      Buffer.from('RIFF'),
      Buffer.alloc(4),
      Buffer.from('WEBP'),
      Buffer.alloc(8),
    ]);
    expect(inspectImageMagicBytes(webp)).toEqual({
      valid: true,
      mimeType: 'image/webp',
      ext: 'webp',
    });

    const bad = Buffer.from('not-an-image-payload-at-all');
    expect(inspectImageMagicBytes(bad)).toEqual({ valid: false });
  });

  it('parses RFC 9110 HTTP Range headers accurately (full, partial, open-ended, suffix, invalid)', () => {
    expect(parseHttpByteRange(undefined, 1000)).toEqual({
      kind: 'full',
      start: 0,
      end: 999,
      chunkLength: 1000,
    });

    expect(parseHttpByteRange('bytes=0-99', 1000)).toEqual({
      kind: 'partial',
      start: 0,
      end: 99,
      chunkLength: 100,
    });

    expect(parseHttpByteRange('bytes=500-', 1000)).toEqual({
      kind: 'partial',
      start: 500,
      end: 999,
      chunkLength: 500,
    });

    // Suffix range (last 128 bytes)
    expect(parseHttpByteRange('bytes=-128', 1000)).toEqual({
      kind: 'partial',
      start: 872,
      end: 999,
      chunkLength: 128,
    });

    // Clamps end to totalSize - 1
    expect(parseHttpByteRange('bytes=900-9999', 1000)).toEqual({
      kind: 'partial',
      start: 900,
      end: 999,
      chunkLength: 100,
    });

    // Out of bounds / inverted / multi-range -> unsatisfiable (416)
    expect(parseHttpByteRange('bytes=1000-1200', 1000)).toEqual({ kind: 'unsatisfiable' });
    expect(parseHttpByteRange('bytes=500-200', 1000)).toEqual({ kind: 'unsatisfiable' });
    expect(parseHttpByteRange('bytes=0-10, 20-30', 1000)).toEqual({ kind: 'unsatisfiable' });
    expect(parseHttpByteRange('items=0-10', 1000)).toEqual({ kind: 'unsatisfiable' });
  });

  it('prevents path traversal in storage keys', () => {
    expect(sanitizeStorageKey('sermons/2026-12/grace-abc123.mp3')).toBe(
      'sermons/2026-12/grace-abc123.mp3',
    );
    expect(() => sanitizeStorageKey('../etc/passwd')).toThrow();
    expect(() => sanitizeStorageKey('sermons/../../secret.mp3')).toThrow();
  });

  it('validates Phase 6 shared Zod schemas for sermons, audio slots, albums & highlights', () => {
    expect(
      AudioUploadSignInputSchema.safeParse({
        fileName: 'day-3-message.mp3',
        mimeType: 'audio/mpeg',
        sizeBytes: 12_500_000,
        sermonSlugHint: 'carrier-of-glory',
      }).success,
    ).toBe(true);

    // Reject non-MP3 MIME type
    expect(
      AudioUploadSignInputSchema.safeParse({
        fileName: 'song.wav',
        mimeType: 'audio/wav',
        sizeBytes: 12_500_000,
      }).success,
    ).toBe(false);

    expect(
      SermonInputSchema.safeParse({
        slug: 'carrier-of-glory',
        title: 'The Carrier of Glory',
        speaker: 'Apostle Tolu Agboola',
        preachedAt: '2026-05-15',
        allowDownload: true,
        featured: true,
        audioAsset: {
          storageKey: 'sermons/2026-05/carrier-12345.mp3',
          storageDriver: 'local',
          mimeType: 'audio/mpeg',
          sizeBytes: 1024,
          durationSec: 2400,
        },
        status: 'published',
      }).success,
    ).toBe(true);

    // Album can be created with sections and without a coverImage upfront (auto-filled on first upload)
    expect(
      GalleryAlbumInputSchema.safeParse({
        slug: 'gsc-2026',
        title: 'Global Students Congress 2026',
        sections: ['Day 1 Morning', 'Day 1 Night', 'Day 2 Morning'],
        status: 'published',
      }).success,
    ).toBe(true);

    // Batch multi-image upload schema (no captions required)
    expect(
      GalleryPhotoBatchCreateSchema.safeParse({
        section: 'Day 1 Morning',
        credit: 'NaFFS Media Unit',
        photos: [
          {
            asset: {
              publicId: '/images/hero/Day 1 Night -10.webp',
              width: 1600,
              height: 1067,
              altText: 'Global Students Congress 2026 — Day 1 Morning · Photo 1',
            },
          },
          {
            asset: {
              publicId: '/images/hero/Day 2 Morning -38.webp',
              width: 1600,
              height: 1067,
              altText: 'Global Students Congress 2026 — Day 1 Morning · Photo 2',
            },
          },
        ],
      }).success,
    ).toBe(true);

    // Bulk move/delete action schema
    expect(
      GalleryPhotoBulkActionSchema.safeParse({
        photoIds: ['507f1f77bcf86cd799439011', '507f1f77bcf86cd799439012'],
        action: 'move_section',
        section: 'Day 2 Morning',
      }).success,
    ).toBe(true);

    // Server-side sermon pagination, sort & unified collection helpers
    const parsedQuery = SermonListQuerySchema.parse({
      page: '2',
      limit: '12',
      event: "GSC '26: Exceeding Great Army",
      sort: 'oldest',
    });
    expect(parsedQuery.page).toBe(2);
    expect(parsedQuery.limit).toBe(12);
    expect(parsedQuery.sort).toBe('oldest');

    expect(slugifyCollectionLabel("GSC '26: Exceeding Great Army")).toBe(
      'gsc-26-exceeding-great-army',
    );
    expect(
      resolveSermonCollectionLabel({
        eventLabel: "GSC '26: Exceeding Great Army",
        seriesTitle: 'Day 1',
      }),
    ).toBe("GSC '26: Exceeding Great Army");
    expect(resolveSermonCollectionLabel({ seriesTitle: 'Campus Series' })).toBe('Campus Series');

    expect(
      HighlightInputSchema.safeParse({
        title: 'Worship Night Recap',
        kind: 'photo_spotlight',
        coverImage: {
          publicId: '/images/hero/Day 1 Night -10.webp',
          width: 1200,
          height: 800,
          altText: 'Worship night highlight',
        },
      }).success,
    ).toBe(true);
  });

  it('generates S3-compatible presigned PUT and Range/Download GET URLs for R2/B2/Supabase', async () => {
    const s3Provider = new S3CompatibleAudioStorageProvider({
      endpoint: 'https://s3.us-west-004.backblazeb2.com',
      region: 'us-west-004',
      bucket: 'naffs-media-test',
      accessKeyId: 'test-access-key',
      secretAccessKey: 'test-secret-key',
      maxBytes: 80 * 1024 * 1024,
      localBaseDir: tempDir,
    });

    const slot = await s3Provider.createUploadSlot({
      fileName: 'congress-opening.mp3',
      mimeType: 'audio/mpeg',
      sizeBytes: 25_000_000,
      sermonSlugHint: 'congress-opening',
    });

    expect(slot.mode).toBe('s3_presigned_put');
    expect(slot.uploadUrl).toContain('X-Amz-Signature=');
    expect(slot.storageKey).toMatch(/^sermons\/\d{4}-\d{2}\/congress-opening-[a-f0-9]+\.mp3$/);

    const streamTarget = await s3Provider.resolveStreamTarget(slot.storageKey);
    expect(streamTarget.mode).toBe('redirect');
    if (streamTarget.mode === 'redirect') {
      expect(streamTarget.url).toContain('X-Amz-Signature=');
    }

    const downloadTarget = await s3Provider.resolveDownloadTarget(
      slot.storageKey,
      'congress-opening',
    );
    expect(downloadTarget.mode).toBe('redirect');
    if (downloadTarget.mode === 'redirect') {
      expect(downloadTarget.url).toContain('response-content-disposition=');
      expect(downloadTarget.url).toContain('attachment');
    }
  });

  it('serves real HTTP 206 Partial Content Range slices & enforces allowDownload toggle', async () => {
    const storageProvider = new LocalDiskAudioStorageProvider({
      localBaseDir: tempDir,
      maxBytes: 10 * 1024 * 1024,
    });

    // Write a synthetic valid MP3 buffer (ID3 header + predictable byte pattern)
    const payload = Buffer.alloc(1024);
    payload[0] = 0x49; // 'I'
    payload[1] = 0x44; // 'D'
    payload[2] = 0x33; // '3'
    payload[3] = 0x03;
    for (let i = 4; i < payload.length; i++) {
      payload[i] = i % 251;
    }

    const storageKey = 'sermons/2026-12/range-test.mp3';
    const localSlot = await storageProvider.createUploadSlot({
      fileName: 'range-test.mp3',
      mimeType: 'audio/mpeg',
      sizeBytes: payload.length,
      sermonSlugHint: 'range-test',
    });
    expect(localSlot.mode).toBe('local_put');
    expect(localSlot.uploadUrl).toContain('/api/v1/admin/media/audio/upload?key=');

    // Stream write in multiple chunks to verify saveLocalAudioStream + magic byte check
    const chunkedStream = Readable.from([
      payload.subarray(0, 128),
      payload.subarray(128, 512),
      payload.subarray(512),
    ]);
    const saved = await storageProvider.saveLocalAudioStream(storageKey, chunkedStream);
    expect(saved.sizeBytes).toBe(payload.length);

    // Disguised non-MP3 stream must be rejected and cleaned up
    await expect(
      storageProvider.saveLocalAudioStream(
        'sermons/2026-12/bad.mp3',
        Readable.from([Buffer.from('plain text not an mp3')]),
      ),
    ).rejects.toThrow(/valid MP3/i);

    const { app } = createApp({ storageProvider });

    const mockPublishedSermon = {
      _id: '507f1f77bcf86cd799439099',
      slug: 'range-test',
      title: 'Range Test Message',
      status: 'published',
      allowDownload: true,
      audioAsset: {
        storageKey,
        storageDriver: 'local',
        mimeType: 'audio/mpeg',
        sizeBytes: payload.length,
      },
    };

    const findOneSpy = vi
      .spyOn(SermonModel, 'findOne')
      .mockResolvedValue(mockPublishedSermon as never);
    const updateOneSpy = vi
      .spyOn(SermonModel, 'updateOne')
      .mockResolvedValue({ acknowledged: true } as never);

    try {
      // 1. Byte range request -> 206 Partial Content with exact slice
      const partialRes = await request(app)
        .get('/api/v1/public/media/sermons/range-test/stream')
        .set('Range', 'bytes=100-199')
        .buffer(true)
        .parse((res, cb) => {
          const chunks: Buffer[] = [];
          res.on('data', (chunk: Buffer) => chunks.push(chunk));
          res.on('end', () => cb(null, Buffer.concat(chunks)));
        });

      expect(partialRes.status).toBe(206);
      expect(partialRes.headers['accept-ranges']).toBe('bytes');
      expect(partialRes.headers['content-range']).toBe('bytes 100-199/1024');
      expect(partialRes.headers['content-length']).toBe('100');
      expect(partialRes.headers['content-type']).toBe('audio/mpeg');
      expect(Buffer.compare(partialRes.body as Buffer, payload.subarray(100, 200))).toBe(0);

      // 2. Out-of-range request -> 416 Range Not Satisfiable
      const invalidRangeRes = await request(app)
        .get('/api/v1/public/media/sermons/range-test/stream')
        .set('Range', 'bytes=5000-6000');
      expect(invalidRangeRes.status).toBe(416);
      expect(invalidRangeRes.headers['content-range']).toBe('bytes */1024');

      // 3. Download when allowDownload=true -> 200 attachment
      const downloadRes = await request(app).get(
        '/api/v1/public/media/sermons/range-test/download',
      );
      expect(downloadRes.status).toBe(200);
      expect(downloadRes.headers['content-disposition']).toBe(
        'attachment; filename="range-test.mp3"',
      );

      // 4. Download when allowDownload=false -> 403 DOWNLOAD_DISABLED
      mockPublishedSermon.allowDownload = false;
      const blockedRes = await request(app).get(
        '/api/v1/public/media/sermons/range-test/download',
      );
      expect(blockedRes.status).toBe(403);
      expect(blockedRes.body.code).toBe('DOWNLOAD_DISABLED');
    } finally {
      findOneSpy.mockRestore();
      updateOneSpy.mockRestore();
    }
  });

  it('enforces RBAC & auth guardrails across admin media endpoints', async () => {
    const editor = [{ role: 'content_editor' as const, scope: 'national' as const }];
    const eventMgr = [{ role: 'event_manager' as const, scope: 'national' as const }];
    const officer = [{ role: 'checkin_officer' as const, scope: 'national' as const }];

    expect(hasPermission(editor, 'media:read')).toBe(true);
    expect(hasPermission(editor, 'media:write')).toBe(true);
    expect(hasPermission(editor, 'media:publish')).toBe(true);

    expect(hasPermission(eventMgr, 'media:write')).toBe(true);
    expect(hasPermission(eventMgr, 'media:publish')).toBe(false);

    expect(hasPermission(officer, 'media:read')).toBe(false);

    const { app } = createApp();
    expect((await request(app).get('/api/v1/admin/overview')).status).toBe(401);
    expect((await request(app).get('/api/v1/admin/media/storage-status')).status).toBe(401);
    expect((await request(app).get('/api/v1/admin/media/sermons')).status).toBe(401);
    expect(
      (
        await request(app)
          .post('/api/v1/admin/media/audio/sign-upload')
          .send({ fileName: 'a.mp3', mimeType: 'audio/mpeg', sizeBytes: 1000 })
      ).status,
    ).toBe(401);
    expect((await request(app).get('/api/v1/admin/media/albums')).status).toBe(401);
    expect((await request(app).get('/api/v1/admin/media/highlights')).status).toBe(401);
  });
});
