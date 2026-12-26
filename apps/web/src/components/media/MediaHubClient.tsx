'use client';

import {
  ArrowRight,
  Calendar,
  Download,
  ExternalLink,
  Headphones,
  Image as ImageIcon,
  Pause,
  Play,
  Quote,
  Search,
  Sparkles,
  User,
  Video,
} from 'lucide-react';
import Link from 'next/link';
import { useMemo, useState } from 'react';
import { buildCloudinaryImageUrl } from '@naffs/shared';
import { PLACEHOLDER_GALLERY_PHOTOS } from '@/lib/galleryCatalog';
import { PLACEHOLDER_SERMON_MESSAGES } from '@/lib/mediaCatalog';
import type {
  PublicAlbumItem,
  PublicHighlightItem,
  PublicSermonItem,
} from '@/lib/publicApi';
import { useAudioPlayer, type PlayableAudioTrack } from './AudioPlayerContext';
import { ControlTooltip } from './ControlTooltip';
import { formatPlayerTime } from './StickyAudioPlayerBar';

type MediaTab = 'sermons' | 'gallery' | 'highlights';
type SermonSortKey = 'newest' | 'oldest' | 'event' | 'series' | 'most_played';

interface MediaHubClientProps {
  initialTab?: MediaTab;
  sermons: PublicSermonItem[];
  speakers: string[];
  eventsList?: string[];
  seriesList: string[];
  albums: PublicAlbumItem[];
  highlights: PublicHighlightItem[];
}

function formatFileSize(bytes: number | null | undefined): string | null {
  if (!bytes || bytes <= 0) return null;
  const mb = bytes / (1024 * 1024);
  if (mb >= 1) return `${mb.toFixed(1)} MB`;
  return `${Math.round(bytes / 1024)} KB`;
}

function formatSermonDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleDateString('en-NG', { month: 'short', year: 'numeric' });
}

export function MediaHubClient({
  initialTab = 'sermons',
  sermons,
  speakers,
  eventsList = [],
  seriesList,
  albums,
  highlights,
}: MediaHubClientProps) {
  const [activeTab, setActiveTab] = useState<MediaTab>(initialTab);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedSpeaker, setSelectedSpeaker] = useState('');
  const [selectedEvent, setSelectedEvent] = useState('');
  const [selectedSeries, setSelectedSeries] = useState('');
  const [sortBy, setSortBy] = useState<SermonSortKey>('newest');

  const { activeTrack, isPlaying, playTrack } = useAudioPlayer();
  const cloudName = process.env.NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME;

  const hasLiveSermons = sermons.length > 0;
  const hasLiveAlbums = albums.length > 0;

  const derivedEvents = useMemo(() => {
    if (eventsList.length > 0) return eventsList;
    return Array.from(new Set(sermons.map((s) => s.eventLabel).filter(Boolean) as string[])).sort(
      (a, b) => a.localeCompare(b),
    );
  }, [eventsList, sermons]);

  const hasActiveFilterOrCustomSort =
    Boolean(searchQuery.trim()) ||
    Boolean(selectedSpeaker) ||
    Boolean(selectedEvent) ||
    Boolean(selectedSeries) ||
    sortBy !== 'newest';

  const filteredSermons = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const matched = sermons.filter((s) => {
      if (selectedSpeaker && s.speaker.toLowerCase() !== selectedSpeaker.toLowerCase()) {
        return false;
      }
      if (selectedEvent && (s.eventLabel ?? '').toLowerCase() !== selectedEvent.toLowerCase()) {
        return false;
      }
      if (selectedSeries && (s.seriesTitle ?? '').toLowerCase() !== selectedSeries.toLowerCase()) {
        return false;
      }
      if (!q) return true;
      return (
        s.title.toLowerCase().includes(q) ||
        s.speaker.toLowerCase().includes(q) ||
        (s.eventLabel ?? '').toLowerCase().includes(q) ||
        (s.seriesTitle ?? '').toLowerCase().includes(q) ||
        (s.summary ?? '').toLowerCase().includes(q) ||
        s.tags.some((t) => t.toLowerCase().includes(q))
      );
    });

    return [...matched].sort((a, b) => {
      const timeA = new Date(a.preachedAt).getTime() || 0;
      const timeB = new Date(b.preachedAt).getTime() || 0;
      switch (sortBy) {
        case 'oldest':
          return timeA - timeB;
        case 'event': {
          const evA = (a.eventLabel || 'zzzz').toLowerCase();
          const evB = (b.eventLabel || 'zzzz').toLowerCase();
          return evA.localeCompare(evB) || timeB - timeA;
        }
        case 'series': {
          const srA = (a.seriesTitle || 'zzzz').toLowerCase();
          const srB = (b.seriesTitle || 'zzzz').toLowerCase();
          return srA.localeCompare(srB) || timeB - timeA;
        }
        case 'most_played':
          return (b.playCount ?? 0) - (a.playCount ?? 0) || timeB - timeA;
        case 'newest':
        default:
          return timeB - timeA;
      }
    });
  }, [searchQuery, selectedEvent, selectedSeries, selectedSpeaker, sermons, sortBy]);

  const featuredLiveSermon = useMemo(() => {
    if (!hasLiveSermons || hasActiveFilterOrCustomSort) return null;
    return sermons.find((s) => s.featured) ?? sermons[0] ?? null;
  }, [hasActiveFilterOrCustomSort, hasLiveSermons, sermons]);

  const catalogSermons = useMemo(() => {
    if (!featuredLiveSermon) return filteredSermons;
    return filteredSermons.filter((s) => s.id !== featuredLiveSermon.id);
  }, [featuredLiveSermon, filteredSermons]);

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
                Stream congress teachings on demand with data-friendly lazy loading and instant
                seeking, download messages for offline listening on campus, and relive moments from
                across Nigerian fellowships.
              </p>
            </div>

            {/* Tab Switcher */}
            <div
              role="tablist"
              aria-label="Browse Media Hub"
              className="inline-flex flex-wrap gap-2 rounded-2xl border border-white/15 bg-white/5 p-1.5 backdrop-blur-sm"
            >
              {(
                [
                  {
                    id: 'sermons',
                    label: 'Sermons & Audio',
                    count: hasLiveSermons ? sermons.length : PLACEHOLDER_SERMON_MESSAGES.length,
                    icon: Headphones,
                  },
                  {
                    id: 'gallery',
                    label: 'Photo Gallery',
                    count: hasLiveAlbums ? albums.length : PLACEHOLDER_GALLERY_PHOTOS.length,
                    icon: ImageIcon,
                  },
                  {
                    id: 'highlights',
                    label: 'Highlights',
                    count: highlights.length,
                    icon: Sparkles,
                  },
                ] as const
              ).map((tab) => {
                const Icon = tab.icon;
                const active = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    role="tab"
                    type="button"
                    aria-selected={active}
                    onClick={() => setActiveTab(tab.id)}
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
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      {/* Main Content Container */}
      <div className="mx-auto max-w-7xl px-4 pt-10 sm:px-5 sm:pt-12">
        {/* ================================================================== */}
        {/* TAB 1: SERMONS & AUDIO LIBRARY                                     */}
        {/* ================================================================== */}
        {activeTab === 'sermons' ? (
          <div className="space-y-10">
            {hasLiveSermons ? (
              <>
                {/* Search, Faceted Filters (Speaker, Event, Series) & Sort */}
                <div className="grid gap-3 rounded-2xl border border-[var(--border-subtle)] bg-white p-4 shadow-sm sm:grid-cols-2 lg:grid-cols-[1.5fr_1fr_1fr_1fr_1fr]">
                  <div className="relative sm:col-span-2 lg:col-span-1">
                    <Search
                      className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-secondary)]"
                      aria-hidden="true"
                    />
                    <input
                      type="search"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Search by title, speaker, event, or topic…"
                      aria-label="Search sermons"
                      className="min-h-11 w-full rounded-xl border border-slate-300 bg-[var(--surface-ivory)] pl-10 pr-3.5 text-sm text-[var(--text-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand-navy)]"
                    />
                  </div>

                  <select
                    aria-label="Filter by speaker"
                    value={selectedSpeaker}
                    onChange={(e) => setSelectedSpeaker(e.target.value)}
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
                    aria-label="Filter by event"
                    value={selectedEvent}
                    onChange={(e) => setSelectedEvent(e.target.value)}
                    className="min-h-11 rounded-xl border border-slate-300 bg-[var(--surface-ivory)] px-3.5 text-sm font-medium text-[var(--brand-navy)]"
                  >
                    <option value="">All Events</option>
                    {derivedEvents.map((ev) => (
                      <option key={ev} value={ev}>
                        {ev}
                      </option>
                    ))}
                  </select>

                  <select
                    aria-label="Filter by series"
                    value={selectedSeries}
                    onChange={(e) => setSelectedSeries(e.target.value)}
                    className="min-h-11 rounded-xl border border-slate-300 bg-[var(--surface-ivory)] px-3.5 text-sm font-medium text-[var(--brand-navy)]"
                  >
                    <option value="">All Series</option>
                    {seriesList.map((sr) => (
                      <option key={sr} value={sr}>
                        {sr}
                      </option>
                    ))}
                  </select>

                  <select
                    aria-label="Sort sermons"
                    value={sortBy}
                    onChange={(e) => setSortBy(e.target.value as SermonSortKey)}
                    className="min-h-11 rounded-xl border border-slate-300 bg-[var(--surface-ivory)] px-3.5 text-sm font-semibold text-[var(--brand-navy)]"
                  >
                    <option value="newest">Sort: Newest</option>
                    <option value="oldest">Sort: Oldest</option>
                    <option value="event">Sort: By Event (A–Z)</option>
                    <option value="series">Sort: By Series (A–Z)</option>
                    <option value="most_played">Sort: Most Played</option>
                  </select>
                </div>

                {/* Featured Live Sermon */}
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
                              Download MP3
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

                {/* Sermon Catalog Grid */}
                {catalogSermons.length === 0 && !featuredLiveSermon ? (
                  <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center">
                    <p className="font-semibold text-[var(--brand-navy)]">
                      No sermons match your filter.
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        setSearchQuery('');
                        setSelectedSpeaker('');
                        setSelectedEvent('');
                        setSelectedSeries('');
                        setSortBy('newest');
                      }}
                      className="mt-3 text-xs font-bold text-[var(--brand-amber)] underline"
                    >
                      Clear filters
                    </button>
                  </div>
                ) : (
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
                                  label={isCurrent && isPlaying ? 'Pause message' : 'Play message'}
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
                                    title={isCurrent && isPlaying ? 'Pause message' : 'Play message'}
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
                                  <span>{sizeLabel ?? 'MP3'}</span>
                                </a>
                              ) : null}
                            </div>
                          </div>
                        </article>
                      );
                    })}
                  </div>
                )}
              </>
            ) : (
              /* Clean curated preview catalog until first MP3 is published via /admin/media */
              <div className="space-y-6">
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--brand-amber)]/30 bg-white px-5 py-4">
                  <p className="text-sm text-[var(--text-secondary)]">
                    Showing curated <strong className="text-[var(--brand-navy)]">Global Students’ Congress ’25</strong>{' '}
                    message previews. Full MP3 recordings published by the NaFFS Media Unit will appear
                    here automatically with instant streaming and optional downloads.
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
                          Audio Uploading Soon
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
        {/* TAB 2: PHOTO GALLERY ALBUMS                                        */}
        {/* ================================================================== */}
        {activeTab === 'gallery' ? (
          <div className="space-y-8">
            {hasLiveAlbums ? (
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
            ) : (
              <div className="space-y-5">
                <p className="rounded-2xl border border-[var(--border-subtle)] bg-white px-5 py-4 text-sm text-[var(--text-secondary)]">
                  Previewing selected photography from{' '}
                  <strong className="text-[var(--brand-navy)]">Global Students’ Congress ’25</strong>.
                  Full multi-photo albums published via NaFFS Admin will appear here automatically.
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
        {/* TAB 3: HIGHLIGHTS                                                  */}
        {/* ================================================================== */}
        {activeTab === 'highlights' ? (
          <div>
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
            )}
          </div>
        ) : null}
      </div>
    </div>
  );
}
