'use client';

import { ChevronDown, Expand } from 'lucide-react';
import { useMemo, useState } from 'react';
import { buildCloudinaryImageUrl } from '@naffs/shared';
import type { PublicAlbumPhotoItem } from '@/lib/publicApi';
import { FullScreenPhotoViewer, type FullScreenPhotoItem } from './FullScreenPhotoViewer';

interface SectionGroup {
  key: string;
  label: string;
  photos: PublicAlbumPhotoItem[];
}

const PHOTOS_PER_CHUNK = 24;

export function AlbumLightboxGrid({
  albumSections = [],
  photos,
}: {
  albumSections?: string[];
  photos: PublicAlbumPhotoItem[];
}) {
  const [selectedSection, setSelectedSection] = useState<string>('__all__');
  const [visibleLimit, setVisibleLimit] = useState<number>(PHOTOS_PER_CHUNK);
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

  // All photos matching the currently selected section pill
  const matchingGroups = useMemo(() => {
    if (!hasSections || selectedSection === '__all__') return groups;
    return groups.filter((g) => g.key === selectedSection);
  }, [groups, hasSections, selectedSection]);

  const totalMatchingCount = useMemo(
    () => matchingGroups.reduce((sum, g) => sum + g.photos.length, 0),
    [matchingGroups],
  );

  // Progressive chunking: slice across chronological section groups up to visibleLimit
  const { renderedGroups, renderedPhotos } = useMemo(() => {
    let remaining = visibleLimit;
    const slicedGroups: SectionGroup[] = [];
    const flat: PublicAlbumPhotoItem[] = [];

    for (const group of matchingGroups) {
      if (remaining <= 0) break;
      const take = group.photos.slice(0, remaining);
      if (take.length > 0) {
        slicedGroups.push({ ...group, photos: take });
        flat.push(...take);
        remaining -= take.length;
      }
    }

    return { renderedGroups: slicedGroups, renderedPhotos: flat };
  }, [matchingGroups, visibleLimit]);

  // Lightbox can step through all photos in the active section (even beyond current grid chunk)
  const allMatchingPhotos = useMemo(
    () => matchingGroups.flatMap((g) => g.photos),
    [matchingGroups],
  );

  const indexByPhotoId = useMemo(() => {
    const map = new Map<string, number>();
    allMatchingPhotos.forEach((p, idx) => map.set(p.id, idx));
    return map;
  }, [allMatchingPhotos]);

  const viewerItems: FullScreenPhotoItem[] = useMemo(
    () =>
      allMatchingPhotos.map((p) => ({
        id: p.id,
        src: buildCloudinaryImageUrl(cloudName, p.asset.publicId, { width: 1920 }),
        thumbSrc: buildCloudinaryImageUrl(cloudName, p.asset.publicId, { width: 240 }),
        downloadSrc: buildCloudinaryImageUrl(cloudName, p.asset.publicId),
        downloadName: p.caption || `${p.albumSlug || 'naffs'}-${p.section || 'gallery'}-${p.id.slice(-5)}`,
        alt: p.asset.altText,
        label: p.section || p.albumTitle,
        caption: p.caption,
        credit: p.credit,
      })),
    [allMatchingPhotos, cloudName],
  );

  if (photos.length === 0) {
    return (
      <p className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center text-sm text-[var(--text-secondary)]">
        Photos from this gathering will be shared here soon.
      </p>
    );
  }

  const remainingCount = Math.max(0, totalMatchingCount - renderedPhotos.length);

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
              setVisibleLimit(PHOTOS_PER_CHUNK);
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
                  setVisibleLimit(PHOTOS_PER_CHUNK);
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
        {renderedGroups.map((group) => {
          const fullGroupCount =
            matchingGroups.find((g) => g.key === group.key)?.photos.length ?? group.photos.length;
          return (
            <section key={group.key} className="space-y-4">
              {hasSections && selectedSection === '__all__' ? (
                <div className="flex items-baseline justify-between gap-3 border-b border-[var(--border-subtle)] pb-2.5">
                  <h2 className="font-serif text-xl font-semibold text-[var(--brand-navy)] sm:text-2xl">
                    {group.label}
                  </h2>
                  <span className="text-xs font-semibold text-[var(--text-secondary)]">
                    {fullGroupCount} {fullGroupCount === 1 ? 'photo' : 'photos'}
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
          );
        })}
      </div>

      {/* Progressive Show More Photos Controls */}
      {remainingCount > 0 ? (
        <div className="flex flex-col items-center gap-3 border-t border-[var(--border-subtle)] pt-8 text-center">
          <p className="text-xs font-medium text-[var(--text-secondary)]">
            Showing {renderedPhotos.length} of {totalMatchingCount} photos
          </p>
          <div className="flex flex-wrap items-center justify-center gap-2.5">
            <button
              type="button"
              onClick={() => setVisibleLimit((prev) => prev + PHOTOS_PER_CHUNK)}
              className="inline-flex min-h-11 items-center gap-2 rounded-full bg-[var(--brand-navy)] px-6 py-2.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-[var(--brand-navy-deep)]"
            >
              <span>
                Show {Math.min(PHOTOS_PER_CHUNK, remainingCount)} More Photos ({remainingCount}{' '}
                remaining)
              </span>
              <ChevronDown className="h-4 w-4" aria-hidden="true" />
            </button>

            {remainingCount > PHOTOS_PER_CHUNK ? (
              <button
                type="button"
                onClick={() => setVisibleLimit(totalMatchingCount)}
                className="inline-flex min-h-11 items-center rounded-full border border-[var(--border-subtle)] bg-white px-5 py-2.5 text-xs font-semibold text-[var(--brand-navy)] hover:bg-[var(--surface-muted)]"
              >
                Show All ({totalMatchingCount})
              </button>
            ) : null}
          </div>
        </div>
      ) : null}

      {/* Google Drive-Style Full-Screen Photo Viewer */}
      <FullScreenPhotoViewer
        photos={viewerItems}
        activeIndex={activeIndex}
        onChangeIndex={setActiveIndex}
      />
    </div>
  );
}
