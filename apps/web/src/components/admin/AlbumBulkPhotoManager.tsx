'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  FolderPlus,
  Image as ImageIcon,
  Loader2,
  MessageSquareText,
  Star,
  Trash2,
  UploadCloud,
  X,
} from 'lucide-react';
import {
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type DragEvent,
  type FormEvent,
} from 'react';
import { buildCloudinaryImageUrl, type CloudinaryAsset } from '@naffs/shared';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { ApiClientError, apiFetch } from '@/lib/api';
import type { PublicAlbumItem, PublicAlbumPhotoItem } from '@/lib/publicApi';

interface SignedUploadResponse {
  cloudName: string;
  apiKey: string;
  timestamp: number;
  folder: string;
  publicId?: string;
  signature: string;
  uploadUrl: string;
}

interface UploadQueueItem {
  id: string;
  fileName: string;
  status: 'queued' | 'optimizing' | 'uploading' | 'done' | 'error';
  detail?: string;
  error?: string;
}

interface PreparedImage {
  blob: Blob;
  fileName: string;
  width: number;
  height: number;
  compressed: boolean;
  savedBytes: number;
}

const MAX_EDGE_PX = 2000;
const TRIGGER_RESIZE_EDGE_PX = 2200;
const TRIGGER_RESIZE_BYTES = 3.5 * 1024 * 1024;
const UPLOAD_CONCURRENCY = 3;

function formatKbMb(bytes: number): string {
  const mb = bytes / (1024 * 1024);
  if (mb >= 1) return `${mb.toFixed(1)} MB`;
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

/**
 * Automatically downscales oversized DSLR/camera exports (> 2200px or > 3.5 MB)
 * to max 2000px WebP/JPEG in the browser to speed up multi-photo uploads and
 * conserve Cloudinary free-tier credits.
 */
async function prepareImageForUpload(file: File): Promise<PreparedImage> {
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new window.Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Could not decode image file'));
      el.src = objectUrl;
    });

    const natW = img.naturalWidth || 1200;
    const natH = img.naturalHeight || 800;
    const longestEdge = Math.max(natW, natH);

    // Fast path: keep already-reasonable images untouched
    if (longestEdge <= TRIGGER_RESIZE_EDGE_PX && file.size <= TRIGGER_RESIZE_BYTES) {
      return {
        blob: file,
        fileName: file.name,
        width: natW,
        height: natH,
        compressed: false,
        savedBytes: 0,
      };
    }

    const scale = longestEdge > MAX_EDGE_PX ? MAX_EDGE_PX / longestEdge : 1;
    const targetW = Math.max(1, Math.round(natW * scale));
    const targetH = Math.max(1, Math.round(natH * scale));

    const canvas = document.createElement('canvas');
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      return {
        blob: file,
        fileName: file.name,
        width: natW,
        height: natH,
        compressed: false,
        savedBytes: 0,
      };
    }

    ctx.drawImage(img, 0, 0, targetW, targetH);

    const tryEncode = (mime: string, quality: number) =>
      new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, mime, quality));

    let encoded = await tryEncode('image/webp', 0.84);
    let ext = 'webp';
    if (!encoded || encoded.type !== 'image/webp') {
      encoded = await tryEncode('image/jpeg', 0.86);
      ext = 'jpg';
    }

    if (!encoded || encoded.size >= file.size) {
      return {
        blob: file,
        fileName: file.name,
        width: natW,
        height: natH,
        compressed: false,
        savedBytes: 0,
      };
    }

    const baseName = file.name.replace(/\.[^.]+$/, '');
    return {
      blob: encoded,
      fileName: `${baseName}.${ext}`,
      width: targetW,
      height: targetH,
      compressed: true,
      savedBytes: Math.max(0, file.size - encoded.size),
    };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

async function uploadPreparedPhoto(
  prepared: PreparedImage,
  altText: string,
): Promise<CloudinaryAsset> {
  try {
    const signed = await apiFetch<SignedUploadResponse>('/admin/media/sign-upload', {
      method: 'POST',
      body: JSON.stringify({ folder: 'gallery' }),
    });

    const formData = new FormData();
    formData.append('file', prepared.blob, prepared.fileName);
    formData.append('api_key', signed.apiKey);
    formData.append('timestamp', String(signed.timestamp));
    formData.append('folder', signed.folder);
    formData.append('signature', signed.signature);
    if (signed.publicId) {
      formData.append('public_id', signed.publicId);
    }

    const res = await fetch(signed.uploadUrl, { method: 'POST', body: formData });
    if (!res.ok) {
      throw new Error('Cloudinary upload failed');
    }

    const uploaded = (await res.json()) as {
      public_id: string;
      width?: number;
      height?: number;
    };

    return {
      publicId: uploaded.public_id,
      width: uploaded.width || prepared.width,
      height: uploaded.height || prepared.height,
      altText,
    };
  } catch (err) {
    if (err instanceof ApiClientError && err.code === 'CLOUDINARY_NOT_CONFIGURED') {
      const localRes = await fetch('/api/v1/admin/media/local-image?folder=gallery', {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': prepared.blob.type || 'application/octet-stream',
        },
        body: prepared.blob,
      });
      if (!localRes.ok) {
        const payload = (await localRes.json().catch(() => null)) as { message?: string } | null;
        throw new Error(payload?.message ?? 'Local image upload failed');
      }
      const localUploaded = (await localRes.json()) as { publicId: string };
      return {
        publicId: localUploaded.publicId,
        width: prepared.width,
        height: prepared.height,
        altText,
      };
    }
    throw err;
  }
}

interface AlbumBulkPhotoManagerProps {
  album: PublicAlbumItem;
  photos: PublicAlbumPhotoItem[];
  canWrite: boolean;
  onFeedback: (msg: { tone: 'success' | 'error'; text: string }) => void;
  onRevalidate: (albumSlug: string) => Promise<void>;
}

export function AlbumBulkPhotoManager({
  album,
  photos,
  canWrite,
  onFeedback,
  onRevalidate,
}: AlbumBulkPhotoManagerProps) {
  const queryClient = useQueryClient();
  const cloudName = process.env.NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME;
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Active section filter & upload target
  const [activeSectionFilter, setActiveSectionFilter] = useState<string>('__all__');
  const [uploadSection, setUploadSection] = useState<string>(album.sections[0] ?? '');
  const [newSectionInput, setNewSectionInput] = useState('');
  const [sharedCredit, setSharedCredit] = useState('');

  // Multi-image upload queue state
  const [isDragging, setIsDragging] = useState(false);
  const [isUploadingBatch, setIsUploadingBatch] = useState(false);
  const [queue, setQueue] = useState<UploadQueueItem[]>([]);

  // Multi-select bulk management state
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set());
  const [bulkMoveSection, setBulkMoveSection] = useState('');

  // Inline optional caption editing (only when featuring on homepage or explicitly clicked)
  const [editingCaptionPhotoId, setEditingCaptionPhotoId] = useState<string | null>(null);
  const [captionDraft, setCaptionDraft] = useState('');

  // Combine declared album sections with any sections present on photos
  const allSections = useMemo(() => {
    const list: string[] = [];
    const seen = new Set<string>();
    for (const s of album.sections ?? []) {
      const clean = s.trim();
      if (!clean) continue;
      const key = clean.toLowerCase();
      if (!seen.has(key)) {
        seen.add(key);
        list.push(clean);
      }
    }
    for (const p of photos) {
      const clean = p.section?.trim();
      if (!clean) continue;
      const key = clean.toLowerCase();
      if (!seen.has(key)) {
        seen.add(key);
        list.push(clean);
      }
    }
    return list;
  }, [album.sections, photos]);

  const countsBySection = useMemo(() => {
    const map = new Map<string, number>();
    let unsectioned = 0;
    for (const p of photos) {
      const sec = p.section?.trim();
      if (!sec) unsectioned += 1;
      else map.set(sec.toLowerCase(), (map.get(sec.toLowerCase()) ?? 0) + 1);
    }
    return { map, unsectioned };
  }, [photos]);

  const visiblePhotos = useMemo(() => {
    if (activeSectionFilter === '__all__') return photos;
    if (activeSectionFilter === '__unsectioned__') {
      return photos.filter((p) => !p.section?.trim());
    }
    return photos.filter(
      (p) => (p.section?.trim().toLowerCase() ?? '') === activeSectionFilter.toLowerCase(),
    );
  }, [activeSectionFilter, photos]);

  async function refreshAlbumQueries() {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['admin', 'media', 'album-photos', album.id] }),
      queryClient.invalidateQueries({ queryKey: ['admin', 'media', 'albums'] }),
    ]);
    await onRevalidate(album.slug);
  }

  /* --------------------------- Section Management --------------------------- */

  const updateSectionsMutation = useMutation({
    mutationFn: (nextSections: string[]) =>
      apiFetch(`/admin/media/albums/${album.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ sections: nextSections }),
      }),
    onSuccess: async () => {
      await refreshAlbumQueries();
    },
    onError: (err) => {
      onFeedback({
        tone: 'error',
        text: err instanceof Error ? err.message : 'Failed to update album sections',
      });
    },
  });

  function handleAddSection(e: FormEvent) {
    e.preventDefault();
    const cleaned = newSectionInput.trim();
    if (!cleaned) return;
    const exists = allSections.some((s) => s.toLowerCase() === cleaned.toLowerCase());
    if (!exists) {
      const next = [...allSections, cleaned];
      updateSectionsMutation.mutate(next);
    }
    setUploadSection(cleaned);
    setActiveSectionFilter(cleaned);
    setNewSectionInput('');
  }

  function handleMoveSectionOrder(sectionName: string, direction: -1 | 1) {
    const idx = allSections.findIndex((s) => s === sectionName);
    const targetIdx = idx + direction;
    if (idx < 0 || targetIdx < 0 || targetIdx >= allSections.length) return;
    const reordered = [...allSections];
    const [moved] = reordered.splice(idx, 1);
    if (!moved) return;
    reordered.splice(targetIdx, 0, moved);
    updateSectionsMutation.mutate(reordered);
  }

  /* ---------------------------- Bulk Image Upload --------------------------- */

  async function processFilesBatch(fileList: FileList | File[]) {
    if (!canWrite || isUploadingBatch) return;
    const rawFiles = Array.from(fileList).filter((f) => f.type.startsWith('image/'));
    if (rawFiles.length === 0) {
      onFeedback({ tone: 'error', text: 'Select or drop valid image files (JPG, PNG, WebP, AVIF).' });
      return;
    }

    const cappedFiles = rawFiles.slice(0, 50);
    if (rawFiles.length > 50) {
      onFeedback({
        tone: 'error',
        text: 'Uploading the first 50 photos in this batch. Drop the remaining photos right after.',
      });
    }

    const targetSection = uploadSection.trim();
    const batchCredit = sharedCredit.trim();
    const startIndex = photos.length;

    const initialQueue: UploadQueueItem[] = cappedFiles.map((file, idx) => ({
      id: `${Date.now()}-${idx}`,
      fileName: file.name,
      status: 'queued',
    }));
    setQueue(initialQueue);
    setIsUploadingBatch(true);

    const succeeded: Array<{ asset: CloudinaryAsset; orderOffset: number }> = [];
    let cursor = 0;

    const updateQueueItem = (idx: number, patch: Partial<UploadQueueItem>) => {
      setQueue((prev) => prev.map((item, i) => (i === idx ? { ...item, ...patch } : item)));
    };

    const worker = async () => {
      while (cursor < cappedFiles.length) {
        const currentIdx = cursor;
        cursor += 1;
        const file = cappedFiles[currentIdx];
        if (!file) continue;

        try {
          updateQueueItem(currentIdx, { status: 'optimizing' });
          const prepared = await prepareImageForUpload(file);

          if (prepared.blob.size > 5.8 * 1024 * 1024) {
            throw new Error('Image remains over 5.8 MB even after compression');
          }

          updateQueueItem(currentIdx, {
            status: 'uploading',
            detail: prepared.compressed
              ? `Optimized → ${formatKbMb(prepared.blob.size)}`
              : formatKbMb(prepared.blob.size),
          });

          const photoNumber = startIndex + currentIdx + 1;
          const autoAlt = targetSection
            ? `${album.title} — ${targetSection} · Photo ${photoNumber}`
            : `${album.title} · Photo ${photoNumber}`;

          const asset = await uploadPreparedPhoto(prepared, autoAlt);
          succeeded.push({ asset, orderOffset: currentIdx });
          updateQueueItem(currentIdx, { status: 'done' });
        } catch (err) {
          updateQueueItem(currentIdx, {
            status: 'error',
            error: err instanceof Error ? err.message : 'Upload failed',
          });
        }
      }
    };

    try {
      const workers = Array.from(
        { length: Math.min(UPLOAD_CONCURRENCY, cappedFiles.length) },
        () => worker(),
      );
      await Promise.all(workers);

      if (succeeded.length === 0) {
        onFeedback({ tone: 'error', text: 'No photos could be uploaded. Check the errors below.' });
        return;
      }

      succeeded.sort((a, b) => a.orderOffset - b.orderOffset);

      await apiFetch(`/admin/media/albums/${album.id}/photos/batch`, {
        method: 'POST',
        body: JSON.stringify({
          section: targetSection || undefined,
          credit: batchCredit || undefined,
          photos: succeeded.map((s) => ({
            asset: s.asset,
          })),
        }),
      });

      const failedCount = cappedFiles.length - succeeded.length;
      onFeedback({
        tone: failedCount > 0 ? 'error' : 'success',
        text:
          failedCount > 0
            ? `Added ${succeeded.length} photos${targetSection ? ` to “${targetSection}”` : ''}; ${failedCount} failed.`
            : `Added ${succeeded.length} ${succeeded.length === 1 ? 'photo' : 'photos'}${targetSection ? ` to “${targetSection}”` : ''}.`,
      });
      await refreshAlbumQueries();
      if (failedCount === 0) {
        setQueue([]);
      }
    } catch (err) {
      onFeedback({
        tone: 'error',
        text: err instanceof Error ? err.message : 'Failed to save uploaded batch to album',
      });
    } finally {
      setIsUploadingBatch(false);
    }
  }

  function handleDrop(e: DragEvent<HTMLDivElement>) {
    e.preventDefault();
    setIsDragging(false);
    if (e.dataTransfer.files?.length) {
      void processFilesBatch(e.dataTransfer.files);
    }
  }

  function handleFileInputChange(e: ChangeEvent<HTMLInputElement>) {
    const files = e.target.files;
    if (files?.length) {
      void processFilesBatch(files);
    }
    e.target.value = '';
  }

  /* ------------------------ Per-Photo & Bulk Actions ------------------------ */

  const updatePhotoMutation = useMutation({
    mutationFn: (params: {
      photoId: string;
      patch: { caption?: string; section?: string; featuredInHomeGallery?: boolean };
    }) =>
      apiFetch(`/admin/media/photos/${params.photoId}`, {
        method: 'PATCH',
        body: JSON.stringify(params.patch),
      }),
    onSuccess: async () => {
      setEditingCaptionPhotoId(null);
      await refreshAlbumQueries();
    },
    onError: (err) => {
      onFeedback({
        tone: 'error',
        text: err instanceof Error ? err.message : 'Failed to update photo',
      });
    },
  });

  const setAlbumCoverMutation = useMutation({
    mutationFn: (asset: CloudinaryAsset) =>
      apiFetch(`/admin/media/albums/${album.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ coverImage: asset }),
      }),
    onSuccess: async () => {
      onFeedback({ tone: 'success', text: 'Updated album cover image.' });
      await refreshAlbumQueries();
    },
  });

  const deletePhotoMutation = useMutation({
    mutationFn: (photoId: string) =>
      apiFetch(`/admin/media/photos/${photoId}`, { method: 'DELETE' }),
    onSuccess: async (_d, photoId) => {
      setSelectedIds((prev) => {
        const next = new Set(prev);
        next.delete(photoId);
        return next;
      });
      await refreshAlbumQueries();
    },
  });

  const bulkActionMutation = useMutation({
    mutationFn: (params: { action: 'move_section' | 'delete'; section?: string }) =>
      apiFetch<{ affected: number }>(`/admin/media/albums/${album.id}/photos/bulk`, {
        method: 'POST',
        body: JSON.stringify({
          photoIds: Array.from(selectedIds),
          action: params.action,
          section: params.section,
        }),
      }),
    onSuccess: async (res, vars) => {
      setSelectedIds(new Set());
      onFeedback({
        tone: 'success',
        text:
          vars.action === 'delete'
            ? `Removed ${res.affected} selected photos.`
            : `Moved ${res.affected} photos to ${vars.section?.trim() || 'Unsectioned'}.`,
      });
      await refreshAlbumQueries();
    },
    onError: (err) => {
      onFeedback({
        tone: 'error',
        text: err instanceof Error ? err.message : 'Bulk action failed',
      });
    },
  });

  function toggleSelect(photoId: string) {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(photoId)) next.delete(photoId);
      else next.add(photoId);
      return next;
    });
  }

  function toggleSelectAllVisible() {
    const allVisibleSelected =
      visiblePhotos.length > 0 && visiblePhotos.every((p) => selectedIds.has(p.id));
    if (allVisibleSelected) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(visiblePhotos.map((p) => p.id)));
    }
  }

  const doneCount = queue.filter((q) => q.status === 'done').length;

  return (
    <Card className="space-y-6 p-5 sm:p-6">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-[var(--brand-amber)]">
            Album Photos &amp; Sections
          </p>
          <h3 className="text-lg font-bold text-[var(--brand-navy)]">
            {album.title} ({photos.length} {photos.length === 1 ? 'photo' : 'photos'})
          </h3>
          <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
            Pick a section (like <strong>Day 1 Morning</strong>) and drop multiple photos at once.
            Captions are optional — only needed if you feature a photo on the homepage.
          </p>
        </div>
      </div>

      {/* Section Manager Bar */}
      <div className="space-y-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-ivory)] p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs font-bold uppercase tracking-wider text-[var(--brand-navy)]">
            Album Sections (Chronological Order)
          </span>
          {canWrite ? (
            <form onSubmit={handleAddSection} className="flex items-center gap-2">
              <Input
                value={newSectionInput}
                onChange={(e) => setNewSectionInput(e.target.value)}
                placeholder="e.g. Day 1 Morning"
                aria-label="New album section name"
                className="h-9 w-44 bg-white text-xs sm:w-52"
              />
              <Button
                type="submit"
                variant="secondary"
                disabled={!newSectionInput.trim() || updateSectionsMutation.isPending}
                className="min-h-9 px-3 text-xs"
              >
                <FolderPlus className="h-3.5 w-3.5" aria-hidden="true" />
                Add Section
              </Button>
            </form>
          ) : null}
        </div>

        {/* Clickable Section Pills */}
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setActiveSectionFilter('__all__')}
            className={`inline-flex min-h-8 items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold transition-colors ${
              activeSectionFilter === '__all__'
                ? 'bg-[var(--brand-navy)] text-white'
                : 'border border-slate-300 bg-white text-[var(--brand-navy)] hover:bg-[var(--surface-muted)]'
            }`}
          >
            All Photos ({photos.length})
          </button>

          {allSections.map((sec, idx) => {
            const count = countsBySection.map.get(sec.toLowerCase()) ?? 0;
            const isSelected = activeSectionFilter.toLowerCase() === sec.toLowerCase();
            return (
              <div
                key={sec}
                className={`inline-flex items-center rounded-full border transition-colors ${
                  isSelected
                    ? 'border-[var(--brand-navy)] bg-[var(--brand-navy)] text-white'
                    : 'border-slate-300 bg-white text-[var(--brand-navy)]'
                }`}
              >
                <button
                  type="button"
                  onClick={() => {
                    setActiveSectionFilter(sec);
                    setUploadSection(sec);
                  }}
                  className="px-3 py-1 text-xs font-semibold"
                >
                  {sec} ({count})
                </button>
                {canWrite && isSelected && allSections.length > 1 ? (
                  <span className="flex items-center gap-0.5 pr-1.5">
                    <button
                      type="button"
                      disabled={idx === 0}
                      onClick={() => handleMoveSectionOrder(sec, -1)}
                      aria-label={`Move ${sec} earlier`}
                      title="Move earlier"
                      className="rounded-full p-0.5 hover:bg-white/20 disabled:opacity-30"
                    >
                      <ArrowLeft className="h-3 w-3" />
                    </button>
                    <button
                      type="button"
                      disabled={idx === allSections.length - 1}
                      onClick={() => handleMoveSectionOrder(sec, 1)}
                      aria-label={`Move ${sec} later`}
                      title="Move later"
                      className="rounded-full p-0.5 hover:bg-white/20 disabled:opacity-30"
                    >
                      <ArrowRight className="h-3 w-3" />
                    </button>
                  </span>
                ) : null}
              </div>
            );
          })}

          {countsBySection.unsectioned > 0 ? (
            <button
              type="button"
              onClick={() => {
                setActiveSectionFilter('__unsectioned__');
                setUploadSection('');
              }}
              className={`inline-flex min-h-8 items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold transition-colors ${
                activeSectionFilter === '__unsectioned__'
                  ? 'bg-[var(--brand-navy)] text-white'
                  : 'border border-slate-300 bg-white text-[var(--text-secondary)] hover:bg-[var(--surface-muted)]'
              }`}
            >
              General / Unsectioned ({countsBySection.unsectioned})
            </button>
          ) : null}
        </div>
      </div>

      {/* Multi-Image Drag & Drop Bulk Uploader */}
      {canWrite ? (
        <div className="space-y-3 rounded-xl border border-[var(--border-subtle)] bg-white p-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label
                htmlFor="bulk-upload-section"
                className="block text-xs font-bold text-[var(--brand-navy)]"
              >
                Upload Destination Section (optional)
              </label>
              <div className="mt-1 flex gap-2">
                <input
                  id="bulk-upload-section"
                  list="album-sections-datalist"
                  value={uploadSection}
                  onChange={(e) => setUploadSection(e.target.value)}
                  placeholder="Type or pick e.g. Day 1 Morning (or leave blank)"
                  className="h-10 w-full rounded-lg border border-slate-300 bg-[var(--surface-ivory)] px-3 text-xs font-medium text-[var(--brand-navy)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand-navy)]"
                />
                <datalist id="album-sections-datalist">
                  {allSections.map((sec) => (
                    <option key={sec} value={sec} />
                  ))}
                </datalist>
              </div>
            </div>

            <div>
              <label
                htmlFor="bulk-upload-credit"
                className="block text-xs font-bold text-[var(--brand-navy)]"
              >
                Shared Photographer Credit (optional)
              </label>
              <Input
                id="bulk-upload-credit"
                value={sharedCredit}
                onChange={(e) => setSharedCredit(e.target.value)}
                placeholder="e.g. NaFFS Media Unit"
                className="mt-1 h-10 text-xs"
              />
            </div>
          </div>

          <div
            onDragOver={(e) => {
              e.preventDefault();
              setIsDragging(true);
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={handleDrop}
            onClick={() => !isUploadingBatch && fileInputRef.current?.click()}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => {
              if ((e.key === 'Enter' || e.key === ' ') && !isUploadingBatch) {
                e.preventDefault();
                fileInputRef.current?.click();
              }
            }}
            className={`flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed px-6 py-8 text-center transition-colors ${
              isDragging
                ? 'border-[var(--brand-amber)] bg-amber-50/60'
                : 'border-slate-300 bg-[var(--surface-ivory)]/60 hover:border-[var(--brand-navy)] hover:bg-[var(--surface-ivory)]'
            } ${isUploadingBatch ? 'pointer-events-none opacity-75' : ''}`}
          >
            <UploadCloud
              className="h-9 w-9 text-[var(--brand-navy)]"
              aria-hidden="true"
            />
            <p className="mt-2.5 text-sm font-bold text-[var(--brand-navy)]">
              {isUploadingBatch
                ? `Uploading batch (${doneCount} / ${queue.length})…`
                : 'Drag & drop multiple photos here, or click to select'}
            </p>
            <p className="mt-1 text-xs text-[var(--text-secondary)]">
              Up to 50 images per batch · Oversized DSLR photos (&gt;2200px / 3.5 MB) are
              auto-compressed to WebP before upload
              {uploadSection.trim() ? (
                <>
                  {' '}
                  · Target: <strong className="text-[var(--brand-navy)]">{uploadSection.trim()}</strong>
                </>
              ) : null}
            </p>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              multiple
              disabled={isUploadingBatch}
              onChange={handleFileInputChange}
              className="visually-hidden"
            />
          </div>

          {/* Live Batch Queue Progress */}
          {queue.length > 0 ? (
            <div className="space-y-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-ivory)] p-3">
              <div className="flex items-center justify-between text-xs font-semibold text-[var(--brand-navy)]">
                <span>
                  Batch progress: {doneCount} / {queue.length} complete
                </span>
                {!isUploadingBatch ? (
                  <button
                    type="button"
                    onClick={() => setQueue([])}
                    className="text-xs font-bold text-[var(--text-secondary)] underline"
                  >
                    Clear list
                  </button>
                ) : null}
              </div>
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-200">
                <div
                  className="h-full bg-[var(--brand-navy)] transition-all duration-200"
                  style={{ width: `${Math.round((doneCount / queue.length) * 100)}%` }}
                />
              </div>
              <ul className="max-h-36 space-y-1 overflow-y-auto text-[11px]">
                {queue.map((item) => (
                  <li key={item.id} className="flex items-center justify-between gap-2">
                    <span className="truncate font-medium text-[var(--text-primary)]">
                      {item.fileName}
                    </span>
                    <span className="shrink-0">
                      {item.status === 'done' ? (
                        <span className="inline-flex items-center gap-1 font-semibold text-emerald-700">
                          <CheckCircle2 className="h-3.5 w-3.5" /> Done
                        </span>
                      ) : item.status === 'error' ? (
                        <span className="font-semibold text-red-700">{item.error || 'Failed'}</span>
                      ) : item.status === 'uploading' || item.status === 'optimizing' ? (
                        <span className="inline-flex items-center gap-1 text-[var(--brand-navy)]">
                          <Loader2 className="h-3 w-3 animate-spin" />
                          {item.detail || (item.status === 'optimizing' ? 'Optimizing…' : 'Uploading…')}
                        </span>
                      ) : (
                        <span className="text-[var(--text-secondary)]">Queued</span>
                      )}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </div>
      ) : null}

      {/* Bulk Multi-Select Toolbar */}
      {canWrite && visiblePhotos.length > 0 ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-ivory)] px-3.5 py-2.5 text-xs">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={toggleSelectAllVisible}
              className="font-bold text-[var(--brand-navy)] underline"
            >
              {visiblePhotos.every((p) => selectedIds.has(p.id))
                ? 'Clear selection'
                : `Select all (${visiblePhotos.length})`}
            </button>
            {selectedIds.size > 0 ? (
              <span className="font-semibold text-[var(--text-secondary)]">
                {selectedIds.size} selected
              </span>
            ) : null}
          </div>

          {selectedIds.size > 0 ? (
            <div className="flex flex-wrap items-center gap-2">
              <input
                list="album-sections-datalist"
                value={bulkMoveSection}
                onChange={(e) => setBulkMoveSection(e.target.value)}
                placeholder="Target section (blank = General)"
                className="h-8 w-44 rounded-lg border border-slate-300 bg-white px-2.5 text-xs"
              />
              <Button
                type="button"
                variant="secondary"
                disabled={bulkActionMutation.isPending}
                onClick={() =>
                  bulkActionMutation.mutate({
                    action: 'move_section',
                    section: bulkMoveSection.trim() || undefined,
                  })
                }
                className="min-h-8 px-2.5 text-xs"
              >
                Move Selected
              </Button>
              <button
                type="button"
                disabled={bulkActionMutation.isPending}
                onClick={() => {
                  if (window.confirm(`Delete ${selectedIds.size} selected photos?`)) {
                    bulkActionMutation.mutate({ action: 'delete' });
                  }
                }}
                className="inline-flex min-h-8 items-center gap-1 rounded-lg border border-red-200 bg-white px-2.5 font-bold text-red-700 hover:bg-red-50"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Delete ({selectedIds.size})
              </button>
            </div>
          ) : null}
        </div>
      ) : null}

      {/* Visual Photo Grid */}
      {visiblePhotos.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-300 p-8 text-center text-sm text-[var(--text-secondary)]">
          <ImageIcon className="mx-auto h-7 w-7 text-slate-400" aria-hidden="true" />
          <p className="mt-2">
            No photos in this view yet. Drop images above to populate this section.
          </p>
        </div>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4">
          {visiblePhotos.map((photo) => {
            const src = buildCloudinaryImageUrl(cloudName, photo.asset.publicId, { width: 520 });
            const isSelected = selectedIds.has(photo.id);
            const isCover = album.coverImage?.publicId === photo.asset.publicId;
            const isEditingCaption = editingCaptionPhotoId === photo.id;

            return (
              <div
                key={photo.id}
                className={`group overflow-hidden rounded-xl border bg-white transition-all ${
                  isSelected
                    ? 'border-[var(--brand-navy)] ring-2 ring-[var(--brand-navy)]/30'
                    : 'border-[var(--border-subtle)]'
                }`}
              >
                <div className="relative aspect-[4/3] w-full overflow-hidden bg-[var(--brand-navy-deep)]">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={src}
                    alt={photo.asset.altText}
                    loading="lazy"
                    className="h-full w-full object-cover"
                  />

                  {/* Selection Checkbox */}
                  {canWrite ? (
                    <button
                      type="button"
                      onClick={() => toggleSelect(photo.id)}
                      aria-label={isSelected ? 'Deselect photo' : 'Select photo'}
                      className={`absolute left-2 top-2 inline-flex h-6 w-6 items-center justify-center rounded-md border text-white shadow-sm transition-colors ${
                        isSelected
                          ? 'border-[var(--brand-amber-bright)] bg-[var(--brand-navy)]'
                          : 'border-white/70 bg-black/45 hover:bg-black/70'
                      }`}
                    >
                      {isSelected ? <Check className="h-3.5 w-3.5" /> : null}
                    </button>
                  ) : null}

                  {/* Top-Right Status Pills */}
                  <div className="absolute right-2 top-2 flex flex-col items-end gap-1">
                    {isCover ? <Badge tone="navy">Cover</Badge> : null}
                    {photo.section ? (
                      <span className="rounded-full bg-black/65 px-2 py-0.5 text-[10px] font-semibold text-white backdrop-blur-xs">
                        {photo.section}
                      </span>
                    ) : null}
                  </div>
                </div>

                {/* Compact Controls Row */}
                <div className="space-y-2 p-2.5 text-[11px]">
                  {photo.caption && !isEditingCaption ? (
                    <p className="line-clamp-1 font-medium text-[var(--brand-navy)]">
                      {photo.caption}
                    </p>
                  ) : null}

                  {isEditingCaption ? (
                    <div className="flex items-center gap-1.5">
                      <input
                        value={captionDraft}
                        onChange={(e) => setCaptionDraft(e.target.value)}
                        placeholder="Short homepage caption (optional)…"
                        className="h-7 flex-1 rounded border border-slate-300 px-2 text-[11px]"
                        autoFocus
                      />
                      <button
                        type="button"
                        onClick={() =>
                          updatePhotoMutation.mutate({
                            photoId: photo.id,
                            patch: { caption: captionDraft.trim() },
                          })
                        }
                        className="rounded bg-[var(--brand-navy)] px-2 py-1 font-bold text-white"
                      >
                        Save
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingCaptionPhotoId(null)}
                        aria-label="Cancel caption edit"
                        className="rounded p-1 text-slate-500 hover:bg-slate-100"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ) : null}

                  {canWrite ? (
                    <div className="flex flex-wrap items-center justify-between gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          const nextFeatured = !photo.featuredInHomeGallery;
                          updatePhotoMutation.mutate({
                            photoId: photo.id,
                            patch: { featuredInHomeGallery: nextFeatured },
                          });
                          if (nextFeatured && !photo.caption) {
                            setEditingCaptionPhotoId(photo.id);
                            setCaptionDraft('');
                          }
                        }}
                        title="Feature on Homepage Gallery Mosaic"
                        className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-semibold ${
                          photo.featuredInHomeGallery
                            ? 'bg-[var(--brand-navy)] text-white'
                            : 'border border-slate-300 bg-white text-[var(--text-secondary)] hover:bg-[var(--surface-muted)]'
                        }`}
                      >
                        <Star className="h-3 w-3" />
                        {photo.featuredInHomeGallery ? 'Home' : 'Pin'}
                      </button>

                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingCaptionPhotoId(photo.id);
                            setCaptionDraft(photo.caption ?? '');
                          }}
                          title="Add or edit optional caption"
                          aria-label="Edit optional caption"
                          className="inline-flex h-6 w-6 items-center justify-center rounded border border-slate-200 text-slate-600 hover:bg-slate-100"
                        >
                          <MessageSquareText className="h-3 w-3" />
                        </button>
                        {!isCover ? (
                          <button
                            type="button"
                            onClick={() => setAlbumCoverMutation.mutate(photo.asset)}
                            title="Use as Album Cover"
                            className="rounded border border-slate-200 px-1.5 py-0.5 font-semibold text-[var(--brand-navy)] hover:bg-slate-100"
                          >
                            Cover
                          </button>
                        ) : null}
                        <button
                          type="button"
                          onClick={() => deletePhotoMutation.mutate(photo.id)}
                          aria-label="Delete photo"
                          title="Delete photo"
                          className="inline-flex h-6 w-6 items-center justify-center rounded border border-red-200 text-red-700 hover:bg-red-50"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      </div>
                    </div>
                  ) : null}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </Card>
  );
}
