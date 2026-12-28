'use client';

import {
  ArrowLeft,
  ArrowRight,
  Calendar,
  Download,
  ExternalLink,
  Headphones,
  Images,
  Loader2,
  Pause,
  Play,
  RotateCcw,
  RotateCw,
  Tag,
  User,
  Volume2,
  VolumeX,
} from 'lucide-react';
import Link from 'next/link';
import { useRef, useState } from 'react';
import { buildCloudinaryImageUrl } from '@naffs/shared';
import type { PublicSermonItem } from '@/lib/publicApi';
import { TipTapRenderer } from '@/components/public/TipTapRenderer';
import { ControlTooltip } from './ControlTooltip';
import { formatPlayerTime } from './StickyAudioPlayerBar';

const SPEEDS = [1, 1.25, 1.5, 2] as const;

function formatBytes(bytes: number | null | undefined): string | null {
  if (!bytes || bytes <= 0) return null;
  const mb = bytes / (1024 * 1024);
  if (mb >= 1) return `${mb.toFixed(1)} MB`;
  return `${Math.round(bytes / 1024)} KB`;
}

function formatShortDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleDateString('en-NG', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

export function SermonDetailClient({
  sermon,
  relatedSermons = [],
}: {
  sermon: PublicSermonItem;
  relatedSermons?: PublicSermonItem[];
}) {
  // Strictly lazy inline player: audio src is attached ONLY when the listener clicks Play
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [hasLoadedSource, setHasLoadedSource] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isBuffering, setIsBuffering] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(sermon.durationSec ?? 0);
  const [bufferedEnd, setBufferedEnd] = useState(0);
  const [playbackRate, setPlaybackRate] = useState<number>(1);
  const [muted, setMuted] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const cloudName = process.env.NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME;
  const coverUrl = sermon.coverImage?.publicId
    ? buildCloudinaryImageUrl(cloudName, sermon.coverImage.publicId, { width: 1200 })
    : null;
  const sizeLabel = formatBytes(sermon.audioSizeBytes);

  function ensureLoadedAndPlay() {
    const audio = audioRef.current;
    if (!audio || !sermon.audioStreamUrl) return;

    if (!hasLoadedSource) {
      setHasLoadedSource(true);
      setIsBuffering(true);
      setError(null);
      audio.src = sermon.audioStreamUrl;
      audio.playbackRate = playbackRate;
      audio.muted = muted;
      audio.load();
    }

    if (audio.paused) {
      setError(null);
      void audio.play().catch(() => {
        setIsBuffering(false);
        setError('Unable to play this message right now. Please try again.');
      });
    } else {
      audio.pause();
    }
  }

  function seekTo(seconds: number) {
    const audio = audioRef.current;
    if (!audio || !hasLoadedSource) return;
    const maxDur = Number.isFinite(audio.duration) && audio.duration > 0 ? audio.duration : duration;
    const clamped = Math.max(0, Math.min(seconds, maxDur || seconds));
    audio.currentTime = clamped;
    setCurrentTime(clamped);
  }

  function skipBy(delta: number) {
    const audio = audioRef.current;
    if (!audio || !hasLoadedSource) return;
    seekTo((audio.currentTime || 0) + delta);
  }

  function cycleSpeed() {
    setPlaybackRate((prev) => {
      const idx = SPEEDS.indexOf(prev as (typeof SPEEDS)[number]);
      const next = SPEEDS[(idx + 1) % SPEEDS.length] ?? 1;
      if (audioRef.current) audioRef.current.playbackRate = next;
      return next;
    });
  }

  function toggleMute() {
    setMuted((prev) => {
      const next = !prev;
      if (audioRef.current) audioRef.current.muted = next;
      return next;
    });
  }

  const playedPct = duration > 0 ? Math.min(100, (currentTime / duration) * 100) : 0;
  const bufferedPct = duration > 0 ? Math.min(100, (bufferedEnd / duration) * 100) : 0;

  const hasVideo = Boolean(sermon.videoEmbedUrl?.trim());
  const hasStudyNotes = Boolean(sermon.studyNotes?.content && sermon.studyNotes.content.length > 0);
  const hasTranscript = Boolean(sermon.transcript?.trim());
  const hasTags = sermon.tags.length > 0;
  const hasAdditionalContent = hasVideo || hasStudyNotes || hasTranscript || hasTags;

  const relatedHeading = (() => {
    if (relatedSermons.length === 0) return 'Continue Exploring';
    const norm = (value: string | null | undefined) => value?.trim().toLowerCase() ?? '';
    if (
      sermon.seriesTitle &&
      relatedSermons.every((item) => norm(item.seriesTitle) === norm(sermon.seriesTitle))
    ) {
      return `More from ${sermon.seriesTitle}`;
    }
    if (
      sermon.eventLabel &&
      relatedSermons.every((item) => norm(item.eventLabel) === norm(sermon.eventLabel))
    ) {
      return `More from ${sermon.eventLabel}`;
    }
    return 'More Messages';
  })();

  return (
    <div>
      {/* Editorial Hero Header */}
      <section className="naffs-dark-band relative overflow-clip bg-[var(--brand-navy)] pb-14 pt-28 text-[var(--surface-ivory)] sm:pt-32">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-72 bg-[radial-gradient(ellipse_62%_50%_at_50%_0%,rgb(var(--brand-glow-rgb)/0.16),transparent_72%)]"
        />
        <div className="relative mx-auto w-full max-w-5xl px-4 sm:px-5">
          <Link
            href="/media"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--brand-amber-light)] hover:underline"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Back to Media Hub</span>
          </Link>

          <div className="mt-6 grid gap-8 lg:grid-cols-[1.2fr_0.8fr] lg:items-center">
            <div className="space-y-4">
              <div className="flex flex-wrap items-center gap-2 text-xs font-bold uppercase tracking-wider text-[var(--brand-amber-light)]">
                {sermon.eventLabel ? <span>{sermon.eventLabel}</span> : null}
                {sermon.seriesTitle ? (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>{sermon.seriesTitle}</span>
                  </>
                ) : null}
              </div>

              <h1 className="font-serif text-3xl font-semibold tracking-tight text-white sm:text-4xl lg:text-[2.6rem] lg:leading-[1.1]">
                {sermon.title}
              </h1>

              <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm text-white/85">
                <span className="inline-flex items-center gap-1.5 font-semibold">
                  <User className="h-4 w-4 text-[var(--brand-amber-bright)]" aria-hidden="true" />
                  {sermon.speaker}
                </span>
                <span className="inline-flex items-center gap-1.5 text-white/75">
                  <Calendar className="h-4 w-4 text-[var(--brand-amber-bright)]" aria-hidden="true" />
                  {new Date(sermon.preachedAt).toLocaleDateString('en-NG', {
                    day: 'numeric',
                    month: 'long',
                    year: 'numeric',
                  })}
                </span>
              </div>

              {sermon.summary ? (
                <p className="text-sm leading-relaxed text-white/80 sm:text-base">
                  {sermon.summary}
                </p>
              ) : null}
            </div>

            {coverUrl ? (
              <div className="overflow-hidden rounded-2xl border border-white/15 bg-[var(--brand-navy-deep)] shadow-2xl">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={coverUrl}
                  alt={sermon.coverImage?.altText || sermon.title}
                  className="aspect-[16/10] w-full object-cover"
                />
              </div>
            ) : null}
          </div>

          {/* Custom Inline Lazy Audio Player Card */}
          {sermon.hasAudio && sermon.audioStreamUrl ? (
            <div className="mt-8 rounded-2xl border border-[var(--brand-amber-bright)]/30 bg-[var(--brand-navy-deep)]/90 p-5 shadow-xl sm:p-6">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div className="flex items-center gap-3">
                  <ControlTooltip label={isPlaying ? 'Pause' : 'Play'} align="left">
                    <button
                      type="button"
                      onClick={ensureLoadedAndPlay}
                      aria-label={isPlaying ? 'Pause sermon' : 'Play sermon'}
                      title={isPlaying ? 'Pause sermon' : 'Play sermon'}
                      className="inline-flex h-13 w-13 items-center justify-center rounded-full bg-[var(--brand-amber-bright)] text-[var(--brand-navy-deep)] shadow-md transition-transform hover:scale-105"
                    >
                      {isBuffering ? (
                        <Loader2 className="h-6 w-6 animate-spin" aria-hidden="true" />
                      ) : isPlaying ? (
                        <Pause className="h-6 w-6" aria-hidden="true" />
                      ) : (
                        <Play className="ml-0.5 h-6 w-6" aria-hidden="true" />
                      )}
                    </button>
                  </ControlTooltip>

                  <div>
                    <p className="text-xs font-bold uppercase tracking-wider text-[var(--brand-amber-light)]">
                      {isBuffering ? 'Buffering…' : isPlaying ? 'Now Playing' : 'Audio Message'}
                    </p>
                    <p className="text-sm font-semibold text-white">
                      {duration > 0 ? formatPlayerTime(duration) : 'Full Message'}
                      {sizeLabel ? ` · ${sizeLabel}` : ''}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <ControlTooltip label="Rewind 15s">
                    <button
                      type="button"
                      disabled={!hasLoadedSource}
                      onClick={() => skipBy(-15)}
                      aria-label="Rewind 15 seconds"
                      title="Rewind 15 seconds"
                      className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-white/15 text-white/85 hover:bg-white/10 disabled:opacity-40"
                    >
                      <RotateCcw className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </ControlTooltip>
                  <ControlTooltip label="Forward 15s">
                    <button
                      type="button"
                      disabled={!hasLoadedSource}
                      onClick={() => skipBy(15)}
                      aria-label="Skip forward 15 seconds"
                      title="Skip forward 15 seconds"
                      className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-white/15 text-white/85 hover:bg-white/10 disabled:opacity-40"
                    >
                      <RotateCw className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </ControlTooltip>
                  <ControlTooltip label={`Speed ${playbackRate}× — click to cycle`}>
                    <button
                      type="button"
                      onClick={cycleSpeed}
                      aria-label={`Playback speed ${playbackRate}x`}
                      title={`Playback speed ${playbackRate}×`}
                      className="inline-flex h-10 min-w-[3.2rem] items-center justify-center rounded-full border border-white/20 px-3 text-xs font-bold tabular-nums text-white hover:bg-white/10"
                    >
                      {playbackRate}×
                    </button>
                  </ControlTooltip>
                  <ControlTooltip label={muted ? 'Unmute' : 'Mute'}>
                    <button
                      type="button"
                      onClick={toggleMute}
                      aria-label={muted ? 'Unmute' : 'Mute'}
                      title={muted ? 'Unmute' : 'Mute'}
                      className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-white/15 text-white/85 hover:bg-white/10"
                    >
                      {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
                    </button>
                  </ControlTooltip>

                  {sermon.allowDownload && sermon.audioDownloadUrl ? (
                    <ControlTooltip label="Download audio" align="right">
                      <a
                        href={sermon.audioDownloadUrl}
                        download
                        title="Download audio"
                        className="inline-flex min-h-10 items-center gap-2 rounded-full border border-[var(--brand-amber-bright)]/45 bg-[var(--brand-amber-bright)]/15 px-4 py-2 text-xs font-bold text-[var(--brand-amber-light)] hover:bg-[var(--brand-amber-bright)]/25"
                      >
                        <Download className="h-4 w-4" aria-hidden="true" />
                        <span>Download{sizeLabel ? ` (${sizeLabel})` : ''}</span>
                      </a>
                    </ControlTooltip>
                  ) : null}
                </div>
              </div>

              {/* Buffered + Played Scrubber */}
              <div className="mt-4 flex items-center gap-3">
                <span className="w-12 text-right font-mono text-xs tabular-nums text-white/80">
                  {formatPlayerTime(currentTime)}
                </span>
                <div className="relative flex h-6 flex-1 items-center">
                  <div className="pointer-events-none relative h-2 w-full overflow-hidden rounded-full bg-white/15">
                    <div
                      className="absolute inset-y-0 left-0 rounded-full bg-white/30"
                      style={{ width: `${bufferedPct}%` }}
                    />
                    <div
                      className="absolute inset-y-0 left-0 rounded-full bg-[var(--brand-amber-bright)]"
                      style={{ width: `${playedPct}%` }}
                    />
                  </div>
                  <input
                    type="range"
                    aria-label="Seek sermon audio"
                    min={0}
                    max={duration || 100}
                    step={1}
                    disabled={!hasLoadedSource}
                    value={Math.min(currentTime, duration || 100)}
                    onChange={(e) => seekTo(Number(e.target.value))}
                    className="absolute inset-0 h-full w-full cursor-pointer opacity-0 disabled:cursor-not-allowed"
                  />
                </div>
                <span className="w-12 font-mono text-xs tabular-nums text-white/70">
                  {formatPlayerTime(duration)}
                </span>
              </div>

              {error ? (
                <p role="alert" className="mt-2 text-xs font-medium text-amber-300">
                  {error}
                </p>
              ) : null}

              {/* Hidden single lazy <audio preload="none"> engine */}
              <audio
                ref={audioRef}
                preload="none"
                onPlay={() => {
                  setIsPlaying(true);
                  setIsBuffering(false);
                }}
                onPause={() => setIsPlaying(false)}
                onWaiting={() => setIsBuffering(true)}
                onCanPlay={() => setIsBuffering(false)}
                onLoadedMetadata={(e) => {
                  if (Number.isFinite(e.currentTarget.duration) && e.currentTarget.duration > 0) {
                    setDuration(e.currentTarget.duration);
                  }
                }}
                onTimeUpdate={(e) => {
                  const el = e.currentTarget;
                  setCurrentTime(el.currentTime);
                  if (el.buffered.length > 0) {
                    setBufferedEnd(el.buffered.end(el.buffered.length - 1));
                  }
                }}
                onProgress={(e) => {
                  const el = e.currentTarget;
                  if (el.buffered.length > 0) {
                    setBufferedEnd(el.buffered.end(el.buffered.length - 1));
                  }
                }}
                onEnded={() => setIsPlaying(false)}
                onError={() => {
                  setIsPlaying(false);
                  setIsBuffering(false);
                  if (hasLoadedSource) {
                    setError('Playback paused due to a connection drop. Tap play to continue.');
                  }
                }}
              />
            </div>
          ) : (
            <div className="mt-8 flex items-center gap-3 rounded-2xl border border-white/15 bg-white/5 p-5 text-sm text-white/80">
              <Headphones className="h-5 w-5 shrink-0 text-[var(--brand-amber-bright)]" />
              <span>The audio recording for this message is not available yet.</span>
            </div>
          )}
        </div>
      </section>

      {/* Supplemental Content & Related Messages */}
      <div className="mx-auto max-w-5xl space-y-12 px-4 pt-10 pb-2 sm:px-5 sm:pt-12 sm:pb-4">
        {hasAdditionalContent ? (
          <div className="space-y-6">
            {hasVideo && sermon.videoEmbedUrl ? (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--border-subtle)] bg-white p-5">
                <div>
                  <p className="text-xs font-bold uppercase tracking-wider text-[var(--brand-amber)]">
                    Video Recording Available
                  </p>
                  <p className="mt-1 text-sm font-medium text-[var(--brand-navy)]">
                    Watch the full video recording of this session.
                  </p>
                </div>
                <a
                  href={sermon.videoEmbedUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-10 items-center gap-2 rounded-full bg-[var(--brand-navy)] px-4 py-2 text-xs font-bold text-white hover:bg-[var(--brand-navy-deep)]"
                >
                  <span>Watch Video</span>
                  <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                </a>
              </div>
            ) : null}

            {hasStudyNotes && sermon.studyNotes ? (
              <section className="rounded-2xl border border-[var(--border-subtle)] bg-white p-6 shadow-sm">
                <h2 className="font-serif text-xl font-bold text-[var(--brand-navy)]">
                  Study Notes
                </h2>
                <div className="mt-4">
                  <TipTapRenderer doc={sermon.studyNotes} />
                </div>
              </section>
            ) : null}

            {hasTranscript && sermon.transcript ? (
              <details
                open
                className="rounded-2xl border border-[var(--border-subtle)] bg-white p-6 shadow-sm"
              >
                <summary className="cursor-pointer font-serif text-xl font-bold text-[var(--brand-navy)]">
                  {hasStudyNotes ? 'Message Transcript' : 'Study Notes & Message Transcript'}
                </summary>
                <div className="mt-4 whitespace-pre-line text-sm leading-7 text-[var(--text-primary)] sm:text-base">
                  {sermon.transcript}
                </div>
              </details>
            ) : null}

            {hasTags ? (
              <div className="naffs-tag-list flex items-center gap-2">
                <Tag className="h-4 w-4 shrink-0 text-[var(--text-secondary)]" aria-hidden="true" />
                {sermon.tags.map((tag) => (
                  <span
                    key={tag}
                    className="rounded-full border border-[var(--border-subtle)] bg-white px-3 py-1 text-xs font-semibold text-[var(--brand-navy)]"
                  >
                    #{tag}
                  </span>
                ))}
              </div>
            ) : null}
          </div>
        ) : null}

        {/* Continue Listening / Explore Media Hub */}
        <section
          aria-labelledby="related-messages-heading"
          className={hasAdditionalContent ? 'border-t border-[var(--border-subtle)] pt-10' : undefined}
        >
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="text-xs font-bold uppercase tracking-[0.18em] text-[var(--brand-amber)]">
                {relatedSermons.length > 0 ? 'Continue Listening' : 'NaFFS Media Hub'}
              </p>
              <h2
                id="related-messages-heading"
                className="mt-1 font-serif text-2xl font-semibold tracking-tight text-[var(--brand-navy)] sm:text-3xl"
              >
                {relatedHeading}
              </h2>
            </div>

            <Link
              href="/media"
              className="inline-flex items-center gap-1.5 text-sm font-semibold text-[var(--brand-navy)] transition-colors hover:text-[var(--brand-amber)]"
            >
              <span>Browse All Messages</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </div>

          {relatedSermons.length === 1 ? (
            (() => {
              const item = relatedSermons[0]!;
              const itemCoverUrl = item.coverImage?.publicId
                ? buildCloudinaryImageUrl(cloudName, item.coverImage.publicId, { width: 800 })
                : null;
              return (
                <Link
                  href={`/media/sermons/${encodeURIComponent(item.slug)}`}
                  className="group mt-6 grid overflow-hidden rounded-2xl border border-[var(--border-subtle)] bg-white shadow-sm transition-shadow hover:shadow-md sm:grid-cols-[0.85fr_1.15fr]"
                >
                  <div className="relative aspect-[16/10] w-full overflow-clip bg-[var(--brand-navy)] sm:aspect-auto sm:min-h-[220px]">
                    {itemCoverUrl ? (
                      /* eslint-disable-next-line @next/next/no-img-element */
                      <img
                        src={itemCoverUrl}
                        alt={item.coverImage?.altText || item.title}
                        loading="lazy"
                        className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                      />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-[var(--brand-navy)] to-[var(--brand-navy-deep)]">
                        <Headphones className="h-10 w-10 text-[var(--brand-amber-bright)]/60" />
                      </div>
                    )}
                    {item.durationSec ? (
                      <span className="absolute bottom-3 right-3 rounded-full bg-black/70 px-2.5 py-1 font-mono text-[11px] font-semibold text-white backdrop-blur-sm">
                        {formatPlayerTime(item.durationSec)}
                      </span>
                    ) : null}
                  </div>
                  <div className="flex flex-col justify-center p-6">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--brand-amber)]">
                      {item.eventLabel || item.seriesTitle || 'NaFFS Teaching'}
                    </p>
                    <h3 className="mt-1.5 font-serif text-xl font-bold leading-snug text-[var(--brand-navy)] group-hover:text-[var(--brand-amber)]">
                      {item.title}
                    </h3>
                    <div className="mt-2 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-[var(--text-secondary)]">
                      <span className="font-semibold text-[var(--text-primary)]">{item.speaker}</span>
                      <span aria-hidden="true">·</span>
                      <span>{formatShortDate(item.preachedAt)}</span>
                    </div>
                    {item.summary ? (
                      <p className="mt-3 line-clamp-2 text-sm leading-relaxed text-[var(--text-secondary)]">
                        {item.summary}
                      </p>
                    ) : null}
                    <span className="mt-4 inline-flex items-center gap-1.5 text-xs font-bold text-[var(--brand-navy)] group-hover:text-[var(--brand-amber)]">
                      <span>Listen &amp; Details</span>
                      <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </span>
                  </div>
                </Link>
              );
            })()
          ) : relatedSermons.length > 1 ? (
            <div
              className={`mt-6 grid gap-6 ${
                relatedSermons.length === 2 ? 'sm:grid-cols-2' : 'sm:grid-cols-2 lg:grid-cols-3'
              }`}
            >
              {relatedSermons.map((item) => {
                const itemCoverUrl = item.coverImage?.publicId
                  ? buildCloudinaryImageUrl(cloudName, item.coverImage.publicId, { width: 680 })
                  : null;
                return (
                  <Link
                    key={item.id}
                    href={`/media/sermons/${encodeURIComponent(item.slug)}`}
                    className="group flex flex-col overflow-hidden rounded-2xl border border-[var(--border-subtle)] bg-white shadow-sm transition-shadow hover:shadow-md"
                  >
                    <div className="relative aspect-[16/10] w-full overflow-clip bg-[var(--brand-navy)]">
                      {itemCoverUrl ? (
                        /* eslint-disable-next-line @next/next/no-img-element */
                        <img
                          src={itemCoverUrl}
                          alt={item.coverImage?.altText || item.title}
                          loading="lazy"
                          className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                        />
                      ) : (
                        <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-[var(--brand-navy)] to-[var(--brand-navy-deep)]">
                          <Headphones className="h-9 w-9 text-[var(--brand-amber-bright)]/60" />
                        </div>
                      )}
                      {item.durationSec ? (
                        <span className="absolute bottom-3 right-3 rounded-full bg-black/70 px-2.5 py-1 font-mono text-[11px] font-semibold text-white backdrop-blur-sm">
                          {formatPlayerTime(item.durationSec)}
                        </span>
                      ) : null}
                    </div>
                    <div className="flex flex-1 flex-col p-5">
                      <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--brand-amber)]">
                        {item.eventLabel || item.seriesTitle || 'NaFFS Teaching'}
                      </p>
                      <h3 className="mt-1.5 font-serif text-lg font-bold leading-snug text-[var(--brand-navy)] group-hover:text-[var(--brand-amber)]">
                        {item.title}
                      </h3>
                      <div className="mt-2 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-[var(--text-secondary)]">
                        <span className="font-semibold text-[var(--text-primary)]">
                          {item.speaker}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{formatShortDate(item.preachedAt)}</span>
                      </div>
                      {item.summary ? (
                        <p className="mt-3 line-clamp-2 text-xs leading-relaxed text-[var(--text-secondary)]">
                          {item.summary}
                        </p>
                      ) : null}
                      <span className="mt-auto inline-flex items-center gap-1.5 border-t border-[var(--border-subtle)] pt-3.5 text-xs font-bold text-[var(--brand-navy)] group-hover:text-[var(--brand-amber)]">
                        <span>Open Message</span>
                        <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                      </span>
                    </div>
                  </Link>
                );
              })}
            </div>
          ) : (
            <div className="mt-6 grid gap-5 sm:grid-cols-2">
              <Link
                href="/media"
                className="group flex items-start gap-4 rounded-2xl border border-[var(--border-subtle)] bg-white p-5 shadow-sm transition-shadow hover:shadow-md"
              >
                <span className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[var(--brand-navy)] text-[var(--brand-amber-light)]">
                  <Headphones className="h-5 w-5" aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <p className="font-serif text-lg font-bold text-[var(--brand-navy)] group-hover:text-[var(--brand-amber)]">
                    Sermons &amp; Audio Library
                  </p>
                  <p className="mt-1 text-xs leading-relaxed text-[var(--text-secondary)]">
                    Stream and download congress teachings by speaker, series, or national event.
                  </p>
                </div>
              </Link>

              <Link
                href="/media?tab=gallery"
                className="group flex items-start gap-4 rounded-2xl border border-[var(--border-subtle)] bg-white p-5 shadow-sm transition-shadow hover:shadow-md"
              >
                <span className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[var(--brand-navy)] text-[var(--brand-amber-light)]">
                  <Images className="h-5 w-5" aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <p className="font-serif text-lg font-bold text-[var(--brand-navy)] group-hover:text-[var(--brand-amber)]">
                    Congress Photo Gallery
                  </p>
                  <p className="mt-1 text-xs leading-relaxed text-[var(--text-secondary)]">
                    Relive worship sessions, campus fellowships, and highlights across Nigeria.
                  </p>
                </div>
              </Link>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
