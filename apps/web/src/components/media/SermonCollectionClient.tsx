'use client';

import {
  ArrowLeft,
  ArrowRight,
  Calendar,
  Clock,
  Download,
  Headphones,
  ListMusic,
  Pause,
  Play,
  User,
} from 'lucide-react';
import Link from 'next/link';
import { buildCloudinaryImageUrl } from '@naffs/shared';
import type { PublicSermonCollectionItem, PublicSermonItem } from '@/lib/publicApi';
import { useAudioPlayer, type PlayableAudioTrack } from './AudioPlayerContext';
import { ControlTooltip } from './ControlTooltip';
import { formatPlayerTime } from './StickyAudioPlayerBar';

function formatTotalDuration(totalSec: number): string {
  if (!totalSec || totalSec <= 0) return '';
  const hrs = Math.floor(totalSec / 3600);
  const mins = Math.round((totalSec % 3600) / 60);
  if (hrs > 0) return `${hrs}h ${mins}m`;
  return `${mins} min`;
}

function formatFileSize(bytes: number | null | undefined): string | null {
  if (!bytes || bytes <= 0) return null;
  const mb = bytes / (1024 * 1024);
  if (mb >= 1) return `${mb.toFixed(1)} MB`;
  return `${Math.round(bytes / 1024)} KB`;
}

export function SermonCollectionClient({
  collection,
  sermons,
}: {
  collection: PublicSermonCollectionItem;
  sermons: PublicSermonItem[];
}) {
  const { activeTrack, isPlaying, playTrack } = useAudioPlayer();
  const cloudName = process.env.NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME;

  const coverUrl = collection.coverImage?.publicId
    ? buildCloudinaryImageUrl(cloudName, collection.coverImage.publicId, { width: 1000 })
    : null;

  function toTrack(s: PublicSermonItem): PlayableAudioTrack | null {
    if (!s.hasAudio || !s.audioStreamUrl) return null;
    const sCover = s.coverImage?.publicId
      ? buildCloudinaryImageUrl(cloudName, s.coverImage.publicId, { width: 480 })
      : coverUrl;
    return {
      id: s.id,
      slug: s.slug,
      title: s.title,
      speaker: s.speaker,
      eventLabel: s.eventLabel || collection.title,
      coverUrl: sCover,
      streamUrl: s.audioStreamUrl,
      downloadUrl: s.allowDownload ? s.audioDownloadUrl : null,
      durationSec: s.durationSec,
      sizeBytes: s.audioSizeBytes,
    };
  }

  const firstPlayable = sermons.map(toTrack).find(Boolean) ?? null;
  const totalDurationLabel = formatTotalDuration(collection.totalDurationSec);

  return (
    <div className={activeTrack ? 'pb-36' : 'pb-20'}>
      {/* Dark Oxblood Album Header */}
      <section className="relative overflow-hidden bg-[var(--brand-navy)] pb-14 pt-28 text-[var(--surface-ivory)] sm:pt-32">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-72 bg-[radial-gradient(ellipse_62%_50%_at_50%_0%,rgb(var(--brand-glow-rgb)/0.16),transparent_72%)]"
        />
        <div className="relative mx-auto max-w-5xl px-4 sm:px-5">
          <Link
            href="/media"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--brand-amber-light)] hover:underline"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Back to Media Hub</span>
          </Link>

          <div className="mt-6 grid gap-8 md:grid-cols-[260px_1fr] md:items-end">
            <div className="relative aspect-[4/3] w-full overflow-hidden rounded-2xl border border-white/15 bg-[var(--brand-navy-deep)] shadow-2xl md:aspect-square">
              {coverUrl ? (
                /* eslint-disable-next-line @next/next/no-img-element */
                <img
                  src={coverUrl}
                  alt={collection.coverImage?.altText || collection.title}
                  className="h-full w-full object-cover"
                />
              ) : (
                <div className="flex h-full w-full items-center justify-center bg-[radial-gradient(circle_at_center,rgba(224,169,56,0.22),transparent_70%)]">
                  <ListMusic className="h-14 w-14 text-[var(--brand-amber-bright)]/70" />
                </div>
              )}
            </div>

            <div className="space-y-4">
              <p className="text-xs font-bold uppercase tracking-[0.2em] text-[var(--brand-amber-light)]">
                Gathering Messages
              </p>
              <h1 className="font-serif text-3xl font-semibold tracking-tight text-white sm:text-4xl lg:text-[2.6rem] lg:leading-[1.08]">
                {collection.title}
              </h1>
              {collection.subtitle ? (
                <p className="text-base font-medium text-white/80">{collection.subtitle}</p>
              ) : null}

              <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-white/80">
                <span className="inline-flex items-center gap-1.5 font-semibold text-white">
                  <Headphones className="h-3.5 w-3.5 text-[var(--brand-amber-bright)]" />
                  {collection.sermonCount}{' '}
                  {collection.sermonCount === 1 ? 'Message' : 'Messages'}
                </span>
                {totalDurationLabel ? (
                  <span className="inline-flex items-center gap-1.5">
                    <Clock className="h-3.5 w-3.5 text-[var(--brand-amber-bright)]" />
                    {totalDurationLabel}
                  </span>
                ) : null}
                {collection.speakers.length > 0 ? (
                  <span className="inline-flex items-center gap-1.5">
                    <User className="h-3.5 w-3.5 text-[var(--brand-amber-bright)]" />
                    {collection.speakers.slice(0, 3).join(', ')}
                    {collection.speakers.length > 3 ? ` +${collection.speakers.length - 3} more` : ''}
                  </span>
                ) : null}
              </div>

              {firstPlayable ? (
                <div className="pt-2">
                  <button
                    type="button"
                    onClick={() => playTrack(firstPlayable)}
                    className="inline-flex min-h-11 items-center gap-2 rounded-full bg-[var(--brand-amber-bright)] px-6 py-2.5 text-sm font-bold text-[var(--brand-navy-deep)] shadow-md transition-colors hover:bg-[var(--brand-amber-light)]"
                  >
                    {activeTrack?.id === firstPlayable.id && isPlaying ? (
                      <Pause className="h-4 w-4" aria-hidden="true" />
                    ) : (
                      <Play className="h-4 w-4" aria-hidden="true" />
                    )}
                    <span>
                      {activeTrack?.id === firstPlayable.id && isPlaying
                        ? 'Pause Session 1'
                        : 'Play from Session 1'}
                    </span>
                  </button>
                </div>
              ) : null}
            </div>
          </div>
        </div>
      </section>

      {/* Chronological Tracklist */}
      <div className="mx-auto max-w-5xl px-4 pt-10 sm:px-5">
        <div className="mb-5 flex items-baseline justify-between gap-3 border-b border-[var(--border-subtle)] pb-3">
          <h2 className="font-serif text-xl font-semibold text-[var(--brand-navy)] sm:text-2xl">
            Sessions &amp; Messages
          </h2>
          <span className="text-xs font-semibold text-[var(--text-secondary)]">
            Ordered chronologically
          </span>
        </div>

        <ol className="space-y-3">
          {sermons.map((sermon, idx) => {
            const track = toTrack(sermon);
            const isCurrent = activeTrack?.id === sermon.id;
            const sizeLabel = formatFileSize(sermon.audioSizeBytes);

            return (
              <li
                key={sermon.id}
                className={`flex flex-col gap-4 rounded-2xl border bg-white p-4 shadow-2xs transition-all sm:flex-row sm:items-center sm:justify-between sm:p-5 ${
                  isCurrent
                    ? 'border-[var(--brand-amber-bright)] ring-2 ring-[var(--brand-amber-bright)]/30'
                    : 'border-[var(--border-subtle)] hover:border-[var(--brand-navy)]/30'
                }`}
              >
                <div className="flex min-w-0 items-start gap-3.5 sm:items-center">
                  <span className="mt-1 w-7 shrink-0 font-mono text-xs font-bold text-[var(--text-secondary)] sm:mt-0">
                    {String(idx + 1).padStart(2, '0')}
                  </span>

                  {track ? (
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
                        className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[var(--brand-navy)] text-white shadow-xs transition-transform hover:scale-105 hover:bg-[var(--brand-navy-deep)]"
                      >
                        {isCurrent && isPlaying ? (
                          <Pause className="h-4 w-4 text-[var(--brand-amber-bright)]" />
                        ) : (
                          <Play className="ml-0.5 h-4 w-4 text-[var(--brand-amber-bright)]" />
                        )}
                      </button>
                    </ControlTooltip>
                  ) : (
                    <span className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[var(--surface-muted)] text-[var(--text-secondary)]">
                      <Headphones className="h-4 w-4" aria-hidden="true" />
                    </span>
                  )}

                  <div className="min-w-0">
                    <Link
                      href={`/media/sermons/${encodeURIComponent(sermon.slug)}`}
                      className="block font-serif text-base font-bold text-[var(--brand-navy)] hover:text-[var(--brand-amber)] sm:text-lg"
                    >
                      {sermon.title}
                    </Link>
                    <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[var(--text-secondary)]">
                      <span className="font-semibold text-[var(--text-primary)]">
                        {sermon.speaker}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Calendar className="h-3 w-3" aria-hidden="true" />
                        {new Date(sermon.preachedAt).toLocaleDateString('en-NG', {
                          day: 'numeric',
                          month: 'short',
                          year: 'numeric',
                        })}
                      </span>
                      {sermon.durationSec ? (
                        <span className="font-mono font-semibold text-[var(--brand-navy)]">
                          {formatPlayerTime(sermon.durationSec)}
                        </span>
                      ) : null}
                    </div>
                  </div>
                </div>

                <div className="flex shrink-0 flex-wrap items-center gap-2 pl-10 sm:pl-0">
                  {sermon.allowDownload && sermon.audioDownloadUrl ? (
                    <a
                      href={sermon.audioDownloadUrl}
                      download
                      className="inline-flex min-h-9 items-center gap-1.5 rounded-full border border-[var(--border-subtle)] bg-[var(--surface-ivory)] px-3 py-1.5 text-xs font-semibold text-[var(--brand-navy)] hover:bg-[var(--surface-muted)]"
                    >
                      <Download className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>{sizeLabel ?? 'Download'}</span>
                    </a>
                  ) : null}

                  <Link
                    href={`/media/sermons/${encodeURIComponent(sermon.slug)}`}
                    className="inline-flex min-h-9 items-center gap-1 rounded-full border border-[var(--border-subtle)] bg-white px-3 py-1.5 text-xs font-bold text-[var(--brand-navy)] hover:bg-[var(--surface-muted)]"
                  >
                    <span>Notes</span>
                    <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </Link>
                </div>
              </li>
            );
          })}
        </ol>
      </div>
    </div>
  );
}
