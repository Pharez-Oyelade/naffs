'use client';

import {
  ArrowRight,
  Calendar,
  Clock,
  Download,
  ExternalLink,
  Headphones,
  Image as ImageIcon,
  ListMusic,
  Loader2,
  Pause,
  Play,
  Quote,
  Search,
  Sparkles,
  User,
  Video,
  X,
} from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useRef, useState, useTransition, type FormEvent } from 'react';
import { buildCloudinaryImageUrl } from '@naffs/shared';
import { PLACEHOLDER_GALLERY_PHOTOS } from '@/lib/galleryCatalog';
import { PLACEHOLDER_SERMON_MESSAGES } from '@/lib/mediaCatalog';
import type {
  PublicAlbumItem,
  PublicHighlightItem,
  PublicPaginationMeta,
  PublicSermonCollectionItem,
  PublicSermonItem,
} from '@/lib/publicApi';
import { useAudioPlayer, type PlayableAudioTrack } from './AudioPlayerContext';
import { ControlTooltip } from './ControlTooltip';
import { PaginationNav } from './PaginationNav';
import { formatPlayerTime } from './StickyAudioPlayerBar';

type MediaTab = 'sermons' | 'gallery' | 'highlights';
type SermonSortKey = 'newest' | 'oldest' | 'event' | 'most_played';

interface MediaHubClientProps {
  initialTab?: MediaTab;
  sermons: PublicSermonItem[];
  sermonsPagination: PublicPaginationMeta;
  collections: PublicSermonCollectionItem[];
  speakers: string[];
  eventsList?: string[];
  initialFilters: {
    q: string;
    speaker: string;
    event: string;
    sort: SermonSortKey;
  };
  albums: PublicAlbumItem[];
  albumsPagination: PublicPaginationMeta;
  highlights: PublicHighlightItem[];
  highlightsPagination: PublicPaginationMeta;
}

function formatFileSize(bytes: number | null | undefined): string | null {
  if (!bytes || bytes <= 0) return null;
  const mb = bytes / (1024 * 1024);
  if (mb >= 1) return `${mb.toFixed(1)} MB`;
  return `${Math.round(bytes / 1024)} KB`;
}

function formatTotalDuration(totalSec: number): string | null {
  if (!totalSec || totalSec <= 0) return null;
  const hrs = Math.floor(totalSec / 3600);
  const mins = Math.round((totalSec % 3600) / 60);
  if (hrs > 0) return `${hrs}h ${mins}m`;
  return `${mins}m`;
}

function formatSermonDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleDateString('en-NG', { month: 'short', year: 'numeric' });
}

function buildMediaHref(params: {
  tab: MediaTab;
  page?: number;
  q?: string;
  speaker?: string;
  event?: string;
  sort?: SermonSortKey;
}): string {
  const qs = new URLSearchParams();
  if (params.tab !== 'sermons') qs.set('tab', params.tab);
  if (params.tab === 'sermons') {
    if (params.q?.trim()) qs.set('q', params.q.trim());
    if (params.speaker?.trim()) qs.set('speaker', params.speaker.trim());
    if (params.event?.trim()) qs.set('event', params.event.trim());
    if (params.sort && params.sort !== 'newest') qs.set('sort', params.sort);
  }
  if (params.page && params.page > 1) qs.set('page', String(params.page));
  const query = qs.toString();
  return query ? `/media?${query}` : '/media';
}

export function MediaHubClient({
  initialTab = 'sermons',
  sermons,
  sermonsPagination,
  collections,
  speakers,
  eventsList = [],
  initialFilters,
  albums,
  albumsPagination,
  highlights,
  highlightsPagination,
}: MediaHubClientProps) {
  const router = useRouter();
  const [searchInput, setSearchInput] = useState(initialFilters.q);
  const [prevServerQuery, setPrevServerQuery] = useState(initialFilters.q);
  const [isNavigating, startTransition] = useTransition();
  const debounceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Sync local input if URL query changes externally (e.g. Back button or Clear Filters)
  if (prevServerQuery !== initialFilters.q) {
    setPrevServerQuery(initialFilters.q);
    setSearchInput(initialFilters.q);
  }

  // Clean up pending debounce timer on unmount
  useEffect(() => {
    return () => {
      if (debounceTimerRef.current) clearTimeout(debounceTimerRef.current);
    };
  }, []);

  const activeTab = initialTab;
  const { activeTrack, isPlaying, playTrack } = useAudioPlayer();
  const cloudName = process.env.NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME;

  const hasLiveSermons =
    sermonsPagination.total > 0 ||
    Boolean(initialFilters.q || initialFilters.speaker || initialFilters.event);
  const hasLiveAlbums = albumsPagination.total > 0;

  const hasActiveFilterOrCustomSort =
    Boolean(initialFilters.q) ||
    Boolean(initialFilters.speaker) ||
    Boolean(initialFilters.event) ||
    initialFilters.sort !== 'newest';

  const isFirstUnfilteredPage = sermonsPagination.page === 1 && !hasActiveFilterOrCustomSort;

  const featuredLiveSermon = useMemo(() => {
    if (!isFirstUnfilteredPage || sermons.length === 0) return null;
    return sermons.find((s) => s.featured) ?? sermons[0] ?? null;
  }, [isFirstUnfilteredPage, sermons]);

  const catalogSermons = useMemo(() => {
    if (!featuredLiveSermon) return sermons;
    return sermons.filter((s) => s.id !== featuredLiveSermon.id);
  }, [featuredLiveSermon, sermons]);

  function navigateSermons(
    patch: Partial<MediaHubClientProps['initialFilters']> & { page?: number },
    options: { replace?: boolean } = {},
  ) {
    const next = {
      q: patch.q !== undefined ? patch.q : searchInput,
      speaker: patch.speaker !== undefined ? patch.speaker : initialFilters.speaker,
      event: patch.event !== undefined ? patch.event : initialFilters.event,
      sort: patch.sort !== undefined ? patch.sort : initialFilters.sort,
      page: patch.page ?? 1,
    };
    const href = buildMediaHref({ tab: 'sermons', ...next });
    startTransition(() => {
      if (options.replace) {
        router.replace(href, { scroll: false });
      } else {
        router.push(href, { scroll: false });
      }
    });
  }

  function handleSearchChange(nextValue: string) {
    setSearchInput(nextValue);
    if (debounceTimerRef.current) {
      clearTimeout(debounceTimerRef.current);
    }
    const trimmed = nextValue.trim();
    if (trimmed === initialFilters.q.trim()) {
      return;
    }
    debounceTimerRef.current = setTimeout(() => {
      navigateSermons({ q: trimmed, page: 1 }, { replace: true });
    }, 320);
  }

  function handleSearchSubmit(e: FormEvent) {
    e.preventDefault();
    if (debounceTimerRef.current) {
      clearTimeout(debounceTimerRef.current);
    }
    navigateSermons({ q: searchInput.trim(), page: 1 }, { replace: true });
  }

  function toPlayableTrack(s: PublicSermonItem): PlayableAudioTrack | null {
    if (!s.hasAudio || !s.audioStreamUrl) return null;
    const coverUrl = s.coverImage?.publicId
      ? buildCloudinaryImageUrl(cloudName, s.coverImage.publicId, { width: 480 })
      : null;
    return {
      id: s.id,
      slug: s.slug,
      title: s.title,
      speaker: s.speaker,
      eventLabel: s.eventLabel,
      coverUrl,
      streamUrl: s.audioStreamUrl,
      downloadUrl: s.allowDownload ? s.audioDownloadUrl : null,
      durationSec: s.durationSec,
      sizeBytes: s.audioSizeBytes,
    };
  }

  return (
    <div className={activeTrack ? 'pb-36' : 'pb-16'}>
      {/* Dark Crest Oxblood Masthead */}
      <section className="relative overflow-hidden bg-[var(--brand-navy)] pb-14 pt-28 text-[var(--surface-ivory)] sm:pb-16 sm:pt-32">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-80 bg-[radial-gradient(ellipse_65%_55%_at_50%_0%,rgb(var(--brand-glow-rgb)/0.18),transparent_72%)]"
        />
        <div className="relative mx-auto max-w-7xl px-4 sm:px-5">
          <div className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
            <div className="max-w-2xl">
              <p className="text-xs font-bold uppercase tracking-[0.22em] text-[var(--brand-amber-light)]">
                NaFFS Media Hub
              </p>
              <h1 className="mt-2.5 font-serif text-3xl font-semibold tracking-tight text-white sm:text-5xl sm:leading-[1.08]">
                Messages, Photo Albums &amp; National Highlights
              </h1>
              <p className="mt-4 text-sm leading-relaxed text-white/80 sm:text-base">
                Listen to messages from national gatherings, revisit congress sessions, and relive
                moments from NaFFS events.
              </p>
            </div>

            {/* URL-Synced Tab Switcher */}
            <div
              role="tablist"
              aria-label="Browse Media Hub"
              className="inline-flex flex-wrap gap-2 rounded-2xl border border-white/15 bg-white/5 p-1.5 backdrop-blur-sm"
            >
              {[
                {
                  id: 'sermons' as const,
                  label: 'Sermons & Audio',
                  count:
                    sermonsPagination.total > 0
                      ? sermonsPagination.total
                      : PLACEHOLDER_SERMON_MESSAGES.length,
                  icon: Headphones,
                },
                {
                  id: 'gallery' as const,
                  label: 'Photo Gallery',
                  count:
                    albumsPagination.total > 0
                      ? albumsPagination.total
                      : PLACEHOLDER_GALLERY_PHOTOS.length,
                  icon: ImageIcon,
                },
                {
                  id: 'highlights' as const,
                  label: 'Highlights',
                  count: highlightsPagination.total,
                  icon: Sparkles,
                },
              ].map((tab) => {
                const Icon = tab.icon;
                const active = activeTab === tab.id;
                return (
                  <Link
                    key={tab.id}
                    role="tab"
                    href={buildMediaHref({ tab: tab.id })}
                    aria-selected={active}
                    className={`inline-flex min-h-11 items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold transition-colors sm:text-sm ${
                      active
                        ? 'bg-[var(--brand-amber-bright)] text-[var(--brand-navy-deep)] shadow-sm'
                        : 'text-white/80 hover:bg-white/10 hover:text-white'
                    }`}
                  >
                    <Icon className="h-4 w-4" aria-hidden="true" />
                    <span>{tab.label}</span>
                    {tab.count > 0 ? (
                      <span
                        className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold ${
                          active
                            ? 'bg-[var(--brand-navy-deep)]/15 text-[var(--brand-navy-deep)]'
                            : 'bg-white/10 text-white/80'
                        }`}
                      >
                        {tab.count}
                      </span>
                    ) : null}
                  </Link>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      {/* Main Content Container */}
      <div className="mx-auto max-w-7xl px-4 pt-10 sm:px-5 sm:pt-12">
        {/* ================================================================== */}
        {/* TAB 1: HYBRID SERMONS & COLLECTIONS LIBRARY                        */}
        {/* ================================================================== */}
        {activeTab === 'sermons' ? (
          <div className="space-y-12">
            {hasLiveSermons ? (
              <>
                {/* Unified Debounced Live Search, Speaker, Gathering/Collection Filter & Sort Bar */}
                <form
                  onSubmit={handleSearchSubmit}
                  className="grid gap-3 rounded-2xl border border-[var(--border-subtle)] bg-white p-4 shadow-sm sm:grid-cols-2 lg:grid-cols-[1.5fr_1fr_1.15fr_1fr]"
                >
                  <div className="relative sm:col-span-2 lg:col-span-1">
                    {isNavigating ? (
                      <Loader2
                        className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 animate-spin text-[var(--brand-amber)]"
                        aria-hidden="true"
                      />
                    ) : (
                      <Search
                        className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-secondary)]"
                        aria-hidden="true"
                      />
                    )}
                    <input
                      type="text"
                      value={searchInput}
                      onChange={(e) => handleSearchChange(e.target.value)}
                      placeholder="Search by title, speaker, gathering, or topic…"
                      aria-label="Search sermons"
                      className="min-h-11 w-full rounded-xl border border-slate-300 bg-[var(--surface-ivory)] pl-10 pr-9 text-sm text-[var(--text-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand-navy)]"
                    />
                    {searchInput ? (
                      <button
                        type="button"
                        onClick={() => {
                          if (debounceTimerRef.current) clearTimeout(debounceTimerRef.current);
                          setSearchInput('');
                          navigateSermons({ q: '', page: 1 }, { replace: true });
                        }}
                        aria-label="Clear search"
                        className="absolute right-2.5 top-1/2 inline-flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded-full text-[var(--text-secondary)] hover:bg-slate-200/70 hover:text-[var(--brand-navy)]"
                      >
                        <X className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    ) : null}
                  </div>

                  <select
                    aria-label="Filter by speaker"
                    value={initialFilters.speaker}
                    onChange={(e) => navigateSermons({ speaker: e.target.value, page: 1 })}
                    className="min-h-11 rounded-xl border border-slate-300 bg-[var(--surface-ivory)] px-3.5 text-sm font-medium text-[var(--brand-navy)]"
                  >
                    <option value="">All Speakers</option>
                    {speakers.map((sp) => (
                      <option key={sp} value={sp}>
                        {sp}
                      </option>
                    ))}
                  </select>

                  <select
                    aria-label="Filter by gathering"
                    value={initialFilters.event}
                    onChange={(e) => navigateSermons({ event: e.target.value, page: 1 })}
                    className="min-h-11 rounded-xl border border-slate-300 bg-[var(--surface-ivory)] px-3.5 text-sm font-medium text-[var(--brand-navy)]"
                  >
                    <option value="">All Gatherings</option>
                    {eventsList.map((ev) => (
                      <option key={ev} value={ev}>
                        {ev}
                      </option>
                    ))}
                  </select>

                  <select
                    aria-label="Sort sermons"
                    value={initialFilters.sort}
                    onChange={(e) =>
                      navigateSermons({ sort: e.target.value as SermonSortKey, page: 1 })
                    }
                    className="min-h-11 rounded-xl border border-slate-300 bg-[var(--surface-ivory)] px-3.5 text-sm font-semibold text-[var(--brand-navy)]"
                  >
                    <option value="newest">Sort: Newest</option>
                    <option value="oldest">Sort: Oldest</option>
                    <option value="event">Sort: By Gathering (A–Z)</option>
                    <option value="most_played">Sort: Most Played</option>
                  </select>
                </form>

                {/* Featured Live Sermon (Page 1 Unfiltered) */}
                {featuredLiveSermon ? (
                  <article className="relative overflow-hidden rounded-[1.5rem] border border-[var(--brand-navy)]/15 bg-[var(--brand-navy)] text-[var(--surface-ivory)] shadow-[0_24px_54px_-24px_rgba(34,3,7,0.55)] lg:grid lg:grid-cols-[1.05fr_1fr]">
                    <div className="relative aspect-[16/10] w-full overflow-hidden bg-[var(--brand-navy-deep)] lg:aspect-auto lg:min-h-[340px]">
                      {featuredLiveSermon.coverImage?.publicId ? (
                        /* eslint-disable-next-line @next/next/no-img-element */
                        <img
                          src={buildCloudinaryImageUrl(
                            cloudName,
                            featuredLiveSermon.coverImage.publicId,
                            { width: 1100 },
                          )}
                          alt={featuredLiveSermon.coverImage.altText}
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <div className="flex h-full w-full items-center justify-center bg-[radial-gradient(circle_at_center,rgba(224,169,56,0.22),transparent_70%)]">
                          <Headphones className="h-16 w-16 text-[var(--brand-amber-bright)]/60" />
                        </div>
                      )}
                    </div>

                    <div className="flex flex-col justify-center space-y-4 p-6 sm:p-8 lg:p-10">
                      <div className="flex flex-wrap items-center gap-2 text-xs font-semibold">
                        <span className="rounded-full bg-[var(--brand-amber-bright)] px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-[var(--brand-navy-deep)]">
                          Featured Message
                        </span>
                        {featuredLiveSermon.eventLabel ? (
                          <span className="rounded-full border border-white/20 px-3 py-1 text-white/85">
                            {featuredLiveSermon.eventLabel}
                          </span>
                        ) : null}
                      </div>

                      <h2 className="font-serif text-2xl font-semibold text-white sm:text-3xl">
                        {featuredLiveSermon.title}
                      </h2>

                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-white/80">
                        <span className="inline-flex items-center gap-1.5 font-medium">
                          <User className="h-3.5 w-3.5 text-[var(--brand-amber-light)]" />
                          {featuredLiveSermon.speaker}
                        </span>
                        <span className="inline-flex items-center gap-1.5">
                          <Calendar className="h-3.5 w-3.5 text-[var(--brand-amber-light)]" />
                          {formatSermonDate(featuredLiveSermon.preachedAt)}
                        </span>
                        {featuredLiveSermon.durationSec ? (
                          <span className="font-mono text-[11px] text-[var(--brand-amber-light)]">
                            {formatPlayerTime(featuredLiveSermon.durationSec)}
                          </span>
                        ) : null}
                      </div>

                      {featuredLiveSermon.summary ? (
                        <p className="text-sm leading-relaxed text-white/80">
                          {featuredLiveSermon.summary}
                        </p>
                      ) : null}

                      <div className="flex flex-wrap items-center gap-3 pt-2">
                        {(() => {
                          const track = toPlayableTrack(featuredLiveSermon);
                          const isCurrent = activeTrack?.id === featuredLiveSermon.id;
                          return track ? (
                            <button
                              type="button"
                              onClick={() => playTrack(track)}
                              className="inline-flex min-h-11 items-center gap-2 rounded-full bg-[var(--brand-amber-bright)] px-5 py-2.5 text-sm font-bold text-[var(--brand-navy-deep)] transition-colors hover:bg-[var(--brand-amber-light)]"
                            >
                              {isCurrent && isPlaying ? (
                                <Pause className="h-4 w-4" aria-hidden="true" />
                              ) : (
                                <Play className="h-4 w-4" aria-hidden="true" />
                              )}
                              <span>{isCurrent && isPlaying ? 'Pause Audio' : 'Listen Now'}</span>
                            </button>
                          ) : null;
                        })()}

                        {featuredLiveSermon.allowDownload && featuredLiveSermon.audioDownloadUrl ? (
                          <a
                            href={featuredLiveSermon.audioDownloadUrl}
                            download
                            className="inline-flex min-h-11 items-center gap-2 rounded-full border border-white/25 bg-white/10 px-4 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-white/20"
                          >
                            <Download className="h-4 w-4" aria-hidden="true" />
                            <span>
                              Download Audio
                              {formatFileSize(featuredLiveSermon.audioSizeBytes)
                                ? ` · ${formatFileSize(featuredLiveSermon.audioSizeBytes)}`
                                : ''}
                            </span>
                          </a>
                        ) : null}

                        <Link
                          href={`/media/sermons/${encodeURIComponent(featuredLiveSermon.slug)}`}
                          className="inline-flex min-h-11 items-center gap-1.5 text-xs font-semibold text-[var(--brand-amber-light)] underline-offset-4 hover:underline"
                        >
                          <span>Notes &amp; Details</span>
                          <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                        </Link>
                      </div>
                    </div>
                  </article>
                ) : null}

                {/* Hybrid Event / Gathering Sermon Collections Shelf */}
                {isFirstUnfilteredPage && collections.length > 0 ? (
                  <section aria-labelledby="sermon-collections-heading" className="space-y-4">
                    <div className="flex flex-wrap items-end justify-between gap-3">
                      <div>
                        <p className="text-xs font-bold uppercase tracking-[0.18em] text-[var(--brand-amber)]">
                          Browse by Gathering
                        </p>
                        <h2
                          id="sermon-collections-heading"
                          className="mt-1 font-serif text-2xl font-semibold text-[var(--brand-navy)]"
                        >
                          Congress &amp; Summit Collections
                        </h2>
                      </div>
                      <p className="text-xs font-medium text-[var(--text-secondary)]">
                        Listen to complete gatherings in session order
                      </p>
                    </div>

                    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                      {collections.slice(0, 6).map((col) => {
                        const colCover = col.coverImage?.publicId
                          ? buildCloudinaryImageUrl(cloudName, col.coverImage.publicId, {
                              width: 640,
                            })
                          : null;
                        const totalDur = formatTotalDuration(col.totalDurationSec);

                        return (
                          <Link
                            key={col.slug}
                            href={`/media/collections/${encodeURIComponent(col.slug)}`}
                            className="group flex items-center gap-4 overflow-hidden rounded-2xl border border-[var(--border-subtle)] bg-white p-3.5 shadow-2xs transition-all hover:-translate-y-0.5 hover:border-[var(--brand-navy)]/35 hover:shadow-md"
                          >
                            <div className="relative h-20 w-20 shrink-0 overflow-hidden rounded-xl bg-[var(--brand-navy)]">
                              {colCover ? (
                                /* eslint-disable-next-line @next/next/no-img-element */
                                <img
                                  src={colCover}
                                  alt={col.coverImage?.altText || col.title}
                                  loading="lazy"
                                  className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                                />
                              ) : (
                                <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-[var(--brand-navy)] to-[var(--brand-navy-deep)]">
                                  <ListMusic className="h-7 w-7 text-[var(--brand-amber-bright)]/75" />
                                </div>
                              )}
                            </div>

                            <div className="min-w-0 flex-1">
                              <h3 className="line-clamp-2 font-serif text-base font-bold leading-snug text-[var(--brand-navy)] group-hover:text-[var(--brand-amber)]">
                                {col.title}
                              </h3>
                              {col.subtitle ? (
                                <p className="mt-0.5 truncate text-xs text-[var(--text-secondary)]">
                                  {col.subtitle}
                                </p>
                              ) : null}
                              <div className="mt-2 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[11px] font-semibold text-[var(--text-secondary)]">
                                <span className="inline-flex items-center gap-1 text-[var(--brand-navy)]">
                                  <Headphones className="h-3 w-3 text-[var(--brand-amber)]" />
                                  {col.sermonCount} {col.sermonCount === 1 ? 'Message' : 'Messages'}
                                </span>
                                {totalDur ? (
                                  <span className="inline-flex items-center gap-1">
                                    <Clock className="h-3 w-3" />
                                    {totalDur}
                                  </span>
                                ) : null}
                              </div>
                            </div>

                            <ArrowRight
                              className="h-4 w-4 shrink-0 text-[var(--text-secondary)] transition-transform group-hover:translate-x-0.5 group-hover:text-[var(--brand-navy)]"
                              aria-hidden="true"
                            />
                          </Link>
                        );
                      })}
                    </div>
                  </section>
                ) : null}

                {/* Paginated All Messages Grid */}
                <section aria-labelledby="all-messages-heading" className="space-y-5">
                  <div className="flex flex-wrap items-baseline justify-between gap-3 border-b border-[var(--border-subtle)] pb-3">
                    <h2
                      id="all-messages-heading"
                      className="font-serif text-2xl font-semibold text-[var(--brand-navy)]"
                    >
                      {hasActiveFilterOrCustomSort ? 'Matching Messages' : 'All Messages'}
                    </h2>
                    <div className="flex items-center gap-3 text-xs font-medium text-[var(--text-secondary)]">
                      <span>
                        {sermonsPagination.total}{' '}
                        {sermonsPagination.total === 1 ? 'message' : 'messages'}
                      </span>
                      {hasActiveFilterOrCustomSort ? (
                        <button
                          type="button"
                          onClick={() => {
                            setSearchInput('');
                            router.push('/media');
                          }}
                          className="font-bold text-[var(--brand-amber)] underline"
                        >
                          Clear filters
                        </button>
                      ) : null}
                    </div>
                  </div>

                  {catalogSermons.length === 0 && !featuredLiveSermon ? (
                    <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center">
                      <p className="font-semibold text-[var(--brand-navy)]">
                        No sermons match your filter.
                      </p>
                      <button
                        type="button"
                        onClick={() => {
                          setSearchInput('');
                          router.push('/media');
                        }}
                        className="mt-3 text-xs font-bold text-[var(--brand-amber)] underline"
                      >
                        Reset all filters
                      </button>
                    </div>
                  ) : catalogSermons.length > 0 ? (
                    <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
                      {catalogSermons.map((sermon) => {
                        const track = toPlayableTrack(sermon);
                        const isCurrent = activeTrack?.id === sermon.id;
                        const coverUrl = sermon.coverImage?.publicId
                          ? buildCloudinaryImageUrl(cloudName, sermon.coverImage.publicId, {
                              width: 680,
                            })
                          : null;
                        const sizeLabel = formatFileSize(sermon.audioSizeBytes);

                        return (
                          <article
                            key={sermon.id}
                            className={`group flex flex-col overflow-hidden rounded-2xl border bg-white shadow-sm transition-shadow hover:shadow-md ${
                              isCurrent
                                ? 'border-[var(--brand-amber-bright)] ring-2 ring-[var(--brand-amber-bright)]/30'
                                : 'border-[var(--border-subtle)]'
                            }`}
                          >
                            <div className="relative aspect-[16/10] w-full overflow-hidden bg-[var(--brand-navy)]">
                              {coverUrl ? (
                                /* eslint-disable-next-line @next/next/no-img-element */
                                <img
                                  src={coverUrl}
                                  alt={sermon.coverImage?.altText || sermon.title}
                                  loading="lazy"
                                  className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                                />
                              ) : (
                                <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-[var(--brand-navy)] to-[var(--brand-navy-deep)]">
                                  <Headphones className="h-10 w-10 text-[var(--brand-amber-bright)]/60" />
                                </div>
                              )}

                              {sermon.durationSec ? (
                                <span className="absolute bottom-3 right-3 rounded-full bg-black/70 px-2.5 py-1 font-mono text-[11px] font-semibold text-white backdrop-blur-sm">
                                  {formatPlayerTime(sermon.durationSec)}
                                </span>
                              ) : null}

                              {track ? (
                                <div className="absolute bottom-3 left-3">
                                  <ControlTooltip
                                    label={
                                      isCurrent && isPlaying ? 'Pause message' : 'Play message'
                                    }
                                    align="left"
                                  >
                                    <button
                                      type="button"
                                      onClick={() => playTrack(track)}
                                      aria-label={
                                        isCurrent && isPlaying
                                          ? `Pause ${sermon.title}`
                                          : `Play ${sermon.title}`
                                      }
                                      title={
                                        isCurrent && isPlaying ? 'Pause message' : 'Play message'
                                      }
                                      className="inline-flex h-11 w-11 items-center justify-center rounded-full bg-[var(--brand-amber-bright)] text-[var(--brand-navy-deep)] shadow-lg transition-transform hover:scale-105"
                                    >
                                      {isCurrent && isPlaying ? (
                                        <Pause className="h-5 w-5" aria-hidden="true" />
                                      ) : (
                                        <Play className="ml-0.5 h-5 w-5" aria-hidden="true" />
                                      )}
                                    </button>
                                  </ControlTooltip>
                                </div>
                              ) : null}
                            </div>

                            <div className="flex flex-1 flex-col p-5">
                              <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--brand-amber)]">
                                {sermon.eventLabel || sermon.seriesTitle || 'NaFFS Teaching'}
                              </p>
                              <h3 className="mt-1.5 font-serif text-lg font-bold leading-snug text-[var(--brand-navy)]">
                                <Link
                                  href={`/media/sermons/${encodeURIComponent(sermon.slug)}`}
                                  className="hover:underline"
                                >
                                  {sermon.title}
                                </Link>
                              </h3>

                              <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[var(--text-secondary)]">
                                <span className="font-semibold text-[var(--text-primary)]">
                                  {sermon.speaker}
                                </span>
                                <span>·</span>
                                <span>{formatSermonDate(sermon.preachedAt)}</span>
                              </div>

                              {sermon.summary ? (
                                <p className="mt-3 line-clamp-2 text-xs leading-relaxed text-[var(--text-secondary)]">
                                  {sermon.summary}
                                </p>
                              ) : null}

                              <div className="mt-auto flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-subtle)] pt-4 text-xs">
                                <Link
                                  href={`/media/sermons/${encodeURIComponent(sermon.slug)}`}
                                  className="inline-flex items-center gap-1 font-bold text-[var(--brand-navy)] hover:text-[var(--brand-amber)]"
                                >
                                  <span>Open Message</span>
                                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                                </Link>

                                {sermon.allowDownload && sermon.audioDownloadUrl ? (
                                  <a
                                    href={sermon.audioDownloadUrl}
                                    download
                                    className="inline-flex items-center gap-1 rounded-full border border-[var(--border-subtle)] bg-[var(--surface-ivory)] px-2.5 py-1 font-semibold text-[var(--brand-navy)] hover:bg-[var(--surface-muted)]"
                                  >
                                    <Download className="h-3.5 w-3.5" aria-hidden="true" />
                                    <span>{sizeLabel ?? 'Download'}</span>
                                  </a>
                                ) : null}
                              </div>
                            </div>
                          </article>
                        );
                      })}
                    </div>
                  ) : null}

                  <PaginationNav
                    pagination={sermonsPagination}
                    itemLabel="messages"
                    buildHref={(p) =>
                      buildMediaHref({
                        tab: 'sermons',
                        page: p,
                        q: initialFilters.q,
                        speaker: initialFilters.speaker,
                        event: initialFilters.event,
                        sort: initialFilters.sort,
                      })
                    }
                  />
                </section>
              </>
            ) : (
              /* Clean curated preview catalog until first MP3 is published via /admin/media */
              <div className="space-y-6">
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--brand-amber)]/30 bg-white px-5 py-4">
                  <p className="text-sm text-[var(--text-secondary)]">
                    Previewing selected sessions from{' '}
                    <strong className="text-[var(--brand-navy)]">
                      Global Students’ Congress ’25
                    </strong>
                    . Full audio recordings will be added here soon.
                  </p>
                </div>

                <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
                  {PLACEHOLDER_SERMON_MESSAGES.map((item) => (
                    <article
                      key={item.id}
                      className="flex flex-col overflow-hidden rounded-2xl border border-[var(--border-subtle)] bg-white shadow-sm"
                    >
                      <div className="relative aspect-[16/10] w-full overflow-hidden bg-[var(--brand-navy)]">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={item.coverImage.src}
                          alt={item.coverImage.alt}
                          loading="lazy"
                          style={{ objectPosition: item.coverImage.objectPosition }}
                          className="h-full w-full object-cover"
                        />
                        <span className="absolute right-3 top-3 rounded-full bg-black/65 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-white backdrop-blur-sm">
                          Coming Soon
                        </span>
                      </div>
                      <div className="flex flex-1 flex-col p-5">
                        <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--brand-amber)]">
                          {item.event}
                        </p>
                        <h3 className="mt-1.5 font-serif text-lg font-bold text-[var(--brand-navy)]">
                          {item.title}
                        </h3>
                        <p className="mt-1.5 text-xs text-[var(--text-secondary)]">
                          {item.speaker} · {item.dateLabel}
                        </p>
                        <p className="mt-3 text-xs leading-relaxed text-[var(--text-secondary)]">
                          {item.summary}
                        </p>
                      </div>
                    </article>
                  ))}
                </div>
              </div>
            )}
          </div>
        ) : null}

        {/* ================================================================== */}
        {/* TAB 2: PHOTO GALLERY ALBUMS (PAGINATED)                            */}
        {/* ================================================================== */}
        {activeTab === 'gallery' ? (
          <div className="space-y-8">
            {hasLiveAlbums ? (
              <>
                <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
                  {albums.map((album) => {
                    const coverUrl = album.coverImage?.publicId
                      ? buildCloudinaryImageUrl(cloudName, album.coverImage.publicId, {
                          width: 720,
                        })
                      : null;
                    return (
                      <Link
                        key={album.id}
                        href={`/media/albums/${encodeURIComponent(album.slug)}`}
                        className="group overflow-hidden rounded-2xl border border-[var(--border-subtle)] bg-white shadow-sm transition-all hover:-translate-y-0.5 hover:shadow-md"
                      >
                        <div className="relative aspect-[16/10] w-full overflow-hidden bg-[var(--brand-navy)]">
                          {coverUrl ? (
                            /* eslint-disable-next-line @next/next/no-img-element */
                            <img
                              src={coverUrl}
                              alt={album.coverImage?.altText || album.title}
                              loading="lazy"
                              className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.04]"
                            />
                          ) : (
                            <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-[var(--brand-navy)] to-[var(--brand-navy-deep)]">
                              <ImageIcon
                                className="h-10 w-10 text-[var(--brand-amber-bright)]/60"
                                aria-hidden="true"
                              />
                            </div>
                          )}
                          <span className="absolute bottom-3 right-3 rounded-full bg-black/70 px-3 py-1 text-xs font-semibold text-white backdrop-blur-sm">
                            {(album.sections?.length ?? 0) > 0
                              ? `${album.sections.length} ${album.sections.length === 1 ? 'Section' : 'Sections'} · `
                              : ''}
                            {album.photoCount} {album.photoCount === 1 ? 'Photo' : 'Photos'}
                          </span>
                        </div>
                        <div className="p-5">
                          <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--brand-amber)]">
                            {album.eventLabel || 'NaFFS Gallery'}
                          </p>
                          <h2 className="mt-1 font-serif text-xl font-bold text-[var(--brand-navy)] group-hover:text-[var(--brand-amber)]">
                            {album.title}
                          </h2>
                          {album.description ? (
                            <p className="mt-2 line-clamp-2 text-xs leading-relaxed text-[var(--text-secondary)]">
                              {album.description}
                            </p>
                          ) : null}
                        </div>
                      </Link>
                    );
                  })}
                </div>

                <PaginationNav
                  pagination={albumsPagination}
                  itemLabel="albums"
                  buildHref={(p) => buildMediaHref({ tab: 'gallery', page: p })}
                />
              </>
            ) : (
              <div className="space-y-5">
                <p className="rounded-2xl border border-[var(--border-subtle)] bg-white px-5 py-4 text-sm text-[var(--text-secondary)]">
                  Previewing moments from{' '}
                  <strong className="text-[var(--brand-navy)]">
                    Global Students’ Congress ’25
                  </strong>
                  . Full photo albums from our gatherings will be added here soon.
                </p>
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  {PLACEHOLDER_GALLERY_PHOTOS.map((photo) => (
                    <figure
                      key={photo.id}
                      className="overflow-hidden rounded-2xl border border-[var(--border-subtle)] bg-white shadow-sm"
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={photo.src}
                        alt={photo.alt}
                        loading="lazy"
                        style={{ objectPosition: photo.objectPosition }}
                        className="aspect-[4/3] w-full object-cover"
                      />
                      <figcaption className="p-4">
                        <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--brand-amber)]">
                          {photo.eventLabel}
                        </p>
                        <p className="mt-1 text-sm font-medium text-[var(--brand-navy)]">
                          {photo.caption}
                        </p>
                      </figcaption>
                    </figure>
                  ))}
                </div>
              </div>
            )}
          </div>
        ) : null}

        {/* ================================================================== */}
        {/* TAB 3: HIGHLIGHTS (PAGINATED)                                      */}
        {/* ================================================================== */}
        {activeTab === 'highlights' ? (
          <div className="space-y-8">
            {highlights.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-12 text-center">
                <Sparkles
                  className="mx-auto h-9 w-9 text-[var(--brand-amber)]"
                  aria-hidden="true"
                />
                <h2 className="mt-3 font-serif text-xl font-bold text-[var(--brand-navy)]">
                  Event Highlights Coming Soon
                </h2>
                <p className="mx-auto mt-2 max-w-md text-sm text-[var(--text-secondary)]">
                  Video recaps, worship spotlights, and memorable quotes from national and regional
                  fellowship gatherings will be curated here.
                </p>
              </div>
            ) : (
              <>
                <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
                  {highlights.map((hl) => {
                    const coverUrl = buildCloudinaryImageUrl(cloudName, hl.coverImage.publicId, {
                      width: 720,
                    });
                    return (
                      <article
                        key={hl.id}
                        className="flex flex-col overflow-hidden rounded-2xl border border-[var(--border-subtle)] bg-white shadow-sm"
                      >
                        <div className="relative aspect-[16/10] w-full overflow-hidden bg-[var(--brand-navy)]">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={coverUrl}
                            alt={hl.coverImage.altText}
                            loading="lazy"
                            className="h-full w-full object-cover"
                          />
                          <span className="absolute left-3 top-3 inline-flex items-center gap-1.5 rounded-full bg-black/70 px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-white backdrop-blur-sm">
                            {hl.kind === 'video_clip' ? (
                              <Video className="h-3.5 w-3.5 text-[var(--brand-amber-bright)]" />
                            ) : hl.kind === 'quote_recap' ? (
                              <Quote className="h-3.5 w-3.5 text-[var(--brand-amber-bright)]" />
                            ) : (
                              <Sparkles className="h-3.5 w-3.5 text-[var(--brand-amber-bright)]" />
                            )}
                            {hl.kind.replace('_', ' ')}
                          </span>
                        </div>

                        <div className="flex flex-1 flex-col p-5">
                          {hl.eventLabel ? (
                            <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--brand-amber)]">
                              {hl.eventLabel}
                            </p>
                          ) : null}
                          <h2 className="mt-1 font-serif text-lg font-bold text-[var(--brand-navy)]">
                            {hl.title}
                          </h2>
                          {hl.quoteText ? (
                            <blockquote className="mt-3 border-l-2 border-[var(--brand-amber-bright)] pl-3 text-sm italic text-[var(--text-secondary)]">
                              “{hl.quoteText}”
                            </blockquote>
                          ) : null}
                          {hl.videoEmbedUrl ? (
                            <a
                              href={hl.videoEmbedUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="mt-auto inline-flex items-center gap-1.5 pt-4 text-xs font-bold text-[var(--brand-navy)] hover:text-[var(--brand-amber)]"
                            >
                              <span>Watch Video Clip</span>
                              <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                            </a>
                          ) : hl.cta ? (
                            <Link
                              href={hl.cta.href}
                              className="mt-auto inline-flex items-center gap-1.5 pt-4 text-xs font-bold text-[var(--brand-navy)] hover:text-[var(--brand-amber)]"
                            >
                              <span>{hl.cta.label}</span>
                              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                            </Link>
                          ) : null}
                        </div>
                      </article>
                    );
                  })}
                </div>

                <PaginationNav
                  pagination={highlightsPagination}
                  itemLabel="highlights"
                  buildHref={(p) => buildMediaHref({ tab: 'highlights', page: p })}
                />
              </>
            )}
          </div>
        ) : null}
      </div>
    </div>
  );
}
