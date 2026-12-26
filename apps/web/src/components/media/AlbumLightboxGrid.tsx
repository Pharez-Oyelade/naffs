'use client';

import { ArrowLeft, ArrowRight, Expand, X } from 'lucide-react';
import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { buildCloudinaryImageUrl } from '@naffs/shared';
import type { PublicAlbumPhotoItem } from '@/lib/publicApi';

interface SectionGroup {
  key: string;
  label: string;
  photos: PublicAlbumPhotoItem[];
}

export function AlbumLightboxGrid({
  albumSections = [],
  photos,
}: {
  albumSections?: string[];
  photos: PublicAlbumPhotoItem[];
}) {
  const titleId = useId();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [selectedSection, setSelectedSection] = useState<string>('__all__');
  const [activeIndex, setActiveIndex] = useState<number | null>(null);
  const cloudName = process.env.NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME;

  // Build chronologically ordered section groups (declared albumSections order first, then any extra)
  const { groups, hasSections } = useMemo(() => {
    const orderedNames: string[] = [];
    const seen = new Set<string>();

    for (const s of albumSections) {
      const clean = s.trim();
      if (!clean) continue;
      const key = clean.toLowerCase();
      if (!seen.has(key)) {
        seen.add(key);
        orderedNames.push(clean);
      }
    }
    for (const p of photos) {
      const clean = p.section?.trim();
      if (!clean) continue;
      const key = clean.toLowerCase();
      if (!seen.has(key)) {
        seen.add(key);
        orderedNames.push(clean);
      }
    }

    const builtGroups: SectionGroup[] = [];
    for (const name of orderedNames) {
      const matching = photos.filter(
        (p) => (p.section?.trim().toLowerCase() ?? '') === name.toLowerCase(),
      );
      if (matching.length > 0) {
        builtGroups.push({ key: name.toLowerCase(), label: name, photos: matching });
      }
    }

    const unsectioned = photos.filter((p) => !p.section?.trim());
    if (unsectioned.length > 0) {
      builtGroups.push({
        key: '__unsectioned__',
        label: orderedNames.length > 0 ? 'More Highlights' : 'All Photos',
        photos: unsectioned,
      });
    }

    return {
      groups: builtGroups,
      hasSections: orderedNames.length > 0 && builtGroups.length > 0,
    };
  }, [albumSections, photos]);

  // Flat ordered list of currently visible photos (drives lightbox index & arrow navigation)
  const visibleGroups = useMemo(() => {
    if (!hasSections || selectedSection === '__all__') return groups;
    return groups.filter((g) => g.key === selectedSection);
  }, [groups, hasSections, selectedSection]);

  const visiblePhotos = useMemo(
    () => visibleGroups.flatMap((g) => g.photos),
    [visibleGroups],
  );

  // Map photo.id -> flat index in visiblePhotos for instant lightbox open
  const indexByPhotoId = useMemo(() => {
    const map = new Map<string, number>();
    visiblePhotos.forEach((p, idx) => map.set(p.id, idx));
    return map;
  }, [visiblePhotos]);

  const activePhoto = activeIndex !== null ? visiblePhotos[activeIndex] ?? null : null;

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (activePhoto && !dialog.open) dialog.showModal();
    else if (!activePhoto && dialog.open) dialog.close();
  }, [activePhoto]);

  useEffect(() => {
    if (activeIndex === null) return;
    const total = visiblePhotos.length;
    if (total === 0) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight') {
        e.preventDefault();
        setActiveIndex((prev) => (prev === null ? null : (prev + 1) % total));
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        setActiveIndex((prev) => (prev === null ? null : (prev - 1 + total) % total));
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [activeIndex, visiblePhotos.length]);

  if (photos.length === 0) {
    return (
      <p className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center text-sm text-[var(--text-secondary)]">
        Photos are still being curated for this album. Check back soon.
      </p>
    );
  }

  return (
    <div className="space-y-8">
      {/* Section Filter Pills */}
      {hasSections ? (
        <div
          role="tablist"
          aria-label="Filter album by section"
          className="flex flex-wrap items-center gap-2 border-b border-[var(--border-subtle)] pb-4"
        >
          <button
            role="tab"
            type="button"
            aria-selected={selectedSection === '__all__'}
            onClick={() => {
              setSelectedSection('__all__');
              setActiveIndex(null);
            }}
            className={`inline-flex min-h-10 items-center gap-1.5 rounded-full px-4 py-2 text-xs font-semibold transition-colors sm:text-sm ${
              selectedSection === '__all__'
                ? 'bg-[var(--brand-navy)] text-white shadow-xs'
                : 'border border-[var(--border-subtle)] bg-white text-[var(--brand-navy)] hover:bg-[var(--surface-muted)]'
            }`}
          >
            <span>All Photos</span>
            <span
              className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold ${
                selectedSection === '__all__'
                  ? 'bg-white/15 text-white'
                  : 'bg-[var(--surface-muted)] text-[var(--text-secondary)]'
              }`}
            >
              {photos.length}
            </span>
          </button>

          {groups.map((group) => {
            const active = selectedSection === group.key;
            return (
              <button
                key={group.key}
                role="tab"
                type="button"
                aria-selected={active}
                onClick={() => {
                  setSelectedSection(group.key);
                  setActiveIndex(null);
                }}
                className={`inline-flex min-h-10 items-center gap-1.5 rounded-full px-4 py-2 text-xs font-semibold transition-colors sm:text-sm ${
                  active
                    ? 'bg-[var(--brand-navy)] text-white shadow-xs'
                    : 'border border-[var(--border-subtle)] bg-white text-[var(--brand-navy)] hover:bg-[var(--surface-muted)]'
                }`}
              >
                <span>{group.label}</span>
                <span
                  className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold ${
                    active
                      ? 'bg-white/15 text-white'
                      : 'bg-[var(--surface-muted)] text-[var(--text-secondary)]'
                  }`}
                >
                  {group.photos.length}
                </span>
              </button>
            );
          })}
        </div>
      ) : null}

      {/* Pure Visual Photo Grids (grouped chronologically under All Photos when sections exist) */}
      <div className="space-y-10">
        {visibleGroups.map((group) => (
          <section key={group.key} className="space-y-4">
            {hasSections && selectedSection === '__all__' ? (
              <div className="flex items-baseline justify-between gap-3 border-b border-[var(--border-subtle)] pb-2.5">
                <h2 className="font-serif text-xl font-semibold text-[var(--brand-navy)] sm:text-2xl">
                  {group.label}
                </h2>
                <span className="text-xs font-semibold text-[var(--text-secondary)]">
                  {group.photos.length} {group.photos.length === 1 ? 'photo' : 'photos'}
                </span>
              </div>
            ) : null}

            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 sm:gap-3.5 lg:grid-cols-4">
              {group.photos.map((photo) => {
                const thumbUrl = buildCloudinaryImageUrl(cloudName, photo.asset.publicId, {
                  width: 680,
                });
                const flatIdx = indexByPhotoId.get(photo.id) ?? 0;

                return (
                  <button
                    key={photo.id}
                    type="button"
                    onClick={() => setActiveIndex(flatIdx)}
                    aria-label={
                      photo.caption
                        ? `View photo: ${photo.caption}`
                        : `View ${photo.asset.altText}`
                    }
                    className="group relative aspect-[4/3] w-full overflow-hidden rounded-xl border border-[var(--brand-navy)]/10 bg-[var(--brand-navy-deep)] text-left shadow-2xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand-navy)] sm:rounded-2xl"
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={thumbUrl}
                      alt={photo.asset.altText}
                      loading="lazy"
                      className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.04]"
                    />
                    <span className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/35 via-transparent to-transparent opacity-0 transition-opacity duration-200 group-hover:opacity-100" />
                    <span className="pointer-events-none absolute right-2.5 top-2.5 inline-flex h-8 w-8 items-center justify-center rounded-full bg-black/55 text-white opacity-0 backdrop-blur-xs transition-opacity duration-200 group-hover:opacity-100">
                      <Expand className="h-3.5 w-3.5" aria-hidden="true" />
                    </span>
                  </button>
                );
              })}
            </div>
          </section>
        ))}
      </div>

      {/* Accessible native modal lightbox */}
      <dialog
        ref={dialogRef}
        {...({ closedby: 'any' } as Record<string, unknown>)}
        aria-labelledby={titleId}
        onClose={() => setActiveIndex(null)}
        className="m-auto max-h-[92vh] w-[min(94vw,1040px)] overflow-hidden rounded-2xl border border-white/15 bg-[var(--brand-navy-deep)] p-0 text-white shadow-2xl backdrop:bg-black/80"
      >
        {activePhoto ? (
          <div className="flex flex-col">
            <div className="flex items-center justify-between gap-4 border-b border-white/10 px-5 py-3.5">
              <div className="min-w-0">
                {activePhoto.section ? (
                  <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--brand-amber-light)]">
                    {activePhoto.section}
                  </p>
                ) : null}
                <p id={titleId} className="truncate text-sm font-semibold text-white">
                  {activePhoto.caption || activePhoto.albumTitle || 'Gallery Photograph'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setActiveIndex(null)}
                aria-label="Close lightbox"
                className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white/10 text-white hover:bg-white/20"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <div className="relative flex max-h-[72vh] items-center justify-center bg-black/45 p-3">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={buildCloudinaryImageUrl(cloudName, activePhoto.asset.publicId, {
                  width: 1500,
                })}
                alt={activePhoto.asset.altText}
                className="max-h-[68vh] w-auto rounded-lg object-contain"
              />
            </div>

            <div className="flex items-center justify-between gap-3 border-t border-white/10 px-5 py-3 text-xs text-white/80">
              <span>
                {(activeIndex ?? 0) + 1} / {visiblePhotos.length}
                {activePhoto.credit ? ` · Photo: ${activePhoto.credit}` : ''}
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    setActiveIndex((prev) =>
                      prev === null
                        ? null
                        : (prev - 1 + visiblePhotos.length) % visiblePhotos.length,
                    )
                  }
                  aria-label="Previous photo"
                  className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-white/20 hover:bg-white/10"
                >
                  <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setActiveIndex((prev) =>
                      prev === null ? null : (prev + 1) % visiblePhotos.length,
                    )
                  }
                  aria-label="Next photo"
                  className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-white/20 hover:bg-white/10"
                >
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            </div>
          </div>
        ) : null}
      </dialog>
    </div>
  );
}
