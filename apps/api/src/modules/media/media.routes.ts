import { createReadStream } from 'node:fs';
import express, { Router, type IRouter, type Request, type Response } from 'express';
import mongoose from 'mongoose';
import {
  ALLOWED_UPLOAD_FOLDERS,
  AudioUploadSignInputSchema,
  CloudinarySignUploadSchema,
  GalleryAlbumInputSchema,
  GalleryAlbumUpdateSchema,
  GalleryPhotoBatchCreateSchema,
  GalleryPhotoBulkActionSchema,
  GalleryPhotoCreateSchema,
  GalleryPhotoUpdateSchema,
  HighlightInputSchema,
  HighlightUpdateSchema,
  SermonInputSchema,
  SermonListQuerySchema,
  SermonUpdateSchema,
  hasPermission,
} from '@naffs/shared';
import type { AppEnv } from '../../config/env.js';
import { requireAuth } from '../../middleware/auth.js';
import { AppError } from '../../middleware/errorHandler.js';
import { requirePermission } from '../../middleware/rbac.js';
import { validateRequest } from '../../middleware/validate.js';
import { buildAuditContext, recordAudit } from '../audit/audit.service.js';
import { createSignedCloudinaryUpload } from './cloudinary.service.js';
import { SermonModel } from './media.model.js';
import {
  addPhotoToAlbum,
  addPhotosBatchToAlbum,
  bulkManageAlbumPhotos,
  createAlbum,
  createHighlight,
  createSermon,
  deleteAlbum,
  deleteHighlight,
  deletePhoto,
  deleteSermon,
  getAlbumPhotosById,
  getAlbumWithPhotosBySlug,
  getHomepageMediaBundle,
  getPublicSermonCollectionBySlug,
  getSermonBySlug,
  incrementSermonMetric,
  listAlbums,
  listHighlights,
  listPublicSermonCollections,
  listSermons,
  serializeSermon,
  updateAlbum,
  updateHighlight,
  updatePhoto,
  updateSermon,
} from './media.service.js';
import {
  inspectImageMagicBytes,
  parseHttpByteRange,
  sanitizeStorageKey,
  type IAudioStorageProvider,
} from './storage/audioStorage.provider.js';

function sanitizeDownloadFilename(slug: string): string {
  const cleaned = slug
    .toLowerCase()
    .replace(/[^a-z0-9-_]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);
  return `${cleaned || 'naffs-sermon'}.mp3`;
}

function streamLocalAudioFile(
  req: Request,
  res: Response,
  target: { filePath: string; sizeBytes: number; mtimeMs: number },
  options: {
    asDownload?: boolean;
    downloadFilename?: string;
    onInitialPlay?: () => void;
  } = {},
): void {
  res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
  res.setHeader('Accept-Ranges', 'bytes');
  res.setHeader('Content-Type', 'audio/mpeg');
  res.setHeader('ETag', `"naffs-audio-${target.sizeBytes}-${Math.floor(target.mtimeMs)}"`);

  if (options.asDownload) {
    const filename = sanitizeDownloadFilename(options.downloadFilename ?? 'naffs-sermon');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.setHeader('Cache-Control', 'private, max-age=3600');
    res.setHeader('Content-Length', String(target.sizeBytes));
    res.status(200);
    if (req.method === 'HEAD') {
      res.end();
      return;
    }
    const stream = createReadStream(target.filePath);
    stream.on('error', () => {
      if (!res.headersSent) {
        res.status(500).end();
      } else {
        res.destroy();
      }
    });
    stream.pipe(res);
    return;
  }

  res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');

  const parsed = parseHttpByteRange(req.header('range'), target.sizeBytes);
  if (parsed.kind === 'unsatisfiable') {
    res.setHeader('Content-Range', `bytes */${target.sizeBytes}`);
    res.status(416).json({
      code: 'RANGE_NOT_SATISFIABLE',
      message: 'Requested byte range is out of bounds',
      requestId: req.requestId,
    });
    return;
  }

  if (parsed.kind === 'partial') {
    res.status(206);
    res.setHeader('Content-Range', `bytes ${parsed.start}-${parsed.end}/${target.sizeBytes}`);
    res.setHeader('Content-Length', String(parsed.chunkLength));
  } else {
    res.status(200);
    res.setHeader('Content-Length', String(target.sizeBytes));
  }

  if (req.method === 'GET' && parsed.start === 0 && options.onInitialPlay) {
    options.onInitialPlay();
  }

  if (req.method === 'HEAD') {
    res.end();
    return;
  }

  const stream = createReadStream(target.filePath, { start: parsed.start, end: parsed.end });
  stream.on('error', () => {
    if (!res.headersSent) {
      res.status(500).end();
    } else {
      res.destroy();
    }
  });
  stream.pipe(res);
}

export function createPublicMediaRouter(deps: {
  env: AppEnv;
  storageProvider: IAudioStorageProvider;
}): IRouter {
  const router = Router();

  router.get('/media/home-bundle', async (_req, res) => {
    const bundle = await getHomepageMediaBundle();
    res.status(200).json(bundle);
  });

  router.get(
    '/media/sermons',
    validateRequest({ query: SermonListQuerySchema }),
    async (req, res) => {
      const query = req.validated?.query as ReturnType<typeof SermonListQuerySchema.parse>;
      const result = await listSermons(query, { publicOnly: true });
      res.status(200).json(result);
    },
  );

  router.get('/media/sermons/:slug', async (req, res) => {
    const doc = await getSermonBySlug(String(req.params.slug), { publicOnly: true });
    res.status(200).json({ sermon: serializeSermon(doc) });
  });

  // Supports GET and HEAD + RFC 9110 Range: bytes=start-end -> 206 Partial Content
  const handleStreamSermon = async (req: Request, res: Response) => {
    const doc = await getSermonBySlug(String(req.params.slug), { publicOnly: true });
    if (!doc.audioAsset?.storageKey) {
      throw new AppError(404, 'AUDIO_NOT_AVAILABLE', 'This sermon does not have an audio file attached');
    }

    const target = await deps.storageProvider.resolveStreamTarget(doc.audioAsset.storageKey);
    if (target.mode === 'redirect') {
      if (req.method === 'GET') {
        const rangeHeader = req.header('range');
        if (!rangeHeader || rangeHeader.startsWith('bytes=0-')) {
          incrementSermonMetric(String(doc._id), 'playCount');
        }
      }
      res.setHeader('Cache-Control', 'private, no-store');
      res.redirect(302, target.url);
      return;
    }

    streamLocalAudioFile(req, res, target, {
      onInitialPlay: () => incrementSermonMetric(String(doc._id), 'playCount'),
    });
  };

  router.get('/media/sermons/:slug/stream', handleStreamSermon);
  router.head('/media/sermons/:slug/stream', handleStreamSermon);

  router.get('/media/sermons/:slug/download', async (req, res) => {
    const doc = await getSermonBySlug(String(req.params.slug), { publicOnly: true });
    if (!doc.audioAsset?.storageKey) {
      throw new AppError(404, 'AUDIO_NOT_AVAILABLE', 'This sermon does not have an audio file attached');
    }
    if (!doc.allowDownload) {
      throw new AppError(403, 'DOWNLOAD_DISABLED', 'Downloads are disabled for this sermon');
    }

    incrementSermonMetric(String(doc._id), 'downloadCount');

    const target = await deps.storageProvider.resolveDownloadTarget(
      doc.audioAsset.storageKey,
      doc.slug,
    );
    if (target.mode === 'redirect') {
      res.setHeader('Cache-Control', 'private, no-store');
      res.redirect(302, target.url);
      return;
    }

    streamLocalAudioFile(req, res, target, {
      asDownload: true,
      downloadFilename: doc.slug,
    });
  });

  router.get('/media/collections', async (_req, res) => {
    const result = await listPublicSermonCollections();
    res.status(200).json(result);
  });

  router.get('/media/collections/:slug', async (req, res) => {
    const result = await getPublicSermonCollectionBySlug(String(req.params.slug));
    res.status(200).json(result);
  });

  router.get('/media/albums', async (req, res) => {
    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(50, Math.max(1, Number(req.query.limit) || 24));
    const result = await listAlbums({ publicOnly: true, page, limit });
    res.status(200).json(result);
  });

  router.get('/media/albums/:slug', async (req, res) => {
    const result = await getAlbumWithPhotosBySlug(String(req.params.slug), { publicOnly: true });
    res.status(200).json(result);
  });

  router.get('/media/highlights', async (req, res) => {
    const featuredOnly = req.query.featured === 'true';
    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(50, Math.max(1, Number(req.query.limit) || 24));
    const result = await listHighlights({ publicOnly: true, featuredOnly, page, limit });
    res.status(200).json(result);
  });

  // Local dev image fallback delivery (used only when Cloudinary credentials are not set)
  router.get('/media/local-images/:folder/:filename', async (req, res) => {
    const imageKey = sanitizeStorageKey(`${req.params.folder}/${req.params.filename}`);
    const target = await deps.storageProvider.resolveLocalImage(imageKey);
    res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
    res.setHeader('Content-Type', target.mimeType);
    res.setHeader('Content-Length', String(target.sizeBytes));
    res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    const stream = createReadStream(target.filePath);
    stream.on('error', () => {
      if (!res.headersSent) res.status(500).end();
      else res.destroy();
    });
    stream.pipe(res);
  });

  return router;
}

export function createAdminMediaRouter(deps: {
  env: AppEnv;
  storageProvider: IAudioStorageProvider;
}): IRouter {
  const router = Router();
  router.use(requireAuth);

  /* ------------------------- Storage & Upload Helpers ------------------------- */

  router.get('/storage-status', requirePermission('media:read'), (_req, res) => {
    const cloudinaryConfigured = Boolean(
      deps.env.CLOUDINARY_CLOUD_NAME &&
        deps.env.CLOUDINARY_API_KEY &&
        deps.env.CLOUDINARY_API_SECRET,
    );
    res.status(200).json({
      audioDriver: deps.storageProvider.driver,
      audioMaxBytes: deps.storageProvider.maxBytes,
      s3PublicBaseConfigured: Boolean(deps.env.MEDIA_S3_PUBLIC_BASE_URL),
      cloudinaryConfigured,
      localImageFallbackEnabled: !cloudinaryConfigured,
    });
  });

  // Existing Cloudinary signed image upload endpoint (preserves hero/events/orgs/media permissions)
  router.post(
    '/sign-upload',
    validateRequest({ body: CloudinarySignUploadSchema }),
    async (req, res, next) => {
      const roles = req.authUser!.roles;
      const canUpload =
        hasPermission(roles, 'media:write') ||
        hasPermission(roles, 'hero:write') ||
        hasPermission(roles, 'events:write') ||
        hasPermission(roles, 'orgs:write');

      if (!canUpload) {
        next(new AppError(403, 'FORBIDDEN', 'Missing permission to request signed image uploads'));
        return;
      }

      const input = req.validated?.body as ReturnType<typeof CloudinarySignUploadSchema.parse>;
      const signed = await createSignedCloudinaryUpload({
        input,
        env: deps.env,
        audit: buildAuditContext(req),
      });
      res.status(200).json(signed);
    },
  );

  // Local dev image fallback uploader (used when Cloudinary env keys are absent)
  router.post(
    '/local-image',
    express.raw({ type: ['image/*', 'application/octet-stream'], limit: '6mb' }),
    async (req, res, next) => {
      const roles = req.authUser!.roles;
      const canUpload =
        hasPermission(roles, 'media:write') ||
        hasPermission(roles, 'hero:write') ||
        hasPermission(roles, 'events:write') ||
        hasPermission(roles, 'orgs:write');

      if (!canUpload) {
        next(new AppError(403, 'FORBIDDEN', 'Missing permission to upload images'));
        return;
      }

      const folderRaw = String(req.query.folder ?? 'gallery');
      const folder = (ALLOWED_UPLOAD_FOLDERS as readonly string[]).includes(folderRaw)
        ? folderRaw
        : 'gallery';

      const bodyBuffer = Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0);
      if (bodyBuffer.length === 0) {
        next(new AppError(400, 'EMPTY_IMAGE_UPLOAD', 'Image body is empty'));
        return;
      }

      const inspected = inspectImageMagicBytes(bodyBuffer);
      if (!inspected.valid) {
        next(
          new AppError(
            400,
            'INVALID_IMAGE_FORMAT',
            'Only valid JPEG, PNG, WebP, AVIF, or GIF image files are supported',
          ),
        );
        return;
      }

      const saved = await deps.storageProvider.saveLocalImage({
        folder,
        data: bodyBuffer,
        ext: inspected.ext,
      });

      const audit = buildAuditContext(req);
      await recordAudit({
        actorId: audit.actorId,
        actorEmail: audit.actorEmail,
        action: 'media.local_image_uploaded',
        entity: 'media',
        entityId: saved.imageKey,
        diff: { folder, sizeBytes: saved.sizeBytes, mimeType: inspected.mimeType },
        requestId: audit.requestId,
        ip: audit.ip,
      });

      res.status(201).json({
        publicId: saved.publicPath,
        sizeBytes: saved.sizeBytes,
        mimeType: inspected.mimeType,
        storageDriver: 'local',
      });
    },
  );

  // Standardized MP3 upload slot signer (returns S3 presigned PUT or local PUT URL)
  router.post(
    '/audio/sign-upload',
    requirePermission('media:write'),
    validateRequest({ body: AudioUploadSignInputSchema }),
    async (req, res) => {
      const input = req.validated?.body as ReturnType<typeof AudioUploadSignInputSchema.parse>;
      const slot = await deps.storageProvider.createUploadSlot(input);

      const audit = buildAuditContext(req);
      await recordAudit({
        actorId: audit.actorId,
        actorEmail: audit.actorEmail,
        action: 'media.audio_upload_signed',
        entity: 'media',
        entityId: slot.storageKey,
        diff: {
          driver: slot.driver,
          sizeBytes: input.sizeBytes,
          fileName: input.fileName,
        },
        requestId: audit.requestId,
        ip: audit.ip,
      });

      res.status(200).json(slot);
    },
  );

  // Local MP3 streaming upload receiver (streams directly to disk without buffering 80MB in RAM)
  router.put('/audio/upload', requirePermission('media:write'), async (req, res) => {
    const rawKey = typeof req.query.key === 'string' ? req.query.key : '';
    const storageKey = sanitizeStorageKey(rawKey);
    const saved = await deps.storageProvider.saveLocalAudioStream(storageKey, req);

    res.status(200).json({
      storageKey,
      storageDriver: deps.storageProvider.driver,
      mimeType: 'audio/mpeg',
      sizeBytes: saved.sizeBytes,
    });
  });

  // Local audio preview stream for admins (allows previewing draft sermons before publishing)
  router.get('/sermons/:id/preview-stream', requirePermission('media:read'), async (req, res) => {
    const id = String(req.params.id);
    if (!mongoose.isValidObjectId(id)) {
      throw new AppError(400, 'INVALID_ID', 'Invalid sermon ID');
    }
    const doc = await SermonModel.findById(id);
    if (!doc || !doc.audioAsset?.storageKey) {
      throw new AppError(404, 'AUDIO_NOT_AVAILABLE', 'Sermon audio not found');
    }
    const target = await deps.storageProvider.resolveStreamTarget(doc.audioAsset.storageKey);
    if (target.mode === 'redirect') {
      res.setHeader('Cache-Control', 'private, no-store');
      res.redirect(302, target.url);
      return;
    }
    streamLocalAudioFile(req, res, target);
  });

  /* ------------------------------ Sermons CRUD ------------------------------ */

  router.get(
    '/sermons',
    requirePermission('media:read'),
    validateRequest({ query: SermonListQuerySchema }),
    async (req, res) => {
      const query = req.validated?.query as ReturnType<typeof SermonListQuerySchema.parse>;
      const result = await listSermons(query, { publicOnly: false });
      res.status(200).json(result);
    },
  );

  router.post(
    '/sermons',
    requirePermission('media:write'),
    validateRequest({ body: SermonInputSchema }),
    async (req, res) => {
      const input = req.validated?.body as ReturnType<typeof SermonInputSchema.parse>;
      const sermon = await createSermon({
        input,
        canPublish: hasPermission(req.authUser!.roles, 'media:publish'),
        audit: buildAuditContext(req),
      });
      res.status(201).json({ sermon });
    },
  );

  router.patch(
    '/sermons/:id',
    requirePermission('media:write'),
    validateRequest({ body: SermonUpdateSchema }),
    async (req, res) => {
      const input = req.validated?.body as ReturnType<typeof SermonUpdateSchema.parse>;
      const sermon = await updateSermon({
        id: String(req.params.id),
        input,
        canPublish: hasPermission(req.authUser!.roles, 'media:publish'),
        storageProvider: deps.storageProvider,
        audit: buildAuditContext(req),
      });
      res.status(200).json({ sermon });
    },
  );

  router.delete('/sermons/:id', requirePermission('media:write'), async (req, res) => {
    const result = await deleteSermon({
      id: String(req.params.id),
      storageProvider: deps.storageProvider,
      audit: buildAuditContext(req),
    });
    res.status(200).json(result);
  });

  /* -------------------------- Gallery Albums & Photos ------------------------ */

  router.get('/albums', requirePermission('media:read'), async (req, res) => {
    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(50, Math.max(1, Number(req.query.limit) || 24));
    const result = await listAlbums({ publicOnly: false, page, limit });
    res.status(200).json(result);
  });

  router.get('/albums/:id/photos', requirePermission('media:read'), async (req, res) => {
    const result = await getAlbumPhotosById(String(req.params.id));
    res.status(200).json(result);
  });

  router.post(
    '/albums',
    requirePermission('media:write'),
    validateRequest({ body: GalleryAlbumInputSchema }),
    async (req, res) => {
      const input = req.validated?.body as ReturnType<typeof GalleryAlbumInputSchema.parse>;
      const album = await createAlbum({
        input,
        canPublish: hasPermission(req.authUser!.roles, 'media:publish'),
        audit: buildAuditContext(req),
      });
      res.status(201).json({ album });
    },
  );

  router.patch(
    '/albums/:id',
    requirePermission('media:write'),
    validateRequest({ body: GalleryAlbumUpdateSchema }),
    async (req, res) => {
      const input = req.validated?.body as ReturnType<typeof GalleryAlbumUpdateSchema.parse>;
      const album = await updateAlbum({
        id: String(req.params.id),
        input,
        canPublish: hasPermission(req.authUser!.roles, 'media:publish'),
        audit: buildAuditContext(req),
      });
      res.status(200).json({ album });
    },
  );

  router.delete('/albums/:id', requirePermission('media:write'), async (req, res) => {
    const result = await deleteAlbum({
      id: String(req.params.id),
      audit: buildAuditContext(req),
    });
    res.status(200).json(result);
  });

  router.post(
    '/albums/:id/photos',
    requirePermission('media:write'),
    validateRequest({ body: GalleryPhotoCreateSchema }),
    async (req, res) => {
      const input = req.validated?.body as ReturnType<typeof GalleryPhotoCreateSchema.parse>;
      const photo = await addPhotoToAlbum({
        albumId: String(req.params.id),
        input,
        audit: buildAuditContext(req),
      });
      res.status(201).json({ photo });
    },
  );

  router.post(
    '/albums/:id/photos/batch',
    requirePermission('media:write'),
    validateRequest({ body: GalleryPhotoBatchCreateSchema }),
    async (req, res) => {
      const input = req.validated?.body as ReturnType<typeof GalleryPhotoBatchCreateSchema.parse>;
      const result = await addPhotosBatchToAlbum({
        albumId: String(req.params.id),
        input,
        audit: buildAuditContext(req),
      });
      res.status(201).json(result);
    },
  );

  router.post(
    '/albums/:id/photos/bulk',
    requirePermission('media:write'),
    validateRequest({ body: GalleryPhotoBulkActionSchema }),
    async (req, res) => {
      const input = req.validated?.body as ReturnType<typeof GalleryPhotoBulkActionSchema.parse>;
      const result = await bulkManageAlbumPhotos({
        albumId: String(req.params.id),
        input,
        audit: buildAuditContext(req),
      });
      res.status(200).json(result);
    },
  );

  router.patch(
    '/photos/:photoId',
    requirePermission('media:write'),
    validateRequest({ body: GalleryPhotoUpdateSchema }),
    async (req, res) => {
      const input = req.validated?.body as ReturnType<typeof GalleryPhotoUpdateSchema.parse>;
      const photo = await updatePhoto({
        photoId: String(req.params.photoId),
        input,
        audit: buildAuditContext(req),
      });
      res.status(200).json({ photo });
    },
  );

  router.delete('/photos/:photoId', requirePermission('media:write'), async (req, res) => {
    const result = await deletePhoto({
      photoId: String(req.params.photoId),
      audit: buildAuditContext(req),
    });
    res.status(200).json(result);
  });

  /* ------------------------------ Highlights CRUD ---------------------------- */

  router.get('/highlights', requirePermission('media:read'), async (_req, res) => {
    const result = await listHighlights({ publicOnly: false, limit: 50 });
    res.status(200).json(result);
  });

  router.post(
    '/highlights',
    requirePermission('media:write'),
    validateRequest({ body: HighlightInputSchema }),
    async (req, res) => {
      const input = req.validated?.body as ReturnType<typeof HighlightInputSchema.parse>;
      const highlight = await createHighlight({
        input,
        canPublish: hasPermission(req.authUser!.roles, 'media:publish'),
        audit: buildAuditContext(req),
      });
      res.status(201).json({ highlight });
    },
  );

  router.patch(
    '/highlights/:id',
    requirePermission('media:write'),
    validateRequest({ body: HighlightUpdateSchema }),
    async (req, res) => {
      const input = req.validated?.body as ReturnType<typeof HighlightUpdateSchema.parse>;
      const highlight = await updateHighlight({
        id: String(req.params.id),
        input,
        canPublish: hasPermission(req.authUser!.roles, 'media:publish'),
        audit: buildAuditContext(req),
      });
      res.status(200).json({ highlight });
    },
  );

  router.delete('/highlights/:id', requirePermission('media:write'), async (req, res) => {
    const result = await deleteHighlight({
      id: String(req.params.id),
      audit: buildAuditContext(req),
    });
    res.status(200).json(result);
  });

  return router;
}
