'use client';

import {
  Download,
  Headphones,
  Loader2,
  Pause,
  Play,
  RotateCcw,
  RotateCw,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import Link from 'next/link';
import { useAudioPlayer } from './AudioPlayerContext';
import { ControlTooltip } from './ControlTooltip';

export function formatPlayerTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '0:00';
  const total = Math.floor(seconds);
  const hrs = Math.floor(total / 3600);
  const mins = Math.floor((total % 3600) / 60);
  const secs = total % 60;
  if (hrs > 0) {
    return `${hrs}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${mins}:${String(secs).padStart(2, '0')}`;
}

export function StickyAudioPlayerBar() {
  const {
    activeTrack,
    isPlaying,
    isBuffering,
    currentTime,
    duration,
    bufferedEnd,
    playbackRate,
    volume,
    muted,
    error,
    togglePlayPause,
    seekTo,
    skipBy,
    cyclePlaybackRate,
    setVolume,
    toggleMute,
    closePlayer,
  } = useAudioPlayer();

  if (!activeTrack) return null;

  const safeDuration = duration > 0 ? duration : activeTrack.durationSec ?? 0;
  const playedPct = safeDuration > 0 ? Math.min(100, (currentTime / safeDuration) * 100) : 0;
  const bufferedPct = safeDuration > 0 ? Math.min(100, (bufferedEnd / safeDuration) * 100) : 0;

  return (
    <aside
      aria-label="Audio sermon player"
      className="fixed inset-x-0 bottom-0 z-40 border-t border-[var(--brand-amber-bright)]/30 bg-[var(--brand-navy-deep)]/95 text-[var(--surface-ivory)] shadow-[0_-18px_48px_-12px_rgba(0,0,0,0.6)] backdrop-blur-md"
    >
      <div className="mx-auto max-w-7xl px-4 py-3 sm:px-5">
        {/* Progress / HTTP Range Scrubber Bar */}
        <div className="mb-2.5 flex items-center gap-3">
          <span className="w-11 shrink-0 text-right font-mono text-[11px] tabular-nums text-white/80">
            {formatPlayerTime(currentTime)}
          </span>

          <div className="relative flex h-5 flex-1 items-center">
            <div className="pointer-events-none relative h-1.5 w-full overflow-hidden rounded-full bg-white/15">
              {/* Buffered Range Indicator */}
              <div
                className="absolute inset-y-0 left-0 rounded-full bg-white/30 transition-all duration-200"
                style={{ width: `${bufferedPct}%` }}
              />
              {/* Played Progress Indicator */}
              <div
                className="absolute inset-y-0 left-0 rounded-full bg-[var(--brand-amber-bright)]"
                style={{ width: `${playedPct}%` }}
              />
            </div>

            <input
              type="range"
              aria-label={`Seek position for ${activeTrack.title}`}
              aria-valuetext={`${formatPlayerTime(currentTime)} of ${formatPlayerTime(safeDuration)}`}
              min={0}
              max={safeDuration || 100}
              step={1}
              value={Math.min(currentTime, safeDuration || 100)}
              onChange={(e) => seekTo(Number(e.target.value))}
              className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
            />
          </div>

          <span className="w-11 shrink-0 font-mono text-[11px] tabular-nums text-white/65">
            {formatPlayerTime(safeDuration)}
          </span>
        </div>

        {/* Main Controls Row */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          {/* Track Metadata */}
          <div className="flex min-w-0 flex-1 items-center gap-3">
            <div className="relative flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-white/15 bg-[var(--brand-navy)]">
              {activeTrack.coverUrl ? (
                /* eslint-disable-next-line @next/next/no-img-element */
                <img
                  src={activeTrack.coverUrl}
                  alt=""
                  className="h-full w-full object-cover"
                />
              ) : (
                <Headphones className="h-5 w-5 text-[var(--brand-amber-bright)]" aria-hidden="true" />
              )}
            </div>

            <div className="min-w-0">
              <Link
                href={`/media/sermons/${encodeURIComponent(activeTrack.slug)}`}
                className="block truncate text-sm font-semibold text-white hover:text-[var(--brand-amber-light)]"
              >
                {activeTrack.title}
              </Link>
              <p className="truncate text-xs text-white/70">
                {activeTrack.speaker}
                {activeTrack.eventLabel ? ` · ${activeTrack.eventLabel}` : ''}
              </p>
              {error ? (
                <p role="alert" className="text-[11px] font-medium text-amber-300">
                  {error}
                </p>
              ) : null}
            </div>
          </div>

          {/* Transport Buttons */}
          <div className="flex items-center gap-1.5 sm:gap-2">
            <ControlTooltip label="Rewind 15s">
              <button
                type="button"
                onClick={() => skipBy(-15)}
                aria-label="Rewind 15 seconds"
                title="Rewind 15 seconds"
                className="inline-flex h-10 w-10 items-center justify-center rounded-full text-white/85 transition-colors hover:bg-white/10 hover:text-white"
              >
                <RotateCcw className="h-4 w-4" aria-hidden="true" />
              </button>
            </ControlTooltip>

            <ControlTooltip label={isPlaying ? 'Pause' : 'Play'}>
              <button
                type="button"
                onClick={togglePlayPause}
                aria-label={isPlaying ? 'Pause sermon' : 'Play sermon'}
                title={isPlaying ? 'Pause sermon' : 'Play sermon'}
                className="inline-flex h-11 w-11 items-center justify-center rounded-full bg-[var(--brand-amber-bright)] text-[var(--brand-navy-deep)] shadow-md transition-transform hover:scale-105 hover:bg-[var(--brand-amber-light)]"
              >
                {isBuffering ? (
                  <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" />
                ) : isPlaying ? (
                  <Pause className="h-5 w-5" aria-hidden="true" />
                ) : (
                  <Play className="ml-0.5 h-5 w-5" aria-hidden="true" />
                )}
              </button>
            </ControlTooltip>

            <ControlTooltip label="Forward 15s">
              <button
                type="button"
                onClick={() => skipBy(15)}
                aria-label="Skip forward 15 seconds"
                title="Skip forward 15 seconds"
                className="inline-flex h-10 w-10 items-center justify-center rounded-full text-white/85 transition-colors hover:bg-white/10 hover:text-white"
              >
                <RotateCw className="h-4 w-4" aria-hidden="true" />
              </button>
            </ControlTooltip>

            <ControlTooltip label={`Speed ${playbackRate}× — click to cycle`}>
              <button
                type="button"
                onClick={cyclePlaybackRate}
                aria-label={`Playback speed ${playbackRate}x. Click to change.`}
                title={`Playback speed ${playbackRate}×`}
                className="inline-flex h-9 min-w-[3rem] items-center justify-center rounded-full border border-white/20 px-2.5 text-xs font-bold tabular-nums text-white hover:bg-white/10"
              >
                {playbackRate}×
              </button>
            </ControlTooltip>
          </div>

          {/* Right Utilities: Volume, Optional Download, Close */}
          <div className="flex items-center gap-2">
            <div className="hidden items-center gap-1.5 md:flex">
              <ControlTooltip label={muted || volume === 0 ? 'Unmute' : 'Mute'}>
                <button
                  type="button"
                  onClick={toggleMute}
                  aria-label={muted ? 'Unmute audio' : 'Mute audio'}
                  title={muted ? 'Unmute audio' : 'Mute audio'}
                  className="inline-flex h-9 w-9 items-center justify-center rounded-full text-white/80 hover:bg-white/10 hover:text-white"
                >
                  {muted || volume === 0 ? (
                    <VolumeX className="h-4 w-4" aria-hidden="true" />
                  ) : (
                    <Volume2 className="h-4 w-4" aria-hidden="true" />
                  )}
                </button>
              </ControlTooltip>
              <ControlTooltip label={`Volume ${muted ? 0 : Math.round(volume * 100)}%`}>
                <input
                  type="range"
                  aria-label="Volume"
                  title={`Volume ${muted ? 0 : Math.round(volume * 100)}%`}
                  min={0}
                  max={1}
                  step={0.05}
                  value={muted ? 0 : volume}
                  onChange={(e) => setVolume(Number(e.target.value))}
                  className="h-1.5 w-20 cursor-pointer accent-[var(--brand-amber-bright)]"
                />
              </ControlTooltip>
            </div>

            {activeTrack.downloadUrl ? (
              <ControlTooltip label="Download audio" align="right">
                <a
                  href={activeTrack.downloadUrl}
                  download
                  title="Download audio"
                  className="inline-flex min-h-9 items-center gap-1.5 rounded-full border border-[var(--brand-amber-bright)]/45 bg-[var(--brand-amber-bright)]/15 px-3 py-1.5 text-xs font-semibold text-[var(--brand-amber-light)] transition-colors hover:bg-[var(--brand-amber-bright)]/25"
                >
                  <Download className="h-3.5 w-3.5" aria-hidden="true" />
                  <span className="hidden sm:inline">Download</span>
                </a>
              </ControlTooltip>
            ) : null}

            <ControlTooltip label="Close player" align="right">
              <button
                type="button"
                onClick={closePlayer}
                aria-label="Close audio player"
                title="Close audio player"
                className="inline-flex h-9 w-9 items-center justify-center rounded-full text-white/70 hover:bg-white/10 hover:text-white"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </ControlTooltip>
          </div>
        </div>
      </div>
    </aside>
  );
}
