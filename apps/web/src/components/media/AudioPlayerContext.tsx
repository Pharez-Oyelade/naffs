'use client';

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';

export interface PlayableAudioTrack {
  id: string;
  slug: string;
  title: string;
  speaker: string;
  eventLabel?: string | null;
  coverUrl?: string | null;
  streamUrl: string;
  downloadUrl?: string | null;
  durationSec?: number | null;
  sizeBytes?: number | null;
}

const PLAYBACK_RATES = [1, 1.25, 1.5, 2] as const;

interface AudioPlayerContextValue {
  activeTrack: PlayableAudioTrack | null;
  isPlaying: boolean;
  isBuffering: boolean;
  currentTime: number;
  duration: number;
  bufferedEnd: number;
  playbackRate: number;
  volume: number;
  muted: boolean;
  error: string | null;
  playTrack: (track: PlayableAudioTrack) => void;
  togglePlayPause: () => void;
  seekTo: (seconds: number) => void;
  skipBy: (deltaSeconds: number) => void;
  cyclePlaybackRate: () => void;
  setVolume: (value: number) => void;
  toggleMute: () => void;
  closePlayer: () => void;
}

const AudioPlayerContext = createContext<AudioPlayerContextValue | null>(null);

export function AudioPlayerProvider({ children }: { children: ReactNode }) {
  // Single shared <audio preload="none"> element — zero audio bytes fetched until user clicks Play
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [activeTrack, setActiveTrack] = useState<PlayableAudioTrack | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isBuffering, setIsBuffering] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [bufferedEnd, setBufferedEnd] = useState(0);
  const [playbackRate, setPlaybackRate] = useState<number>(1);
  const [volume, setVolumeState] = useState<number>(1);
  const [muted, setMuted] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const syncBuffered = useCallback((el: HTMLAudioElement) => {
    try {
      if (el.buffered.length > 0) {
        setBufferedEnd(el.buffered.end(el.buffered.length - 1));
      }
    } catch {
      // Ignore transient TimeRanges errors
    }
  }, []);

  const playTrack = useCallback(
    (track: PlayableAudioTrack) => {
      const audio = audioRef.current;
      if (!audio) return;

      // Toggle if the same sermon is already loaded
      if (activeTrack?.id === track.id) {
        if (audio.paused) {
          setError(null);
          void audio.play().catch(() => {
            setError('Unable to start playback. Tap play again to retry.');
          });
        } else {
          audio.pause();
        }
        return;
      }

      setError(null);
      setActiveTrack(track);
      setCurrentTime(0);
      setBufferedEnd(0);
      setDuration(track.durationSec ?? 0);
      setIsBuffering(true);

      audio.src = track.streamUrl;
      audio.playbackRate = playbackRate;
      audio.volume = volume;
      audio.muted = muted;
      audio.load();
      void audio.play().catch(() => {
        setIsBuffering(false);
        setIsPlaying(false);
        setError('Unable to play this message. Check your connection and try again.');
      });

      // Populate Android / iOS / Desktop Media Session lock-screen metadata
      if (typeof navigator !== 'undefined' && 'mediaSession' in navigator) {
        try {
          navigator.mediaSession.metadata = new MediaMetadata({
            title: track.title,
            artist: track.speaker,
            album: track.eventLabel || 'NaFFS Media Hub',
            artwork: track.coverUrl
              ? [{ src: track.coverUrl, sizes: '512x512', type: 'image/webp' }]
              : [{ src: '/naffs-logo.png', sizes: '192x192', type: 'image/png' }],
          });
        } catch {
          // Non-critical if MediaMetadata is unavailable
        }
      }
    },
    [activeTrack?.id, muted, playbackRate, volume],
  );

  const togglePlayPause = useCallback(() => {
    const audio = audioRef.current;
    if (!audio || !activeTrack) return;
    if (audio.paused) {
      setError(null);
      void audio.play().catch(() => {
        setError('Unable to resume playback.');
      });
    } else {
      audio.pause();
    }
  }, [activeTrack]);

  const seekTo = useCallback((seconds: number) => {
    const audio = audioRef.current;
    if (!audio) return;
    const maxDur = Number.isFinite(audio.duration) && audio.duration > 0 ? audio.duration : duration;
    const clamped = Math.max(0, Math.min(seconds, maxDur || seconds));
    audio.currentTime = clamped;
    setCurrentTime(clamped);
  }, [duration]);

  const skipBy = useCallback(
    (deltaSeconds: number) => {
      const audio = audioRef.current;
      if (!audio) return;
      seekTo((audio.currentTime || 0) + deltaSeconds);
    },
    [seekTo],
  );

  const cyclePlaybackRate = useCallback(() => {
    setPlaybackRate((prev) => {
      const idx = PLAYBACK_RATES.indexOf(prev as (typeof PLAYBACK_RATES)[number]);
      const next = PLAYBACK_RATES[(idx + 1) % PLAYBACK_RATES.length] ?? 1;
      if (audioRef.current) {
        audioRef.current.playbackRate = next;
      }
      return next;
    });
  }, []);

  const setVolume = useCallback((value: number) => {
    const clamped = Math.max(0, Math.min(1, value));
    setVolumeState(clamped);
    if (audioRef.current) {
      audioRef.current.volume = clamped;
      if (clamped > 0 && audioRef.current.muted) {
        audioRef.current.muted = false;
        setMuted(false);
      }
    }
  }, []);

  const toggleMute = useCallback(() => {
    setMuted((prev) => {
      const next = !prev;
      if (audioRef.current) {
        audioRef.current.muted = next;
      }
      return next;
    });
  }, []);

  const closePlayer = useCallback(() => {
    const audio = audioRef.current;
    if (audio) {
      audio.pause();
      audio.removeAttribute('src');
      audio.load();
    }
    setActiveTrack(null);
    setIsPlaying(false);
    setIsBuffering(false);
    setCurrentTime(0);
    setDuration(0);
    setBufferedEnd(0);
    setError(null);
  }, []);

  // Wire Media Session hardware / lock-screen controls
  useEffect(() => {
    if (typeof navigator === 'undefined' || !('mediaSession' in navigator) || !activeTrack) {
      return;
    }
    const ms = navigator.mediaSession;
    try {
      ms.setActionHandler('play', () => void audioRef.current?.play());
      ms.setActionHandler('pause', () => audioRef.current?.pause());
      ms.setActionHandler('seekbackward', () => skipBy(-15));
      ms.setActionHandler('seekforward', () => skipBy(15));
      ms.setActionHandler('seekto', (details) => {
        if (typeof details.seekTime === 'number') {
          seekTo(details.seekTime);
        }
      });
    } catch {
      // Some browsers omit specific action handlers
    }
    return () => {
      try {
        ms.setActionHandler('play', null);
        ms.setActionHandler('pause', null);
        ms.setActionHandler('seekbackward', null);
        ms.setActionHandler('seekforward', null);
        ms.setActionHandler('seekto', null);
      } catch {
        // Ignore cleanup errors
      }
    };
  }, [activeTrack, seekTo, skipBy]);

  return (
    <AudioPlayerContext.Provider
      value={{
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
        playTrack,
        togglePlayPause,
        seekTo,
        skipBy,
        cyclePlaybackRate,
        setVolume,
        toggleMute,
        closePlayer,
      }}
    >
      {children}

      {/* Strictly lazy single <audio> engine: preload="none", src attached ONLY on explicit user Play */}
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
          const el = e.currentTarget;
          if (Number.isFinite(el.duration) && el.duration > 0) {
            setDuration(el.duration);
          }
          syncBuffered(el);
        }}
        onTimeUpdate={(e) => {
          const el = e.currentTarget;
          setCurrentTime(el.currentTime);
          syncBuffered(el);
        }}
        onProgress={(e) => syncBuffered(e.currentTarget)}
        onEnded={() => {
          setIsPlaying(false);
          setIsBuffering(false);
        }}
        onError={() => {
          setIsPlaying(false);
          setIsBuffering(false);
          if (activeTrack) {
            setError('Playback paused due to a connection drop. Tap play to continue.');
          }
        }}
      />
    </AudioPlayerContext.Provider>
  );
}

export function useAudioPlayer(): AudioPlayerContextValue {
  const ctx = useContext(AudioPlayerContext);
  if (!ctx) {
    throw new Error('useAudioPlayer must be used within AudioPlayerProvider');
  }
  return ctx;
}
