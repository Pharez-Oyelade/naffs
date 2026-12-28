'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  CheckCircle2,
  Cloud,
  Download,
  ExternalLink,
  FolderOpen,
  HardDrive,
  Headphones,
  Image as ImageIcon,
  Pencil,
  Plus,
  Search,
  Sparkles,
  Star,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import Link from 'next/link';
import { useMemo, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  buildCloudinaryImageUrl,
  hasPermission,
  type AudioAsset,
  type CloudinaryAsset,
  type MediaStatus,
  type RoleAssignment,
} from '@naffs/shared';
import {
  AdminAlertBanner,
  AdminPageHeader,
  AdminSegmentedTabs,
} from '@/components/admin/AdminUi';
import { AlbumBulkPhotoManager } from '@/components/admin/AlbumBulkPhotoManager';
import { CloudinaryImageField } from '@/components/admin/CloudinaryImageField';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { ModalDialog } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { ApiClientError, apiFetch } from '@/lib/api';
import type {
  PublicAlbumItem,
  PublicAlbumPhotoItem,
  PublicHighlightItem,
  PublicSermonItem,
} from '@/lib/publicApi';

interface StorageStatusResponse {
  audioDriver: 'local' | 's3';
  audioMaxBytes: number;
  s3PublicBaseConfigured: boolean;
  cloudinaryConfigured: boolean;
  localImageFallbackEnabled: boolean;
}

interface AudioUploadSlotResponse {
  mode: 'local_put' | 's3_presigned_put';
  driver: 'local' | 's3';
  storageKey: string;
  uploadUrl: string;
  method: 'PUT';
  expiresInSec: number;
  headers: Record<string, string>;
  maxBytes: number;
}

type AdminTab = 'sermons' | 'albums' | 'highlights';

const CLOUD_NAME = process.env.NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME;

function resolveThumbUrl(asset: CloudinaryAsset | null | undefined, width = 420): string | null {
  if (!asset?.publicId) return null;
  if (asset.publicId.startsWith('/') || /^https?:\/\//i.test(asset.publicId)) {
    return asset.publicId;
  }
  return buildCloudinaryImageUrl(CLOUD_NAME, asset.publicId, { width });
}

function slugify(input: string): string {
  return input
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);
}

function formatBytes(bytes: number | null | undefined): string {
  if (!bytes || bytes <= 0) return '—';
  const mb = bytes / (1024 * 1024);
  if (mb >= 1) return `${mb.toFixed(1)} MB`;
  return `${Math.round(bytes / 1024)} KB`;
}

function formatDuration(sec: number | null | undefined): string {
  if (!sec || sec <= 0) return '—';
  const hrs = Math.floor(sec / 3600);
  const mins = Math.floor((sec % 3600) / 60);
  const rem = Math.floor(sec % 60);
  if (hrs > 0) {
    return `${hrs}:${String(mins).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
  }
  return `${mins}:${String(rem).padStart(2, '0')}`;
}

async function revalidateMediaCache(paths: string[] = ['/', '/media']) {
  await fetch('/api/revalidate', {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ tags: ['public-media'], paths }),
  }).catch(() => {});
}

function uploadWithProgress(
  url: string,
  file: File,
  headers: Record<string, string>,
  withCredentials: boolean,
  onProgress: (pct: number) => void,
): Promise<void> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('PUT', url, true);
    xhr.withCredentials = withCredentials;
    for (const [k, v] of Object.entries(headers)) {
      xhr.setRequestHeader(k, v);
    }

    xhr.upload.onprogress = (ev) => {
      if (ev.lengthComputable && ev.total > 0) {
        onProgress(Math.min(100, Math.round((ev.loaded / ev.total) * 100)));
      }
    };
    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        onProgress(100);
        resolve();
      } else {
        let message = `Audio upload failed (HTTP ${xhr.status})`;
        try {
          const parsed = JSON.parse(xhr.responseText) as { message?: string };
          if (parsed.message) message = parsed.message;
        } catch {
          // Non-JSON S3 XML error or plain text
        }
        reject(new Error(message));
      }
    };
    xhr.onerror = () => {
      reject(new Error('Network error during audio upload. Check CORS/connectivity and retry.'));
    };
    xhr.send(file);
  });
}

function readLocalAudioDuration(file: File): Promise<number | undefined> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const audio = new Audio();
    audio.preload = 'metadata';
    const cleanup = () => {
      URL.revokeObjectURL(url);
    };
    audio.onloadedmetadata = () => {
      const dur =
        Number.isFinite(audio.duration) && audio.duration > 0
          ? Math.round(audio.duration)
          : undefined;
      cleanup();
      resolve(dur);
    };
    audio.onerror = () => {
      cleanup();
      resolve(undefined);
    };
    audio.src = url;
  });
}

const EMPTY_SERMON_FORM = {
  id: '' as string,
  title: '',
  slug: '',
  speaker: '',
  preachedAt: new Date().toISOString().slice(0, 10),
  eventLabel: '',
  seriesTitle: '',
  summary: '',
  tagsCsv: '',
  allowDownload: true,
  featured: false,
  status: 'published' as MediaStatus,
  videoEmbedUrl: '',
  transcript: '',
  coverImage: undefined as CloudinaryAsset | undefined,
  audioAsset: undefined as AudioAsset | undefined,
  durationSec: '' as string,
};

const EMPTY_ALBUM_FORM = {
  id: '' as string,
  title: '',
  slug: '',
  eventLabel: '',
  date: new Date().toISOString().slice(0, 10),
  description: '',
  sectionsCsv: '',
  featured: false,
  status: 'published' as MediaStatus,
  coverImage: undefined as CloudinaryAsset | undefined,
};

const EMPTY_HIGHLIGHT_FORM = {
  id: '' as string,
  title: '',
  kind: 'photo_spotlight' as 'video_clip' | 'photo_spotlight' | 'quote_recap',
  eventLabel: '',
  quoteText: '',
  videoEmbedUrl: '',
  ctaLabel: '',
  ctaHref: '',
  featured: false,
  status: 'published' as MediaStatus,
  coverImage: undefined as CloudinaryAsset | undefined,
};

const TEXTAREA_CLASS =
  'mt-1.5 w-full rounded-xl border border-[#d4c7b8] bg-white px-3.5 py-2.5 text-sm text-[var(--text-primary)] transition-colors focus-visible:border-[var(--brand-navy)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand-navy)]/20';

const SELECT_CLASS =
  'mt-1 w-full min-h-10 rounded-xl border border-[#d4c7b8] bg-white px-3 py-1.5 text-xs font-semibold text-[var(--brand-navy)] focus-visible:border-[var(--brand-navy)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand-navy)]/20';

export function AdminMediaManager() {
  const queryClient = useQueryClient();
  const [activeTab, setActiveTab] = useState<AdminTab>('sermons');
  const [feedback, setFeedback] = useState<{ tone: 'success' | 'error'; text: string } | null>(
    null,
  );

  // Sermon catalog filters + modal state
  const [sermonSearch, setSermonSearch] = useState('');
  const [sermonStatusFilter, setSermonStatusFilter] = useState<'all' | MediaStatus>('all');
  const [sermonModalOpen, setSermonModalOpen] = useState(false);
  const [sermonForm, setSermonForm] = useState(EMPTY_SERMON_FORM);
  const [audioUploading, setAudioUploading] = useState(false);
  const [audioProgress, setAudioProgress] = useState(0);
  const [audioError, setAudioError] = useState<string | null>(null);

  // Album modal & photo manager state
  const [albumModalOpen, setAlbumModalOpen] = useState(false);
  const [albumForm, setAlbumForm] = useState(EMPTY_ALBUM_FORM);
  const [selectedAlbumId, setSelectedAlbumId] = useState<string | null>(null);

  // Highlight modal state
  const [highlightModalOpen, setHighlightModalOpen] = useState(false);
  const [highlightForm, setHighlightForm] = useState(EMPTY_HIGHLIGHT_FORM);

  const { data: meData } = useQuery({
    queryKey: ['auth', 'me'],
    queryFn: () => apiFetch<{ user: { roles: RoleAssignment[] } }>('/auth/me'),
  });

  const roles = meData?.user?.roles ?? [];
  const canWrite = hasPermission(roles, 'media:write');
  const canPublish = hasPermission(roles, 'media:publish');

  const { data: storageStatus } = useQuery({
    queryKey: ['admin', 'media', 'storage-status'],
    queryFn: () => apiFetch<StorageStatusResponse>('/admin/media/storage-status'),
  });

  const { data: sermonsData, isLoading: loadingSermons } = useQuery({
    queryKey: ['admin', 'media', 'sermons'],
    queryFn: () => apiFetch<{ items: PublicSermonItem[] }>('/admin/media/sermons?limit=50'),
  });

  const { data: albumsData, isLoading: loadingAlbums } = useQuery({
    queryKey: ['admin', 'media', 'albums'],
    queryFn: () => apiFetch<{ items: PublicAlbumItem[] }>('/admin/media/albums?limit=50'),
  });

  const { data: selectedAlbumPhotosData } = useQuery({
    queryKey: ['admin', 'media', 'album-photos', selectedAlbumId],
    queryFn: () =>
      apiFetch<{ album: PublicAlbumItem; photos: PublicAlbumPhotoItem[] }>(
        `/admin/media/albums/${selectedAlbumId}/photos`,
      ),
    enabled: Boolean(selectedAlbumId),
  });

  const { data: highlightsData, isLoading: loadingHighlights } = useQuery({
    queryKey: ['admin', 'media', 'highlights'],
    queryFn: () => apiFetch<{ items: PublicHighlightItem[] }>('/admin/media/highlights'),
  });

  const sermons = useMemo(() => sermonsData?.items ?? [], [sermonsData?.items]);
  const albums = useMemo(() => albumsData?.items ?? [], [albumsData?.items]);
  const highlights = useMemo(() => highlightsData?.items ?? [], [highlightsData?.items]);

  const filteredSermons = useMemo(() => {
    const q = sermonSearch.trim().toLowerCase();
    return sermons.filter((s) => {
      if (sermonStatusFilter !== 'all' && s.status !== sermonStatusFilter) return false;
      if (!q) return true;
      return (
        s.title.toLowerCase().includes(q) ||
        s.speaker.toLowerCase().includes(q) ||
        (s.eventLabel ?? '').toLowerCase().includes(q) ||
        (s.seriesTitle ?? '').toLowerCase().includes(q)
      );
    });
  }, [sermons, sermonSearch, sermonStatusFilter]);

  /* --------------------------- MP3 Audio Uploader --------------------------- */

  async function handleAudioFileSelect(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    const maxBytes = storageStatus?.audioMaxBytes ?? 80 * 1024 * 1024;
    const isMp3Name = file.name.toLowerCase().endsWith('.mp3');
    const isMp3Mime = file.type === 'audio/mpeg' || file.type === 'audio/mp3' || file.type === '';

    if (!isMp3Name && !isMp3Mime) {
      setAudioError('Please upload a standardized MP3 (.mp3) audio file.');
      return;
    }
    if (file.size <= 0 || file.size > maxBytes) {
      setAudioError(
        `Audio file exceeds the ${Math.round(maxBytes / (1024 * 1024))} MB limit. Encode speech at 64–96 kbps mono MP3 to keep 1-hour sermons under 45 MB.`,
      );
      return;
    }

    setAudioError(null);
    setAudioUploading(true);
    setAudioProgress(2);

    try {
      const detectedDurationSec = await readLocalAudioDuration(file);
      const estimatedBitrate =
        detectedDurationSec && detectedDurationSec > 0
          ? Math.min(512, Math.max(16, Math.round((file.size * 8) / detectedDurationSec / 1000)))
          : undefined;

      const slugHint =
        sermonForm.slug.trim() || slugify(sermonForm.title || file.name.replace(/\.mp3$/i, ''));
      const slot = await apiFetch<AudioUploadSlotResponse>('/admin/media/audio/sign-upload', {
        method: 'POST',
        body: JSON.stringify({
          fileName: file.name,
          mimeType: 'audio/mpeg',
          sizeBytes: file.size,
          sermonSlugHint: slugHint || undefined,
        }),
      });

      await uploadWithProgress(
        slot.uploadUrl,
        file,
        slot.headers,
        slot.mode === 'local_put',
        setAudioProgress,
      );

      setSermonForm((prev) => ({
        ...prev,
        slug: prev.slug || slugHint,
        durationSec: detectedDurationSec ? String(detectedDurationSec) : prev.durationSec,
        audioAsset: {
          storageKey: slot.storageKey,
          storageDriver: slot.driver,
          mimeType: 'audio/mpeg',
          sizeBytes: file.size,
          durationSec: detectedDurationSec,
          bitrateKbps: estimatedBitrate,
          originalFileName: file.name,
        },
      }));
    } catch (err) {
      setAudioError(err instanceof Error ? err.message : 'Failed to upload MP3 audio');
    } finally {
      setAudioUploading(false);
    }
  }

  /* ---------------------------- Sermon Mutations ---------------------------- */

  const saveSermonMutation = useMutation({
    mutationFn: async () => {
      const slug = sermonForm.slug.trim() || slugify(sermonForm.title);
      const parsedDur = Number.parseInt(sermonForm.durationSec, 10);
      const tags = sermonForm.tagsCsv
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean);

      const payload = {
        slug,
        title: sermonForm.title.trim(),
        speaker: sermonForm.speaker.trim(),
        preachedAt: sermonForm.preachedAt,
        eventLabel: sermonForm.eventLabel.trim() || undefined,
        seriesTitle: sermonForm.seriesTitle.trim() || undefined,
        summary: sermonForm.summary.trim() || undefined,
        coverImage: sermonForm.coverImage,
        audioAsset: sermonForm.audioAsset,
        allowDownload: sermonForm.allowDownload,
        featured: sermonForm.featured,
        videoEmbedUrl: sermonForm.videoEmbedUrl.trim() || undefined,
        durationSec: Number.isFinite(parsedDur) && parsedDur > 0 ? parsedDur : undefined,
        transcript: sermonForm.transcript.trim() || undefined,
        tags,
        status: canPublish ? sermonForm.status : 'draft',
      };

      if (sermonForm.id) {
        return apiFetch<{ sermon: PublicSermonItem }>(`/admin/media/sermons/${sermonForm.id}`, {
          method: 'PATCH',
          body: JSON.stringify(payload),
        });
      }
      return apiFetch<{ sermon: PublicSermonItem }>('/admin/media/sermons', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
    },
    onSuccess: async ({ sermon }) => {
      setSermonForm(EMPTY_SERMON_FORM);
      setAudioProgress(0);
      setAudioError(null);
      setSermonModalOpen(false);
      setFeedback({ tone: 'success', text: `Saved sermon “${sermon.title}” (${sermon.status}).` });
      await queryClient.invalidateQueries({ queryKey: ['admin', 'media', 'sermons'] });
      await revalidateMediaCache(['/', '/media', `/media/sermons/${sermon.slug}`]);
    },
    onError: (err) => {
      setFeedback({
        tone: 'error',
        text: err instanceof ApiClientError ? err.message : 'Failed to save sermon',
      });
    },
  });

  const deleteSermonMutation = useMutation({
    mutationFn: (id: string) => apiFetch(`/admin/media/sermons/${id}`, { method: 'DELETE' }),
    onSuccess: async () => {
      setFeedback({ tone: 'success', text: 'Sermon deleted.' });
      await queryClient.invalidateQueries({ queryKey: ['admin', 'media', 'sermons'] });
      await revalidateMediaCache(['/', '/media']);
    },
  });

  const toggleSermonStatusMutation = useMutation({
    mutationFn: (params: { id: string; slug: string; nextStatus: MediaStatus }) =>
      apiFetch<{ sermon: PublicSermonItem }>(`/admin/media/sermons/${params.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status: params.nextStatus }),
      }),
    onSuccess: async ({ sermon }) => {
      setFeedback({
        tone: 'success',
        text:
          sermon.status === 'published'
            ? `Published “${sermon.title}” — now live on the Media Hub.`
            : `Moved “${sermon.title}” to ${sermon.status}.`,
      });
      await queryClient.invalidateQueries({ queryKey: ['admin', 'media', 'sermons'] });
      await revalidateMediaCache(['/', '/media', `/media/sermons/${sermon.slug}`]);
    },
    onError: (err) => {
      setFeedback({
        tone: 'error',
        text: err instanceof ApiClientError ? err.message : 'Failed to update sermon visibility',
      });
    },
  });

  /* ---------------------------- Album Mutations ----------------------------- */

  const saveAlbumMutation = useMutation({
    mutationFn: async () => {
      const slug = albumForm.slug.trim() || slugify(albumForm.title);
      const parsedSections = albumForm.sectionsCsv
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      const payload = {
        slug,
        title: albumForm.title.trim(),
        eventLabel: albumForm.eventLabel.trim() || undefined,
        date: albumForm.date || undefined,
        description: albumForm.description.trim() || undefined,
        ...(albumForm.coverImage ? { coverImage: albumForm.coverImage } : {}),
        sections: parsedSections,
        featured: albumForm.featured,
        status: canPublish ? albumForm.status : 'draft',
      };

      if (albumForm.id) {
        return apiFetch<{ album: PublicAlbumItem }>(`/admin/media/albums/${albumForm.id}`, {
          method: 'PATCH',
          body: JSON.stringify(payload),
        });
      }
      return apiFetch<{ album: PublicAlbumItem }>('/admin/media/albums', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
    },
    onSuccess: async ({ album }) => {
      setAlbumForm(EMPTY_ALBUM_FORM);
      setAlbumModalOpen(false);
      setSelectedAlbumId(album.id);
      setFeedback({
        tone: 'success',
        text: `Saved album “${album.title}”. Upload photos below to populate it.`,
      });
      await queryClient.invalidateQueries({ queryKey: ['admin', 'media', 'albums'] });
      await revalidateMediaCache(['/', '/media', `/media/albums/${album.slug}`]);
    },
    onError: (err) => {
      setFeedback({
        tone: 'error',
        text: err instanceof Error ? err.message : 'Failed to save album',
      });
    },
  });

  const toggleAlbumStatusMutation = useMutation({
    mutationFn: (params: { id: string; slug: string; nextStatus: MediaStatus }) =>
      apiFetch<{ album: PublicAlbumItem }>(`/admin/media/albums/${params.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status: params.nextStatus }),
      }),
    onSuccess: async ({ album }) => {
      setFeedback({
        tone: 'success',
        text:
          album.status === 'published'
            ? `Published album “${album.title}”.`
            : `Moved album “${album.title}” to ${album.status}.`,
      });
      await queryClient.invalidateQueries({ queryKey: ['admin', 'media', 'albums'] });
      await revalidateMediaCache(['/', '/media', `/media/albums/${album.slug}`]);
    },
  });

  const deleteAlbumMutation = useMutation({
    mutationFn: (id: string) => apiFetch(`/admin/media/albums/${id}`, { method: 'DELETE' }),
    onSuccess: async (_data, id) => {
      if (selectedAlbumId === id) setSelectedAlbumId(null);
      setFeedback({ tone: 'success', text: 'Album deleted.' });
      await queryClient.invalidateQueries({ queryKey: ['admin', 'media', 'albums'] });
      await revalidateMediaCache(['/', '/media']);
    },
  });

  /* -------------------------- Highlight Mutations --------------------------- */

  const saveHighlightMutation = useMutation({
    mutationFn: async () => {
      if (!highlightForm.coverImage) {
        throw new Error('Please upload or provide a cover image for this highlight.');
      }
      const payload = {
        title: highlightForm.title.trim(),
        kind: highlightForm.kind,
        eventLabel: highlightForm.eventLabel.trim() || undefined,
        coverImage: highlightForm.coverImage,
        videoEmbedUrl: highlightForm.videoEmbedUrl.trim() || undefined,
        quoteText: highlightForm.quoteText.trim() || undefined,
        cta:
          highlightForm.ctaLabel.trim() && highlightForm.ctaHref.trim()
            ? { label: highlightForm.ctaLabel.trim(), href: highlightForm.ctaHref.trim() }
            : undefined,
        featured: highlightForm.featured,
        status: canPublish ? highlightForm.status : 'draft',
      };

      if (highlightForm.id) {
        return apiFetch(`/admin/media/highlights/${highlightForm.id}`, {
          method: 'PATCH',
          body: JSON.stringify(payload),
        });
      }
      return apiFetch('/admin/media/highlights', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
    },
    onSuccess: async () => {
      setHighlightForm(EMPTY_HIGHLIGHT_FORM);
      setHighlightModalOpen(false);
      setFeedback({ tone: 'success', text: 'Highlight saved.' });
      await queryClient.invalidateQueries({ queryKey: ['admin', 'media', 'highlights'] });
      await revalidateMediaCache(['/media']);
    },
    onError: (err) => {
      setFeedback({
        tone: 'error',
        text: err instanceof Error ? err.message : 'Failed to save highlight',
      });
    },
  });

  const deleteHighlightMutation = useMutation({
    mutationFn: (id: string) => apiFetch(`/admin/media/highlights/${id}`, { method: 'DELETE' }),
    onSuccess: async () => {
      setFeedback({ tone: 'success', text: 'Highlight deleted.' });
      await queryClient.invalidateQueries({ queryKey: ['admin', 'media', 'highlights'] });
      await revalidateMediaCache(['/media']);
    },
  });

  /* ----------------------------- Modal Openers ------------------------------ */

  function openNewSermon() {
    setSermonForm(EMPTY_SERMON_FORM);
    setAudioProgress(0);
    setAudioError(null);
    setSermonModalOpen(true);
  }

  function startEditSermon(s: PublicSermonItem) {
    setSermonForm({
      id: s.id,
      title: s.title,
      slug: s.slug,
      speaker: s.speaker,
      preachedAt: s.preachedAt.slice(0, 10),
      eventLabel: s.eventLabel ?? '',
      seriesTitle: s.seriesTitle ?? '',
      summary: s.summary ?? '',
      tagsCsv: s.tags.join(', '),
      allowDownload: s.allowDownload,
      featured: s.featured,
      status: s.status,
      videoEmbedUrl: s.videoEmbedUrl ?? '',
      transcript: s.transcript ?? '',
      coverImage: s.coverImage ?? undefined,
      audioAsset: s.audioAsset ?? undefined,
      durationSec: s.durationSec ? String(s.durationSec) : '',
    });
    setAudioError(null);
    setSermonModalOpen(true);
  }

  function openNewAlbum() {
    setAlbumForm(EMPTY_ALBUM_FORM);
    setAlbumModalOpen(true);
  }

  function startEditAlbum(a: PublicAlbumItem) {
    setAlbumForm({
      id: a.id,
      title: a.title,
      slug: a.slug,
      eventLabel: a.eventLabel ?? '',
      date: a.date ? a.date.slice(0, 10) : '',
      description: a.description ?? '',
      sectionsCsv: (a.sections ?? []).join(', '),
      featured: a.featured,
      status: a.status,
      coverImage: a.coverImage ?? undefined,
    });
    setAlbumModalOpen(true);
  }

  function openNewHighlight() {
    setHighlightForm(EMPTY_HIGHLIGHT_FORM);
    setHighlightModalOpen(true);
  }

  function startEditHighlight(h: PublicHighlightItem) {
    setHighlightForm({
      id: h.id,
      title: h.title,
      kind: h.kind,
      eventLabel: h.eventLabel ?? '',
      quoteText: h.quoteText ?? '',
      videoEmbedUrl: h.videoEmbedUrl ?? '',
      ctaLabel: h.cta?.label ?? '',
      ctaHref: h.cta?.href ?? '',
      featured: h.featured,
      status: h.status,
      coverImage: h.coverImage,
    });
    setHighlightModalOpen(true);
  }

  function handleSermonSubmit(e: FormEvent) {
    e.preventDefault();
    saveSermonMutation.mutate();
  }

  function handleAlbumSubmit(e: FormEvent) {
    e.preventDefault();
    saveAlbumMutation.mutate();
  }

  function handleHighlightSubmit(e: FormEvent) {
    e.preventDefault();
    saveHighlightMutation.mutate();
  }

  const draftSermonCount = sermons.filter((s) => s.status === 'draft').length;

  return (
    <div className="space-y-6">
      <AdminPageHeader
        eyebrow="Media & Library"
        title="Messages, Gallery & Highlights"
        description="Publish MP3 teachings from national gatherings, upload and organize photo albums by session, and feature highlights."
        actions={
          <>
            <Link
              href="/media"
              target="_blank"
              className="inline-flex min-h-10 items-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-white px-3.5 py-2 text-xs font-semibold text-[var(--brand-navy)] hover:bg-[var(--surface-muted)]"
            >
              <span>View Media Hub</span>
              <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
            {canWrite && activeTab === 'sermons' ? (
              <Button onClick={openNewSermon}>
                <Plus className="h-4 w-4" aria-hidden="true" />
                Add Sermon
              </Button>
            ) : null}
            {canWrite && activeTab === 'albums' ? (
              <Button onClick={openNewAlbum}>
                <Plus className="h-4 w-4" aria-hidden="true" />
                Create Album
              </Button>
            ) : null}
            {canWrite && activeTab === 'highlights' ? (
              <Button onClick={openNewHighlight}>
                <Plus className="h-4 w-4" aria-hidden="true" />
                Add Highlight
              </Button>
            ) : null}
          </>
        }
      />

      {feedback ? (
        <AdminAlertBanner
          tone={feedback.tone}
          text={feedback.text}
          onDismiss={() => setFeedback(null)}
        />
      ) : null}

      {/* Tabs + Storage Status */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <AdminSegmentedTabs
          ariaLabel="Media Hub sections"
          activeTab={activeTab}
          onChange={setActiveTab}
          tabs={[
            {
              id: 'sermons',
              label: 'Sermons & Audio',
              count: sermons.length,
              alertCount: draftSermonCount,
              icon: Headphones,
            },
            {
              id: 'albums',
              label: 'Gallery Albums',
              count: albums.length,
              icon: ImageIcon,
            },
            {
              id: 'highlights',
              label: 'Highlights',
              count: highlights.length,
              icon: Sparkles,
            },
          ]}
        />

        {storageStatus ? (
          <div className="flex flex-wrap items-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-white px-3.5 py-2 text-xs">
            <span className="inline-flex items-center gap-1.5 font-semibold text-[var(--brand-navy)]">
              {storageStatus.audioDriver === 's3' ? (
                <Cloud className="h-3.5 w-3.5 text-emerald-700" aria-hidden="true" />
              ) : (
                <HardDrive className="h-3.5 w-3.5 text-[var(--brand-amber)]" aria-hidden="true" />
              )}
              {storageStatus.audioDriver === 's3' ? 'Cloud Audio' : 'Local Audio'}
            </span>
            <span className="text-[var(--text-secondary)]">
              · max {Math.round(storageStatus.audioMaxBytes / (1024 * 1024))} MB
            </span>
            <span aria-hidden="true" className="text-[var(--border-subtle)]">
              |
            </span>
            <span className="font-medium text-[var(--text-secondary)]">
              {storageStatus.cloudinaryConfigured ? 'Cloudinary Images' : 'Local Images'}
            </span>
          </div>
        ) : null}
      </div>

      {/* ==================================================================== */}
      {/* TAB 1: SERMONS CATALOG (FULL WIDTH)                                  */}
      {/* ==================================================================== */}
      {activeTab === 'sermons' ? (
        <Card className="space-y-4">
          <div className="flex flex-col gap-3 border-b border-[var(--border-subtle)] pb-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="relative flex-1 max-w-md">
              <Search
                className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-secondary)]"
                aria-hidden="true"
              />
              <Input
                value={sermonSearch}
                onChange={(e) => setSermonSearch(e.target.value)}
                placeholder="Filter by title, speaker, or gathering…"
                className="pl-10"
              />
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              {(['all', 'published', 'draft', 'archived'] as const).map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setSermonStatusFilter(st)}
                  className={`cursor-pointer rounded-full px-3 py-1.5 text-xs font-semibold capitalize transition-colors ${
                    sermonStatusFilter === st
                      ? 'bg-[var(--brand-navy)] text-white'
                      : 'border border-[var(--border-subtle)] bg-[var(--surface-ivory)] text-[var(--text-secondary)] hover:text-[var(--brand-navy)]'
                  }`}
                >
                  {st}
                </button>
              ))}
            </div>
          </div>

          {loadingSermons ? (
            <p className="py-6 text-sm text-[var(--text-secondary)]">Loading sermons…</p>
          ) : filteredSermons.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-[var(--border-subtle)] bg-[var(--surface-ivory)] p-8 text-center">
              <Headphones
                className="mx-auto h-8 w-8 text-[var(--brand-navy)]/35"
                aria-hidden="true"
              />
              <p className="mt-2 font-semibold text-[var(--brand-navy)]">
                {sermons.length === 0 ? 'No sermons uploaded yet' : 'No matching sermons'}
              </p>
              <p className="mt-1 text-xs text-[var(--text-secondary)]">
                {sermons.length === 0
                  ? 'Add your first MP3 teaching to publish it to the Media Hub and homepage.'
                  : 'Try clearing your search or status filter.'}
              </p>
              {canWrite && sermons.length === 0 ? (
                <Button className="mt-4" onClick={openNewSermon}>
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  Add First Sermon
                </Button>
              ) : null}
            </div>
          ) : (
            <ul className="divide-y divide-[var(--border-subtle)]">
              {filteredSermons.map((s) => {
                const thumbUrl = resolveThumbUrl(s.coverImage, 240);
                return (
                  <li
                    key={s.id}
                    className="flex flex-col gap-4 py-4 first:pt-1 last:pb-1 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="flex min-w-0 items-start gap-3.5">
                      {thumbUrl ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={thumbUrl}
                          alt={s.coverImage?.altText || s.title}
                          className="h-16 w-24 shrink-0 rounded-xl border border-[var(--border-subtle)] object-cover"
                        />
                      ) : (
                        <div className="flex h-16 w-24 shrink-0 items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-muted)] text-[var(--brand-navy)]/50">
                          <Headphones className="h-6 w-6" aria-hidden="true" />
                        </div>
                      )}

                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <Badge
                            tone={
                              s.status === 'published'
                                ? 'success'
                                : s.status === 'archived'
                                  ? 'neutral'
                                  : 'warning'
                            }
                          >
                            {s.status}
                          </Badge>
                          {s.featured ? (
                            <Badge tone="navy">
                              <Star className="h-3 w-3" aria-hidden="true" />
                              Featured
                            </Badge>
                          ) : null}
                          {s.hasAudio ? (
                            <Badge tone="success">
                              MP3 · {formatDuration(s.durationSec)} ({formatBytes(s.audioSizeBytes)})
                            </Badge>
                          ) : (
                            <Badge tone="neutral">No MP3 attached</Badge>
                          )}
                          {s.hasAudio && s.allowDownload ? (
                            <Badge tone="neutral">
                              <Download className="h-3 w-3" aria-hidden="true" />
                              Downloadable
                            </Badge>
                          ) : null}
                        </div>

                        <p className="mt-1.5 truncate font-serif text-base font-bold text-[var(--brand-navy)]">
                          {s.title}
                        </p>
                        <p className="text-xs text-[var(--text-secondary)]">
                          {s.speaker}
                          {s.eventLabel ? ` · ${s.eventLabel}` : ''} ·{' '}
                          {new Date(s.preachedAt).toLocaleDateString('en-NG', {
                            month: 'short',
                            day: 'numeric',
                            year: 'numeric',
                          })}
                          {' · '}
                          <span className="tabular-nums">
                            {s.playCount} plays, {s.downloadCount} downloads
                          </span>
                        </p>
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-2 self-end sm:self-center">
                      {canPublish ? (
                        <button
                          type="button"
                          disabled={toggleSermonStatusMutation.isPending}
                          onClick={() =>
                            toggleSermonStatusMutation.mutate({
                              id: s.id,
                              slug: s.slug,
                              nextStatus: s.status === 'published' ? 'draft' : 'published',
                            })
                          }
                          className={`inline-flex h-9 cursor-pointer items-center rounded-xl px-3 text-xs font-bold transition-colors ${
                            s.status === 'published'
                              ? 'border border-[var(--border-subtle)] bg-white text-[var(--text-secondary)] hover:bg-[var(--surface-muted)]'
                              : 'bg-emerald-700 text-white hover:bg-emerald-800'
                          }`}
                        >
                          {s.status === 'published' ? 'Unpublish' : 'Publish'}
                        </button>
                      ) : null}
                      <button
                        type="button"
                        onClick={() => startEditSermon(s)}
                        aria-label={`Edit ${s.title}`}
                        className="inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-white text-[var(--brand-navy)] hover:bg-[var(--surface-muted)]"
                      >
                        <Pencil className="h-4 w-4" aria-hidden="true" />
                      </button>
                      {canWrite ? (
                        <button
                          type="button"
                          onClick={() => {
                            if (window.confirm(`Delete sermon “${s.title}”?`)) {
                              deleteSermonMutation.mutate(s.id);
                            }
                          }}
                          aria-label={`Delete ${s.title}`}
                          className="inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-xl border border-red-200 bg-white text-red-700 hover:bg-red-50"
                        >
                          <Trash2 className="h-4 w-4" aria-hidden="true" />
                        </button>
                      ) : null}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </Card>
      ) : null}

      {/* ==================================================================== */}
      {/* TAB 2: GALLERY ALBUMS GRID + FULL-WIDTH BULK PHOTO MANAGER           */}
      {/* ==================================================================== */}
      {activeTab === 'albums' ? (
        <div className="space-y-6">
          {loadingAlbums ? (
            <Card>
              <p className="text-sm text-[var(--text-secondary)]">Loading photo albums…</p>
            </Card>
          ) : albums.length === 0 ? (
            <Card className="p-8 text-center">
              <ImageIcon
                className="mx-auto h-8 w-8 text-[var(--brand-navy)]/35"
                aria-hidden="true"
              />
              <p className="mt-2 font-semibold text-[var(--brand-navy)]">No photo albums yet</p>
              <p className="mt-1 text-xs text-[var(--text-secondary)]">
                Create an album for a national event or campus gathering, then drag and drop photos in bulk.
              </p>
              {canWrite ? (
                <Button className="mt-4" onClick={openNewAlbum}>
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  Create First Album
                </Button>
              ) : null}
            </Card>
          ) : (
            <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
              {albums.map((a) => {
                const isSelected = selectedAlbumId === a.id;
                const coverUrl = resolveThumbUrl(a.coverImage, 480);
                return (
                  <div
                    key={a.id}
                    className={`flex flex-col overflow-hidden rounded-2xl border bg-white shadow-2xs transition-all ${
                      isSelected
                        ? 'border-[var(--brand-navy)] ring-2 ring-[var(--brand-navy)]/20'
                        : 'border-[var(--border-subtle)] hover:border-[var(--brand-navy)]/35'
                    }`}
                  >
                    <div className="relative aspect-[16/9] w-full bg-[var(--surface-muted)]">
                      {coverUrl ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={coverUrl}
                          alt={a.coverImage?.altText || a.title}
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <div className="flex h-full w-full items-center justify-center text-[var(--brand-navy)]/35">
                          <ImageIcon className="h-10 w-10" aria-hidden="true" />
                        </div>
                      )}
                      <div className="absolute left-3 top-3 flex flex-wrap gap-1.5">
                        <Badge tone={a.status === 'published' ? 'success' : 'warning'}>
                          {a.status}
                        </Badge>
                        <Badge tone="neutral">{a.photoCount} photos</Badge>
                      </div>
                    </div>

                    <div className="flex flex-1 flex-col justify-between p-4">
                      <div>
                        <h3 className="font-serif text-base font-bold text-[var(--brand-navy)]">
                          {a.title}
                        </h3>
                        <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
                          {a.eventLabel || 'National Gallery'}
                          {(a.sections?.length ?? 0) > 0
                            ? ` · ${a.sections.length} section${a.sections.length === 1 ? '' : 's'}`
                            : ''}
                        </p>
                      </div>

                      <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-subtle)] pt-3">
                        <Button
                          variant={isSelected ? 'primary' : 'secondary'}
                          className="min-h-9 px-3 py-1 text-xs"
                          onClick={() => setSelectedAlbumId(isSelected ? null : a.id)}
                        >
                          <FolderOpen className="h-3.5 w-3.5" aria-hidden="true" />
                          {isSelected ? 'Managing Photos' : 'Manage Photos'}
                        </Button>

                        <div className="flex items-center gap-1.5">
                          {canPublish ? (
                            <button
                              type="button"
                              disabled={toggleAlbumStatusMutation.isPending}
                              onClick={() =>
                                toggleAlbumStatusMutation.mutate({
                                  id: a.id,
                                  slug: a.slug,
                                  nextStatus: a.status === 'published' ? 'draft' : 'published',
                                })
                              }
                              className={`inline-flex h-9 cursor-pointer items-center rounded-xl px-2.5 text-xs font-bold ${
                                a.status === 'published'
                                  ? 'border border-[var(--border-subtle)] bg-white text-[var(--text-secondary)] hover:bg-[var(--surface-muted)]'
                                  : 'bg-emerald-700 text-white hover:bg-emerald-800'
                              }`}
                            >
                              {a.status === 'published' ? 'Unpublish' : 'Publish'}
                            </button>
                          ) : null}
                          <button
                            type="button"
                            onClick={() => startEditAlbum(a)}
                            aria-label={`Edit ${a.title}`}
                            className="inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-white text-[var(--brand-navy)] hover:bg-[var(--surface-muted)]"
                          >
                            <Pencil className="h-4 w-4" aria-hidden="true" />
                          </button>
                          {canWrite ? (
                            <button
                              type="button"
                              onClick={() => {
                                if (window.confirm(`Delete album “${a.title}” and its photos?`)) {
                                  deleteAlbumMutation.mutate(a.id);
                                }
                              }}
                              aria-label={`Delete ${a.title}`}
                              className="inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-xl border border-red-200 bg-white text-red-700 hover:bg-red-50"
                            >
                              <Trash2 className="h-4 w-4" aria-hidden="true" />
                            </button>
                          ) : null}
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* Selected Album Bulk Photo & Section Manager */}
          {selectedAlbumId && selectedAlbumPhotosData ? (
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <p className="text-xs font-bold uppercase tracking-wider text-[var(--brand-amber)]">
                  Active Album Photo Manager · {selectedAlbumPhotosData.album.title}
                </p>
                <button
                  type="button"
                  onClick={() => setSelectedAlbumId(null)}
                  className="inline-flex cursor-pointer items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-semibold text-[var(--text-secondary)] hover:bg-[var(--surface-muted)] hover:text-[var(--brand-navy)]"
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                  Close Photo Manager
                </button>
              </div>
              <AlbumBulkPhotoManager
                key={selectedAlbumPhotosData.album.id}
                album={selectedAlbumPhotosData.album}
                photos={selectedAlbumPhotosData.photos}
                canWrite={canWrite}
                onFeedback={setFeedback}
                onRevalidate={(slug) =>
                  revalidateMediaCache(['/', '/media', `/media/albums/${slug}`])
                }
              />
            </div>
          ) : null}
        </div>
      ) : null}

      {/* ==================================================================== */}
      {/* TAB 3: HIGHLIGHTS GRID (FULL WIDTH)                                  */}
      {/* ==================================================================== */}
      {activeTab === 'highlights' ? (
        loadingHighlights ? (
          <Card>
            <p className="text-sm text-[var(--text-secondary)]">Loading highlights…</p>
          </Card>
        ) : highlights.length === 0 ? (
          <Card className="p-8 text-center">
            <Sparkles
              className="mx-auto h-8 w-8 text-[var(--brand-navy)]/35"
              aria-hidden="true"
            />
            <p className="mt-2 font-semibold text-[var(--brand-navy)]">No highlights created yet</p>
            <p className="mt-1 text-xs text-[var(--text-secondary)]">
              Curate photo spotlights, short video clips, and memorable quotes from national gatherings.
            </p>
            {canWrite ? (
              <Button className="mt-4" onClick={openNewHighlight}>
                <Plus className="h-4 w-4" aria-hidden="true" />
                Add First Highlight
              </Button>
            ) : null}
          </Card>
        ) : (
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {highlights.map((h) => {
              const coverUrl = resolveThumbUrl(h.coverImage, 480);
              return (
                <div
                  key={h.id}
                  className="flex flex-col overflow-hidden rounded-2xl border border-[var(--border-subtle)] bg-white shadow-2xs"
                >
                  {coverUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={coverUrl}
                      alt={h.coverImage.altText || h.title}
                      className="aspect-[16/9] w-full object-cover"
                    />
                  ) : null}
                  <div className="flex flex-1 flex-col justify-between p-4">
                    <div>
                      <div className="flex flex-wrap gap-1.5">
                        <Badge tone={h.status === 'published' ? 'success' : 'warning'}>
                          {h.status}
                        </Badge>
                        <Badge tone="neutral">{h.kind.replace('_', ' ')}</Badge>
                      </div>
                      <h3 className="mt-2 font-serif text-base font-bold text-[var(--brand-navy)]">
                        {h.title}
                      </h3>
                      {h.quoteText ? (
                        <p className="mt-1 line-clamp-2 text-xs text-[var(--text-secondary)]">
                          {h.quoteText}
                        </p>
                      ) : null}
                    </div>
                    <div className="mt-4 flex items-center justify-end gap-1.5 border-t border-[var(--border-subtle)] pt-3">
                      <button
                        type="button"
                        onClick={() => startEditHighlight(h)}
                        aria-label={`Edit ${h.title}`}
                        className="inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-white text-[var(--brand-navy)] hover:bg-[var(--surface-muted)]"
                      >
                        <Pencil className="h-4 w-4" aria-hidden="true" />
                      </button>
                      {canWrite ? (
                        <button
                          type="button"
                          onClick={() => {
                            if (window.confirm(`Delete highlight “${h.title}”?`)) {
                              deleteHighlightMutation.mutate(h.id);
                            }
                          }}
                          aria-label={`Delete ${h.title}`}
                          className="inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-xl border border-red-200 bg-white text-red-700 hover:bg-red-50"
                        >
                          <Trash2 className="h-4 w-4" aria-hidden="true" />
                        </button>
                      ) : null}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )
      ) : null}

      {/* ==================================================================== */}
      {/* MODAL 1: ADD / EDIT SERMON                                           */}
      {/* ==================================================================== */}
      <ModalDialog
        open={sermonModalOpen}
        onClose={() => setSermonModalOpen(false)}
        size="xl"
        title={sermonForm.id ? 'Edit Sermon / Message' : 'Add New Sermon / Message'}
        description="Attach an MP3 recording, speaker details, and gathering name so students can listen or download."
      >
        <form onSubmit={handleSermonSubmit} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <Label htmlFor="sermon-title">Message Title *</Label>
              <Input
                id="sermon-title"
                required
                disabled={!canWrite}
                value={sermonForm.title}
                onChange={(e) => {
                  const nextTitle = e.target.value;
                  setSermonForm((prev) => ({
                    ...prev,
                    title: nextTitle,
                    slug: prev.id ? prev.slug : slugify(nextTitle),
                  }));
                }}
                placeholder="e.g. The Carrier of God's Greater Glory"
                className="mt-1"
              />
            </div>

            <div>
              <Label htmlFor="sermon-slug">URL Slug *</Label>
              <Input
                id="sermon-slug"
                required
                disabled={!canWrite}
                value={sermonForm.slug}
                onChange={(e) =>
                  setSermonForm((prev) => ({ ...prev, slug: slugify(e.target.value) }))
                }
                placeholder="carrier-of-gods-greater-glory"
                className="mt-1 font-mono text-xs"
              />
            </div>

            <div>
              <Label htmlFor="sermon-speaker">Speaker *</Label>
              <Input
                id="sermon-speaker"
                required
                disabled={!canWrite}
                value={sermonForm.speaker}
                onChange={(e) => setSermonForm((prev) => ({ ...prev, speaker: e.target.value }))}
                placeholder="e.g. Apostle Tolu Agboola"
                className="mt-1"
              />
            </div>

            <div>
              <Label htmlFor="sermon-date">Date Preached *</Label>
              <Input
                id="sermon-date"
                type="date"
                required
                disabled={!canWrite}
                value={sermonForm.preachedAt}
                onChange={(e) =>
                  setSermonForm((prev) => ({ ...prev, preachedAt: e.target.value }))
                }
                className="mt-1"
              />
            </div>

            <div>
              <Label htmlFor="sermon-event">Gathering / Collection (groups into an album)</Label>
              <Input
                id="sermon-event"
                disabled={!canWrite}
                value={sermonForm.eventLabel}
                onChange={(e) =>
                  setSermonForm((prev) => ({ ...prev, eventLabel: e.target.value }))
                }
                placeholder="e.g. GSC '26: Exceeding Great Army"
                className="mt-1"
              />
            </div>

            <div>
              <Label htmlFor="sermon-series">Session / Subtitle (optional)</Label>
              <Input
                id="sermon-series"
                disabled={!canWrite}
                value={sermonForm.seriesTitle}
                onChange={(e) =>
                  setSermonForm((prev) => ({ ...prev, seriesTitle: e.target.value }))
                }
                placeholder="e.g. Day 2 Morning Session"
                className="mt-1"
              />
            </div>

            <div>
              <Label htmlFor="sermon-tags">Tags (comma-separated)</Label>
              <Input
                id="sermon-tags"
                disabled={!canWrite}
                value={sermonForm.tagsCsv}
                onChange={(e) => setSermonForm((prev) => ({ ...prev, tagsCsv: e.target.value }))}
                placeholder="revival, worship, leadership"
                className="mt-1"
              />
            </div>

            <div className="sm:col-span-2">
              <Label htmlFor="sermon-summary">Short Summary</Label>
              <textarea
                id="sermon-summary"
                rows={2}
                disabled={!canWrite}
                value={sermonForm.summary}
                onChange={(e) => setSermonForm((prev) => ({ ...prev, summary: e.target.value }))}
                placeholder="Two-sentence takeaway shown on cards and the featured banner…"
                className={TEXTAREA_CLASS}
              />
            </div>
          </div>

          {/* Standardized MP3 Audio Upload Panel */}
          <fieldset className="space-y-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-ivory)] p-4">
            <legend className="px-1 text-xs font-bold uppercase tracking-wider text-[var(--brand-navy)]">
              MP3 Audio Recording
            </legend>
            <p className="text-xs leading-relaxed text-[var(--text-secondary)]">
              Recommended: Mono MP3 at 64–96 kbps (~28–42 MB per hour) for crisp speech and fast
              playback on mobile data.
            </p>

            <div className="flex flex-wrap items-center gap-3">
              <label
                htmlFor="sermon-mp3-input"
                className={`inline-flex min-h-10 items-center gap-2 rounded-xl border border-[#d4c7b8] bg-white px-4 py-2 text-xs font-semibold text-[var(--brand-navy)] hover:bg-[var(--surface-muted)] ${
                  !canWrite || audioUploading ? 'cursor-not-allowed opacity-60' : 'cursor-pointer'
                }`}
              >
                <Upload className="h-4 w-4" aria-hidden="true" />
                {audioUploading
                  ? `Uploading MP3… ${audioProgress}%`
                  : sermonForm.audioAsset
                    ? 'Replace MP3 File'
                    : 'Select & Upload MP3'}
              </label>
              <input
                id="sermon-mp3-input"
                type="file"
                accept="audio/mpeg,.mp3"
                disabled={!canWrite || audioUploading}
                onChange={handleAudioFileSelect}
                className="visually-hidden"
              />

              {sermonForm.audioAsset ? (
                <button
                  type="button"
                  disabled={!canWrite}
                  onClick={() => setSermonForm((prev) => ({ ...prev, audioAsset: undefined }))}
                  className="text-xs font-semibold text-red-800 underline"
                >
                  Detach audio
                </button>
              ) : null}
            </div>

            {audioUploading ? (
              <div className="space-y-1">
                <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--surface-muted)]">
                  <div
                    className="h-full bg-[var(--brand-navy)] transition-all duration-150"
                    style={{ width: `${audioProgress}%` }}
                  />
                </div>
                <p className="text-xs font-medium text-[var(--text-secondary)]">
                  Uploading MP3 ({audioProgress}%)…
                </p>
              </div>
            ) : null}

            {audioError ? (
              <p role="alert" className="text-xs font-semibold text-red-800">
                {audioError}
              </p>
            ) : null}

            {sermonForm.audioAsset ? (
              <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-3 text-xs text-emerald-950">
                <div className="flex flex-wrap items-center gap-2 font-semibold">
                  <CheckCircle2 className="h-4 w-4 text-emerald-700" aria-hidden="true" />
                  <span>
                    {sermonForm.audioAsset.originalFileName || sermonForm.audioAsset.storageKey}
                  </span>
                </div>
                <p className="mt-1 text-emerald-900/80">
                  Size: {formatBytes(sermonForm.audioAsset.sizeBytes)} · Duration:{' '}
                  {formatDuration(
                    sermonForm.audioAsset.durationSec ??
                      (Number(sermonForm.durationSec) || undefined),
                  )}
                  {sermonForm.audioAsset.bitrateKbps
                    ? ` · ~${sermonForm.audioAsset.bitrateKbps} kbps`
                    : ''}
                </p>
                {sermonForm.id ? (
                  <div className="mt-2.5">
                    <audio
                      controls
                      preload="none"
                      src={`/api/v1/admin/media/sermons/${sermonForm.id}/preview-stream`}
                      className="h-9 w-full"
                    />
                  </div>
                ) : null}
              </div>
            ) : null}

            <div className="grid gap-3 pt-1 sm:grid-cols-2">
              <div>
                <Label htmlFor="sermon-duration">Duration (seconds, auto-filled on MP3)</Label>
                <Input
                  id="sermon-duration"
                  type="number"
                  min={1}
                  disabled={!canWrite}
                  value={sermonForm.durationSec}
                  onChange={(e) =>
                    setSermonForm((prev) => ({ ...prev, durationSec: e.target.value }))
                  }
                  placeholder="e.g. 2740"
                  className="mt-1"
                />
              </div>
              <div>
                <Label htmlFor="sermon-video">Optional Video Link (YouTube/Vimeo)</Label>
                <Input
                  id="sermon-video"
                  type="url"
                  disabled={!canWrite}
                  value={sermonForm.videoEmbedUrl}
                  onChange={(e) =>
                    setSermonForm((prev) => ({ ...prev, videoEmbedUrl: e.target.value }))
                  }
                  placeholder="https://www.youtube.com/watch?v=..."
                  className="mt-1"
                />
              </div>
            </div>
          </fieldset>

          <CloudinaryImageField
            label="Sermon Cover Image (optional)"
            folder="sermons"
            aspectHint="16:10 or 16:9 pulpit/session photo recommended (under 5 MB)."
            value={sermonForm.coverImage}
            onChange={(next) => setSermonForm((prev) => ({ ...prev, coverImage: next }))}
          />

          <div>
            <Label htmlFor="sermon-transcript">Study Notes / Transcript (optional)</Label>
            <textarea
              id="sermon-transcript"
              rows={3}
              disabled={!canWrite}
              value={sermonForm.transcript}
              onChange={(e) => setSermonForm((prev) => ({ ...prev, transcript: e.target.value }))}
              placeholder="Key scripture references, outline points, or full message notes…"
              className={TEXTAREA_CLASS}
            />
          </div>

          <div className="grid gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-ivory)] p-4 sm:grid-cols-3">
            <label className="flex cursor-pointer items-center gap-2 text-xs font-semibold text-[var(--brand-navy)]">
              <input
                type="checkbox"
                checked={sermonForm.allowDownload}
                disabled={!canWrite}
                onChange={(e) =>
                  setSermonForm((prev) => ({ ...prev, allowDownload: e.target.checked }))
                }
                className="h-4 w-4 rounded"
              />
              Allow MP3 Download
            </label>

            <label className="flex cursor-pointer items-center gap-2 text-xs font-semibold text-[var(--brand-navy)]">
              <input
                type="checkbox"
                checked={sermonForm.featured}
                disabled={!canWrite}
                onChange={(e) =>
                  setSermonForm((prev) => ({ ...prev, featured: e.target.checked }))
                }
                className="h-4 w-4 rounded"
              />
              Feature on Homepage
            </label>

            <div>
              <Label htmlFor="sermon-status" className="text-xs">
                Visibility
              </Label>
              <select
                id="sermon-status"
                disabled={!canWrite}
                value={sermonForm.status}
                onChange={(e) =>
                  setSermonForm((prev) => ({
                    ...prev,
                    status: e.target.value as MediaStatus,
                  }))
                }
                className={SELECT_CLASS}
              >
                <option value="draft">Draft</option>
                <option value="published" disabled={!canPublish}>
                  Published {!canPublish ? '(Requires publish access)' : ''}
                </option>
                <option value="archived">Archived</option>
              </select>
            </div>
          </div>

          <div className="flex justify-end gap-3 border-t border-[var(--border-subtle)] pt-4">
            <Button type="button" variant="secondary" onClick={() => setSermonModalOpen(false)}>
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={!canWrite || audioUploading || saveSermonMutation.isPending}
            >
              {saveSermonMutation.isPending
                ? 'Saving…'
                : sermonForm.id
                  ? 'Update Sermon'
                  : 'Save Sermon'}
            </Button>
          </div>
        </form>
      </ModalDialog>

      {/* ==================================================================== */}
      {/* MODAL 2: CREATE / EDIT ALBUM                                         */}
      {/* ==================================================================== */}
      <ModalDialog
        open={albumModalOpen}
        onClose={() => setAlbumModalOpen(false)}
        size="lg"
        title={albumForm.id ? 'Edit Photo Album' : 'Create Gallery Album'}
        description="Set the album details and optional session sections (e.g. Day 1 Morning, Day 1 Night). You can bulk-upload photos right after saving."
      >
        <form onSubmit={handleAlbumSubmit} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <Label htmlFor="album-title">Album Title *</Label>
              <Input
                id="album-title"
                required
                disabled={!canWrite}
                value={albumForm.title}
                onChange={(e) => {
                  const t = e.target.value;
                  setAlbumForm((prev) => ({
                    ...prev,
                    title: t,
                    slug: prev.id ? prev.slug : slugify(t),
                  }));
                }}
                placeholder="e.g. Global Students' Congress 2026"
                className="mt-1"
              />
            </div>
            <div>
              <Label htmlFor="album-slug">URL Slug *</Label>
              <Input
                id="album-slug"
                required
                disabled={!canWrite}
                value={albumForm.slug}
                onChange={(e) =>
                  setAlbumForm((prev) => ({ ...prev, slug: slugify(e.target.value) }))
                }
                className="mt-1 font-mono text-xs"
              />
            </div>
            <div>
              <Label htmlFor="album-date">Event Date</Label>
              <Input
                id="album-date"
                type="date"
                disabled={!canWrite}
                value={albumForm.date}
                onChange={(e) => setAlbumForm((prev) => ({ ...prev, date: e.target.value }))}
                className="mt-1"
              />
            </div>
            <div className="sm:col-span-2">
              <Label htmlFor="album-event">Event / Location Label</Label>
              <Input
                id="album-event"
                disabled={!canWrite}
                value={albumForm.eventLabel}
                onChange={(e) =>
                  setAlbumForm((prev) => ({ ...prev, eventLabel: e.target.value }))
                }
                placeholder="e.g. National Camp Grounds, Ogun State"
                className="mt-1"
              />
            </div>
            <div className="sm:col-span-2">
              <Label htmlFor="album-sections">
                Sections (optional, comma-separated in chronological order)
              </Label>
              <Input
                id="album-sections"
                disabled={!canWrite}
                value={albumForm.sectionsCsv}
                onChange={(e) =>
                  setAlbumForm((prev) => ({ ...prev, sectionsCsv: e.target.value }))
                }
                placeholder="e.g. Day 1 Morning, Day 1 Night, Day 2 Morning"
                className="mt-1"
              />
            </div>
            <div className="sm:col-span-2">
              <Label htmlFor="album-desc">Description</Label>
              <textarea
                id="album-desc"
                rows={2}
                disabled={!canWrite}
                value={albumForm.description}
                onChange={(e) =>
                  setAlbumForm((prev) => ({ ...prev, description: e.target.value }))
                }
                className={TEXTAREA_CLASS}
              />
            </div>
          </div>

          <CloudinaryImageField
            label="Album Cover Image (optional — auto-fills from first uploaded photo)"
            folder="gallery"
            value={albumForm.coverImage}
            onChange={(next) => setAlbumForm((prev) => ({ ...prev, coverImage: next }))}
          />

          <div className="flex flex-wrap items-center gap-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-ivory)] p-3.5">
            <label className="flex items-center gap-2 text-xs font-semibold text-[var(--brand-navy)]">
              <input
                type="checkbox"
                checked={albumForm.featured}
                disabled={!canWrite}
                onChange={(e) =>
                  setAlbumForm((prev) => ({ ...prev, featured: e.target.checked }))
                }
                className="h-4 w-4 rounded"
              />
              Featured Album
            </label>
            <div className="min-w-[160px]">
              <select
                aria-label="Album status"
                disabled={!canWrite}
                value={albumForm.status}
                onChange={(e) =>
                  setAlbumForm((prev) => ({
                    ...prev,
                    status: e.target.value as MediaStatus,
                  }))
                }
                className={SELECT_CLASS}
              >
                <option value="draft">Draft</option>
                <option value="published" disabled={!canPublish}>
                  Published
                </option>
                <option value="archived">Archived</option>
              </select>
            </div>
          </div>

          <div className="flex justify-end gap-3 border-t border-[var(--border-subtle)] pt-4">
            <Button type="button" variant="secondary" onClick={() => setAlbumModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={!canWrite || saveAlbumMutation.isPending}>
              {saveAlbumMutation.isPending
                ? 'Saving…'
                : albumForm.id
                  ? 'Update Album'
                  : 'Create Album'}
            </Button>
          </div>
        </form>
      </ModalDialog>

      {/* ==================================================================== */}
      {/* MODAL 3: CREATE / EDIT HIGHLIGHT                                     */}
      {/* ==================================================================== */}
      <ModalDialog
        open={highlightModalOpen}
        onClose={() => setHighlightModalOpen(false)}
        size="lg"
        title={highlightForm.id ? 'Edit Highlight' : 'Add Highlight'}
        description="Showcase a memorable photo spotlight, video clip, or quote from across Nigerian campuses."
      >
        <form onSubmit={handleHighlightSubmit} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <Label htmlFor="hl-title">Headline *</Label>
              <Input
                id="hl-title"
                required
                disabled={!canWrite}
                value={highlightForm.title}
                onChange={(e) =>
                  setHighlightForm((prev) => ({ ...prev, title: e.target.value }))
                }
                placeholder="e.g. Over 1,200 Students Gathered in Worship at GSC '26"
                className="mt-1"
              />
            </div>
            <div>
              <Label htmlFor="hl-kind">Highlight Type</Label>
              <select
                id="hl-kind"
                disabled={!canWrite}
                value={highlightForm.kind}
                onChange={(e) =>
                  setHighlightForm((prev) => ({
                    ...prev,
                    kind: e.target.value as 'video_clip' | 'photo_spotlight' | 'quote_recap',
                  }))
                }
                className={SELECT_CLASS}
              >
                <option value="photo_spotlight">Photo Spotlight</option>
                <option value="video_clip">Video Clip</option>
                <option value="quote_recap">Quote Recap</option>
              </select>
            </div>
            <div>
              <Label htmlFor="hl-event">Event Label</Label>
              <Input
                id="hl-event"
                disabled={!canWrite}
                value={highlightForm.eventLabel}
                onChange={(e) =>
                  setHighlightForm((prev) => ({ ...prev, eventLabel: e.target.value }))
                }
                placeholder="Global Students' Congress"
                className="mt-1"
              />
            </div>
            <div className="sm:col-span-2">
              <Label htmlFor="hl-quote">Quote / Recap Text</Label>
              <textarea
                id="hl-quote"
                rows={2}
                disabled={!canWrite}
                value={highlightForm.quoteText}
                onChange={(e) =>
                  setHighlightForm((prev) => ({ ...prev, quoteText: e.target.value }))
                }
                className={TEXTAREA_CLASS}
              />
            </div>
            <div className="sm:col-span-2">
              <Label htmlFor="hl-video">Video URL (for Video Clips)</Label>
              <Input
                id="hl-video"
                type="url"
                disabled={!canWrite}
                value={highlightForm.videoEmbedUrl}
                onChange={(e) =>
                  setHighlightForm((prev) => ({ ...prev, videoEmbedUrl: e.target.value }))
                }
                placeholder="https://www.youtube.com/watch?v=..."
                className="mt-1"
              />
            </div>
          </div>

          <CloudinaryImageField
            label="Highlight Cover Image"
            folder="gallery"
            required
            value={highlightForm.coverImage}
            onChange={(next) => setHighlightForm((prev) => ({ ...prev, coverImage: next }))}
          />

          <div className="flex flex-wrap items-center gap-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-ivory)] p-3.5">
            <label className="flex items-center gap-2 text-xs font-semibold text-[var(--brand-navy)]">
              <input
                type="checkbox"
                checked={highlightForm.featured}
                disabled={!canWrite}
                onChange={(e) =>
                  setHighlightForm((prev) => ({ ...prev, featured: e.target.checked }))
                }
                className="h-4 w-4 rounded"
              />
              Featured Highlight
            </label>
            <div className="min-w-[160px]">
              <select
                aria-label="Highlight status"
                disabled={!canWrite}
                value={highlightForm.status}
                onChange={(e) =>
                  setHighlightForm((prev) => ({
                    ...prev,
                    status: e.target.value as MediaStatus,
                  }))
                }
                className={SELECT_CLASS}
              >
                <option value="draft">Draft</option>
                <option value="published" disabled={!canPublish}>
                  Published
                </option>
                <option value="archived">Archived</option>
              </select>
            </div>
          </div>

          <div className="flex justify-end gap-3 border-t border-[var(--border-subtle)] pt-4">
            <Button
              type="button"
              variant="secondary"
              onClick={() => setHighlightModalOpen(false)}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={!canWrite || saveHighlightMutation.isPending}>
              {saveHighlightMutation.isPending ? 'Saving…' : 'Save Highlight'}
            </Button>
          </div>
        </form>
      </ModalDialog>
    </div>
  );
}
