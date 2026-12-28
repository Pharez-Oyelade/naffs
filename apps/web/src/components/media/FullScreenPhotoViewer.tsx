'use client';

import {
  ChevronLeft,
  ChevronRight,
  Download,
  Loader2,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { useEffect, useId, useRef, useState, type TouchEvent } from 'react';

export interface FullScreenPhotoItem {
  id: string;
  src: string;
  thumbSrc?: string;
  downloadSrc?: string;
  downloadName?: string;
  alt: string;
  label?: string | null;
  caption?: string | null;
  credit?: string | null;
}

interface FullScreenPhotoViewerProps {
  photos: readonly FullScreenPhotoItem[];
  activeIndex: number | null;
  onChangeIndex: (nextIndex: number | null) => void;
}

function buildDownloadFilename(photo: FullScreenPhotoItem, index: number): string {
  const base = (photo.downloadName || photo.caption || photo.label || `naffs-photo-${index + 1}`)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64);
  const urlWithoutQuery = (photo.downloadSrc || photo.src).split('?')[0] ?? '';
  const extMatch = urlWithoutQuery.match(/\.([a-z0-9]{2,5})$/i);
  const ext = extMatch?.[1]?.toLowerCase() || 'jpg';
  return `${base || `naffs-photo-${index + 1}`}.${ext}`;
}

function injectCloudinaryAttachment(url: string, filename: string): string | null {
  if (!url.includes('res.cloudinary.com') || !url.includes('/image/upload/')) {
    return null;
  }
  const cleanName = filename.replace(/\.[^.]+$/, '');
  return url.replace('/image/upload/', `/image/upload/fl_attachment:${encodeURIComponent(cleanName)}/`);
}

/**
 * Google Drive-style full-viewport photo viewer using the native top-layer <dialog>.
 * Includes edge-pinned arrows, keyboard & swipe navigation, 1x/2x zoom,
 * thumbnail filmstrip, and clean photo download.
 */
export function FullScreenPhotoViewer({
  photos,
  activeIndex,
  onChangeIndex,
}: FullScreenPhotoViewerProps) {
  const titleId = useId();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const activeThumbRef = useRef<HTMLButtonElement>(null);
  const touchStartXRef = useRef<number | null>(null);

  const [zoomed, setZoomed] = useState(false);
  const [downloading, setDownloading] = useState(false);

  const activePhoto =
    activeIndex !== null && photos[activeIndex] ? photos[activeIndex] : null;
  const total = photos.length;

  // Sync native <dialog>.showModal() state
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (activePhoto && !dialog.open) {
      dialog.showModal();
    } else if (!activePhoto && dialog.open) {
      dialog.close();
    }
  }, [activePhoto]);

  // Keep active thumbnail centered in the bottom filmstrip
  useEffect(() => {
    if (activeIndex === null) return;
    activeThumbRef.current?.scrollIntoView({
      behavior: 'smooth',
      inline: 'center',
      block: 'nearest',
    });
  }, [activeIndex]);

  // Keyboard navigation: Left/Right arrows, +/- zoom
  useEffect(() => {
    if (activeIndex === null || total === 0) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'ArrowRight') {
        event.preventDefault();
        setZoomed(false);
        onChangeIndex((activeIndex + 1) % total);
      } else if (event.key === 'ArrowLeft') {
        event.preventDefault();
        setZoomed(false);
        onChangeIndex((activeIndex - 1 + total) % total);
      } else if (event.key === '+' || event.key === '=') {
        event.preventDefault();
        setZoomed(true);
      } else if (event.key === '-') {
        event.preventDefault();
        setZoomed(false);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [activeIndex, onChangeIndex, total]);

  function step(delta: -1 | 1) {
    if (activeIndex === null || total === 0) return;
    setZoomed(false);
    onChangeIndex((activeIndex + delta + total) % total);
  }

  function handleClose() {
    setZoomed(false);
    onChangeIndex(null);
  }

  function handleTouchStart(e: TouchEvent<HTMLDivElement>) {
    touchStartXRef.current = e.touches[0]?.clientX ?? null;
  }

  function handleTouchEnd(e: TouchEvent<HTMLDivElement>) {
    if (zoomed || touchStartXRef.current === null) return;
    const endX = e.changedTouches[0]?.clientX;
    if (typeof endX !== 'number') return;
    const delta = endX - touchStartXRef.current;
    touchStartXRef.current = null;
    if (Math.abs(delta) >= 48) {
      step(delta < 0 ? 1 : -1);
    }
  }

  async function handleDownload() {
    if (!activePhoto || activeIndex === null || downloading) return;
    const filename = buildDownloadFilename(activePhoto, activeIndex);
    const rawUrl = activePhoto.downloadSrc || activePhoto.src;

    // Cloudinary native attachment download (fast, zero CORS issues)
    const cloudinaryDl = injectCloudinaryAttachment(rawUrl, filename);
    if (cloudinaryDl) {
      const a = document.createElement('a');
      a.href = cloudinaryDl;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      return;
    }

    setDownloading(true);
    try {
      const res = await fetch(rawUrl);
      if (!res.ok) throw new Error('Fetch failed');
      const blob = await res.blob();
      const objectUrl = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = objectUrl;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
    } catch {
      // Fallback: open original image in a new tab
      window.open(rawUrl, '_blank', 'noopener,noreferrer');
    } finally {
      setDownloading(false);
    }
  }

  return (
    <dialog
      ref={dialogRef}
      {...({ closedby: 'any' } as Record<string, unknown>)}
      aria-labelledby={titleId}
      onClose={handleClose}
      className="fixed inset-0 m-0 h-[100dvh] w-[100vw] max-h-none max-w-none overflow-hidden border-0 bg-[#0b0405]/96 p-0 text-white backdrop:bg-black/95"
    >
      {activePhoto && activeIndex !== null ? (
        <div className="flex h-[100dvh] w-full flex-col select-none">
          {/* Floating Top Bar */}
          <header className="relative z-20 flex items-center justify-between gap-3 border-b border-white/10 bg-black/50 px-4 py-3 backdrop-blur-md sm:px-6">
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                {activePhoto.label ? (
                  <span className="text-[11px] font-bold uppercase tracking-[0.16em] text-[var(--brand-amber-light)]">
                    {activePhoto.label}
                  </span>
                ) : null}
                <span className="rounded-full bg-white/10 px-2 py-0.5 font-mono text-[11px] font-semibold text-white/85">
                  {activeIndex + 1} / {total}
                </span>
              </div>
              <p
                id={titleId}
                className="mt-0.5 truncate text-sm font-medium text-white/95 sm:text-base"
              >
                {activePhoto.caption || activePhoto.alt}
              </p>
              {activePhoto.credit ? (
                <p className="text-[11px] text-white/60">Photo: {activePhoto.credit}</p>
              ) : null}
            </div>

            <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
              <button
                type="button"
                onClick={() => setZoomed((prev) => !prev)}
                aria-label={zoomed ? 'Zoom out' : 'Zoom in'}
                title={zoomed ? 'Zoom out (-)' : 'Zoom in (+)'}
                className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-white/15 bg-white/10 text-white transition-colors hover:bg-white/20"
              >
                {zoomed ? (
                  <ZoomOut className="h-4 w-4" aria-hidden="true" />
                ) : (
                  <ZoomIn className="h-4 w-4" aria-hidden="true" />
                )}
              </button>

              <button
                type="button"
                disabled={downloading}
                onClick={() => void handleDownload()}
                aria-label="Download photo"
                title="Download photo"
                className="inline-flex h-10 items-center gap-1.5 rounded-full border border-[var(--brand-amber-bright)]/45 bg-[var(--brand-amber-bright)]/15 px-3.5 text-xs font-semibold text-[var(--brand-amber-light)] transition-colors hover:bg-[var(--brand-amber-bright)]/25 disabled:opacity-60"
              >
                {downloading ? (
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                ) : (
                  <Download className="h-4 w-4" aria-hidden="true" />
                )}
                <span className="hidden sm:inline">Download</span>
              </button>

              <button
                type="button"
                onClick={handleClose}
                aria-label="Close photo viewer"
                title="Close (Esc)"
                className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-white/15 bg-white/10 text-white transition-colors hover:bg-white/20"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>
          </header>

          {/* Wide Full-Screen Stage + Side Chevrons */}
          <div
            onTouchStart={handleTouchStart}
            onTouchEnd={handleTouchEnd}
            onClick={(e) => {
              if (e.target === e.currentTarget) handleClose();
            }}
            className={`relative flex flex-1 items-center justify-center overflow-auto p-3 sm:p-6 ${
              zoomed ? 'cursor-zoom-out' : ''
            }`}
          >
            {total > 1 ? (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  step(-1);
                }}
                aria-label="Previous photo"
                title="Previous (←)"
                className="fixed left-3 top-1/2 z-20 inline-flex h-12 w-12 -translate-y-1/2 items-center justify-center rounded-full border border-white/20 bg-black/55 text-white shadow-xl backdrop-blur-md transition-all hover:scale-105 hover:border-[var(--brand-amber-bright)]/60 hover:bg-black/80 sm:left-5 sm:h-14 sm:w-14"
              >
                <ChevronLeft className="h-6 w-6 sm:h-7 sm:w-7" aria-hidden="true" />
              </button>
            ) : null}

            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              key={activePhoto.id}
              src={activePhoto.src}
              alt={activePhoto.alt}
              onClick={(e) => {
                e.stopPropagation();
                setZoomed((prev) => !prev);
              }}
              className={`rounded-lg object-contain shadow-[0_24px_80px_rgba(0,0,0,0.7)] transition-transform duration-200 ${
                zoomed
                  ? 'max-h-none max-w-none cursor-zoom-out scale-125 sm:scale-150'
                  : 'max-h-[76dvh] max-w-[92vw] cursor-zoom-in sm:max-h-[80dvh] sm:max-w-[88vw]'
              }`}
            />

            {total > 1 ? (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  step(1);
                }}
                aria-label="Next photo"
                title="Next (→)"
                className="fixed right-3 top-1/2 z-20 inline-flex h-12 w-12 -translate-y-1/2 items-center justify-center rounded-full border border-white/20 bg-black/55 text-white shadow-xl backdrop-blur-md transition-all hover:scale-105 hover:border-[var(--brand-amber-bright)]/60 hover:bg-black/80 sm:right-5 sm:h-14 sm:w-14"
              >
                <ChevronRight className="h-6 w-6 sm:h-7 sm:w-7" aria-hidden="true" />
              </button>
            ) : null}
          </div>

          {/* Bottom Thumbnail Filmstrip */}
          {total > 1 ? (
            <div className="relative z-20 border-t border-white/10 bg-black/60 px-4 py-2.5 backdrop-blur-md">
              <div className="mx-auto flex max-w-5xl items-center gap-2 overflow-x-auto pb-0.5">
                {photos.map((photo, idx) => {
                  const isCurrent = idx === activeIndex;
                  return (
                    <button
                      key={photo.id}
                      ref={isCurrent ? activeThumbRef : undefined}
                      type="button"
                      onClick={() => {
                        setZoomed(false);
                        onChangeIndex(idx);
                      }}
                      aria-label={`Jump to photo ${idx + 1}`}
                      aria-current={isCurrent ? 'true' : undefined}
                      className={`relative h-12 w-16 shrink-0 overflow-hidden rounded-md border-2 transition-all sm:h-14 sm:w-20 ${
                        isCurrent
                          ? 'border-[var(--brand-amber-bright)] opacity-100 ring-2 ring-[var(--brand-amber-bright)]/40'
                          : 'border-transparent opacity-55 hover:opacity-90'
                      }`}
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={photo.thumbSrc || photo.src}
                        alt=""
                        loading="lazy"
                        className="h-full w-full object-cover"
                      />
                    </button>
                  );
                })}
              </div>
            </div>
          ) : null}
        </div>
      ) : null}
    </dialog>
  );
}
