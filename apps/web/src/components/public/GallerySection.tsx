'use client';

import { ArrowLeft, ArrowRight, Expand, X } from 'lucide-react';
import Image from 'next/image';
import Link from 'next/link';
import { useEffect, useId, useRef, useState } from 'react';
import { PLACEHOLDER_GALLERY_PHOTOS, type PublicGalleryPhoto } from '@/lib/galleryCatalog';

export function GallerySection({
  photos = PLACEHOLDER_GALLERY_PHOTOS,
}: {
  photos?: readonly PublicGalleryPhoto[];
}) {
  const headingId = useId();
  const lightboxTitleId = useId();
  const dialogRef = useRef<HTMLDialogElement>(null);

  const [activeIndex, setActiveIndex] = useState<number | null>(null);

  const activePhoto: PublicGalleryPhoto | null =
    activeIndex !== null && photos[activeIndex] ? photos[activeIndex] : null;

  // Sync lightbox open state with native <dialog>.showModal()
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (activePhoto && !dialog.open) {
      dialog.showModal();
    } else if (!activePhoto && dialog.open) {
      dialog.close();
    }
  }, [activePhoto]);

  // Safari backdrop light-dismiss fallback when <dialog closedby="any"> is unsupported
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (typeof HTMLDialogElement !== 'undefined' && 'closedBy' in HTMLDialogElement.prototype) {
      return;
    }

    const handleBackdropClick = (event: MouseEvent) => {
      if (event.target !== dialog) return;
      const rect = dialog.getBoundingClientRect();
      const inside =
        rect.top <= event.clientY &&
        event.clientY <= rect.top + rect.height &&
        rect.left <= event.clientX &&
        event.clientX <= rect.left + rect.width;
      if (!inside) dialog.close();
    };

    dialog.addEventListener('click', handleBackdropClick);
    return () => dialog.removeEventListener('click', handleBackdropClick);
  }, []);

  // Keyboard arrow stepping while lightbox is open
  useEffect(() => {
    if (activeIndex === null) return;
    const total = photos.length;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'ArrowRight') {
        event.preventDefault();
        setActiveIndex((prev) => (prev === null ? null : (prev + 1) % total));
      } else if (event.key === 'ArrowLeft') {
        event.preventDefault();
        setActiveIndex((prev) => (prev === null ? null : (prev - 1 + total) % total));
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [activeIndex, photos.length]);

  if (photos.length === 0) return null;

  function stepPhoto(delta: -1 | 1) {
    setActiveIndex((prev) => {
      if (prev === null) return null;
      return (prev + delta + photos.length) % photos.length;
    });
  }

  return (
    <section
      id="gallery"
      aria-labelledby={headingId}
      className="relative w-full scroll-mt-24 border-y border-[var(--border-subtle)] bg-[var(--surface-muted)] py-16 sm:py-20 lg:py-24"
    >
      <div className="mx-auto max-w-7xl px-4 sm:px-5">
        {/* Header Row */}
        <div className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
          <div className="max-w-2xl">
            <p className="text-xs font-bold uppercase tracking-[0.2em] text-[var(--brand-amber)]">
              Gallery
            </p>
            <h2
              id={headingId}
              className="mt-2.5 font-serif text-3xl font-semibold tracking-tight text-[var(--brand-navy)] sm:text-4xl lg:text-[2.65rem] lg:leading-[1.1]"
            >
              Captured moments across the family.
            </h2>
            <p className="mt-3 text-base leading-relaxed text-[var(--text-secondary)]">
              Worship nights, morning prayer, campus smiles, and national gatherings from across
              Nigeria.
            </p>
          </div>

          <Link
            href="/media?tab=gallery"
            className="inline-flex min-h-11 shrink-0 items-center justify-center gap-2 self-start rounded-full border border-[#cbb8a4] bg-white px-5 py-2.5 text-xs font-semibold text-[var(--brand-navy)] shadow-2xs transition-colors hover:border-[var(--brand-navy)] hover:bg-[var(--brand-navy)] hover:text-white sm:self-auto"
          >
            <span>Explore Media Archive</span>
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
        </div>

        {/* Irregular 7-Photo Architectural Mosaic (Zero-Orphan Mobile 2-Col & Desktop 12-Col x 3-Row) */}
        <div className="mt-9 grid grid-cols-2 gap-3 sm:mt-10 sm:gap-4 lg:grid-cols-12 lg:auto-rows-[190px] lg:gap-4 xl:auto-rows-[210px]">
          {photos.map((photo, idx) => (
            <figure
              key={photo.id}
              className={`gallery-tile group relative overflow-hidden rounded-2xl border border-[var(--brand-navy)]/10 bg-[var(--brand-navy-deep)] shadow-[0_14px_34px_-22px_rgba(54,7,12,0.38)] sm:rounded-[1.35rem] ${photo.gridClass} ${photo.mobileAspectClass}`}
            >
              <button
                type="button"
                onClick={() => setActiveIndex(idx)}
                aria-label={`View photo ${idx + 1} of ${photos.length}: ${photo.caption}`}
                className="relative block h-full w-full cursor-pointer text-left focus-visible:outline-3 focus-visible:outline-offset-[-3px] focus-visible:outline-[var(--brand-amber-light)]"
              >
                <Image
                  src={photo.src}
                  alt={photo.alt}
                  fill
                  unoptimized={photo.src.startsWith('/api/')}
                  sizes="(max-width: 639px) 50vw, (max-width: 1023px) 50vw, 42vw"
                  style={{ objectPosition: photo.objectPosition }}
                  className="gallery-tile-img h-full w-full object-cover"
                />

                {/* Quiet bottom hover reveal — keeps the photo mosaic uncluttered at rest */}
                <div
                  aria-hidden="true"
                  className="gallery-tile-overlay pointer-events-none absolute inset-0 flex flex-col justify-between bg-gradient-to-t from-[var(--brand-navy-deep)]/90 via-[var(--brand-navy-deep)]/25 to-transparent p-3.5 sm:p-4"
                >
                  <div className="flex justify-end">
                    <span className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-white/25 bg-[var(--brand-navy-deep)]/65 text-white backdrop-blur-xs">
                      <Expand className="h-3.5 w-3.5" aria-hidden="true" />
                    </span>
                  </div>

                  <div>
                    <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-[var(--brand-amber-light)]">
                      {photo.eventLabel}
                    </p>
                    <p className="mt-0.5 line-clamp-2 font-serif text-sm font-semibold leading-snug text-white sm:text-base">
                      {photo.caption}
                    </p>
                  </div>
                </div>
              </button>
            </figure>
          ))}
        </div>
      </div>

      {/* Native Top-Layer Lightbox Dialog */}
      <dialog
        ref={dialogRef}
        {...({ closedby: 'any' } as Record<string, unknown>)}
        aria-labelledby={lightboxTitleId}
        onClose={() => setActiveIndex(null)}
        className="gallery-lightbox m-auto max-h-[92svh] w-[min(94vw,60rem)] overflow-hidden rounded-[1.5rem] border border-white/15 bg-[var(--brand-navy-deep)] p-0 text-white shadow-2xl"
      >
        {activePhoto && activeIndex !== null ? (
          <div className="flex flex-col">
            <div className="relative flex items-center justify-between gap-4 border-b border-white/12 px-5 py-3.5">
              <div className="min-w-0">
                <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-[var(--brand-amber-light)]">
                  {activePhoto.eventLabel}
                </p>
                <p
                  id={lightboxTitleId}
                  className="truncate font-serif text-base font-semibold text-white sm:text-lg"
                >
                  {activePhoto.caption}
                </p>
              </div>

              <div className="flex shrink-0 items-center gap-2">
                <span className="font-mono text-xs text-stone-300">
                  {activeIndex + 1} / {photos.length}
                </span>
                <button
                  type="button"
                  onClick={() => dialogRef.current?.close()}
                  aria-label="Close photo lightbox"
                  className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-white/20 bg-white/8 text-white transition-colors hover:bg-white/18"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            </div>

            <div className="relative aspect-[16/10] max-h-[68svh] w-full bg-black/45">
              <Image
                src={activePhoto.src}
                alt={activePhoto.alt}
                fill
                unoptimized={activePhoto.src.startsWith('/api/')}
                sizes="(max-width: 1024px) 94vw, 960px"
                className="object-contain"
              />
            </div>

            <div className="flex items-center justify-between gap-3 border-t border-white/12 px-5 py-3.5">
              <button
                type="button"
                onClick={() => stepPhoto(-1)}
                className="inline-flex min-h-10 items-center gap-1.5 rounded-full border border-white/20 bg-white/8 px-4 py-2 text-xs font-semibold text-white transition-colors hover:border-[var(--brand-amber-light)] hover:bg-white/15"
              >
                <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Previous</span>
              </button>

              <button
                type="button"
                onClick={() => stepPhoto(1)}
                className="inline-flex min-h-10 items-center gap-1.5 rounded-full border border-white/20 bg-white/8 px-4 py-2 text-xs font-semibold text-white transition-colors hover:border-[var(--brand-amber-light)] hover:bg-white/15"
              >
                <span>Next Photo</span>
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
          </div>
        ) : null}
      </dialog>
    </section>
  );
}
