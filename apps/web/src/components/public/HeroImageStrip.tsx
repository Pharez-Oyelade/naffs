'use client';

import Image from 'next/image';
import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react';

export interface HeroSlideItem {
  id: string;
  src: string;
  srcSet?: string;
  alt: string;
  width: number;
  height: number;
}

// Finite editorial showcase timing (total motion from first move to final rest = 4200ms < 5000ms WCAG 2.2.2 limit)
const INITIAL_DWELL_MS = 2200;
const GLIDE_OUT_MS = 1150;
const MID_DWELL_MS = 1800;
const GLIDE_BACK_MS = 1250;
const RESUME_AFTER_HOVER_MS = 900;

function prefersReducedMotion(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
}

function subscribeReducedMotion(onStoreChange: () => void): () => void {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return () => {};
  }
  const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
  mq.addEventListener?.('change', onStoreChange);
  return () => mq.removeEventListener?.('change', onStoreChange);
}

function easeInOutCubic(t: number): number {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

type ShowcasePhase = 'idle' | 'gliding_out' | 'dwelling_mid' | 'gliding_back' | 'done';

export function HeroImageStrip({ slides }: { slides: HeroSlideItem[] }) {
  const trackRef = useRef<HTMLDivElement>(null);
  const dragStateRef = useRef({
    active: false,
    pointerId: -1,
    startX: 0,
    startScrollLeft: 0,
  });

  const phaseRef = useRef<ShowcasePhase>('idle');
  const centerScrollLeftRef = useRef(0);
  const rightTargetScrollLeftRef = useRef(0);
  const cancelledByUserRef = useRef(false);
  const isHoveredRef = useRef(false);
  const isFocusedRef = useRef(false);
  const timerIdRef = useRef<number | null>(null);
  const rafIdRef = useRef<number | null>(null);
  const resumeShowcaseRef = useRef<() => void>(() => {});

  const [isDragging, setIsDragging] = useState(false);
  const [isAutoScrolling, setIsAutoScrolling] = useState(false);

  const isReducedMotion = useSyncExternalStore(
    subscribeReducedMotion,
    prefersReducedMotion,
    () => false,
  );

  // Center the overflowing strip before first paint so both edges bleed symmetrically
  useLayoutEffect(() => {
    const track = trackRef.current;
    if (!track) return;

    const overflow = track.scrollWidth - track.clientWidth;
    if (overflow > 0) {
      const center = Math.round(overflow / 2);
      const prevBehavior = track.style.scrollBehavior;
      track.style.scrollBehavior = 'auto';
      track.scrollLeft = center;
      track.style.scrollBehavior = prevBehavior;
      centerScrollLeftRef.current = center;
      // On desktop (~307px overflow), glide all the way to maxRight; on mobile, glide one calm step right
      rightTargetScrollLeftRef.current =
        overflow <= 480 ? overflow : Math.min(overflow, center + Math.round(track.clientWidth * 0.62));
    }
  }, [slides.length]);

  // Finite stepped showcase: calm dwell -> smooth glide out -> brief stop -> smooth glide back -> permanent rest (< 5s motion)
  useEffect(() => {
    const track = trackRef.current;
    if (!track || isReducedMotion) return;

    const clearPending = () => {
      if (timerIdRef.current !== null) {
        window.clearTimeout(timerIdRef.current);
        timerIdRef.current = null;
      }
      if (rafIdRef.current !== null) {
        cancelAnimationFrame(rafIdRef.current);
        rafIdRef.current = null;
      }
      setIsAutoScrolling(false);
    };

    const canRun = () =>
      !cancelledByUserRef.current &&
      !isHoveredRef.current &&
      !isFocusedRef.current &&
      !document.hidden &&
      !prefersReducedMotion();

    const animateScrollTo = (targetLeft: number, durationMs: number, onComplete: () => void) => {
      const startLeft = track.scrollLeft;
      const distance = targetLeft - startLeft;
      if (Math.abs(distance) < 2) {
        onComplete();
        return;
      }

      setIsAutoScrolling(true);
      const startTime = performance.now();

      const step = (now: number) => {
        if (!canRun()) {
          rafIdRef.current = null;
          setIsAutoScrolling(false);
          return;
        }
        const elapsed = now - startTime;
        const progress = Math.min(1, elapsed / durationMs);
        track.scrollLeft = startLeft + distance * easeInOutCubic(progress);

        if (progress < 1) {
          rafIdRef.current = requestAnimationFrame(step);
        } else {
          rafIdRef.current = null;
          setIsAutoScrolling(false);
          onComplete();
        }
      };

      rafIdRef.current = requestAnimationFrame(step);
    };

    const runFromCurrentPhase = (initialDelayMs: number) => {
      clearPending();
      if (!canRun() || phaseRef.current === 'done') return;

      const overflow = track.scrollWidth - track.clientWidth;
      if (overflow <= 24) {
        phaseRef.current = 'done';
        return;
      }

      centerScrollLeftRef.current = Math.round(overflow / 2);
      rightTargetScrollLeftRef.current =
        overflow <= 480
          ? overflow
          : Math.min(overflow, centerScrollLeftRef.current + Math.round(track.clientWidth * 0.62));

      if (phaseRef.current === 'idle' || phaseRef.current === 'gliding_out') {
        timerIdRef.current = window.setTimeout(() => {
          timerIdRef.current = null;
          if (!canRun()) return;
          phaseRef.current = 'gliding_out';
          animateScrollTo(rightTargetScrollLeftRef.current, GLIDE_OUT_MS, () => {
            phaseRef.current = 'dwelling_mid';
            timerIdRef.current = window.setTimeout(() => {
              timerIdRef.current = null;
              if (!canRun()) return;
              phaseRef.current = 'gliding_back';
              animateScrollTo(centerScrollLeftRef.current, GLIDE_BACK_MS, () => {
                phaseRef.current = 'done';
              });
            }, MID_DWELL_MS);
          });
        }, initialDelayMs);
      } else if (phaseRef.current === 'dwelling_mid' || phaseRef.current === 'gliding_back') {
        timerIdRef.current = window.setTimeout(() => {
          timerIdRef.current = null;
          if (!canRun()) return;
          phaseRef.current = 'gliding_back';
          animateScrollTo(centerScrollLeftRef.current, GLIDE_BACK_MS, () => {
            phaseRef.current = 'done';
          });
        }, initialDelayMs);
      }
    };

    resumeShowcaseRef.current = () => {
      if (phaseRef.current !== 'done' && !cancelledByUserRef.current) {
        runFromCurrentPhase(RESUME_AFTER_HOVER_MS);
      }
    };

    const cancelPermanently = () => {
      cancelledByUserRef.current = true;
      phaseRef.current = 'done';
      clearPending();
    };

    const handleVisibilityChange = () => {
      if (document.hidden) {
        clearPending();
      } else if (phaseRef.current !== 'done' && canRun()) {
        runFromCurrentPhase(RESUME_AFTER_HOVER_MS);
      }
    };

    track.addEventListener('wheel', cancelPermanently, { passive: true });
    track.addEventListener('touchstart', cancelPermanently, { passive: true });
    document.addEventListener('visibilitychange', handleVisibilityChange);

    if (!document.hidden && phaseRef.current === 'idle') {
      runFromCurrentPhase(INITIAL_DWELL_MS);
    }

    return () => {
      clearPending();
      track.removeEventListener('wheel', cancelPermanently);
      track.removeEventListener('touchstart', cancelPermanently);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [isReducedMotion, slides.length]);

  const stopActiveAnimation = () => {
    if (timerIdRef.current !== null) {
      window.clearTimeout(timerIdRef.current);
      timerIdRef.current = null;
    }
    if (rafIdRef.current !== null) {
      cancelAnimationFrame(rafIdRef.current);
      rafIdRef.current = null;
    }
    setIsAutoScrolling(false);
  };

  return (
    <div
      role="region"
      aria-label="NaFFS fellowship photography gallery"
      className="hero-enter-strip relative z-10 w-full"
      onMouseEnter={() => {
        isHoveredRef.current = true;
        stopActiveAnimation();
      }}
      onMouseLeave={() => {
        isHoveredRef.current = false;
        resumeShowcaseRef.current();
      }}
      onFocusCapture={() => {
        isFocusedRef.current = true;
        stopActiveAnimation();
      }}
      onBlurCapture={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
          isFocusedRef.current = false;
          resumeShowcaseRef.current();
        }
      }}
    >
      <div
        ref={trackRef}
        tabIndex={0}
        role="group"
        aria-label="Fellowship moments gallery — scroll horizontally to explore"
        data-dragging={isDragging ? 'true' : undefined}
        data-auto-scrolling={isAutoScrolling ? 'true' : undefined}
        className="hero-gallery-track w-full"
        onKeyDown={(event) => {
          if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
            cancelledByUserRef.current = true;
            phaseRef.current = 'done';
            stopActiveAnimation();
          }
        }}
        onPointerDown={(event) => {
          // Any direct touch or mouse pointer interaction yields permanent manual control
          cancelledByUserRef.current = true;
          phaseRef.current = 'done';
          stopActiveAnimation();

          // Only enable click-and-drag on mouse pointers; let touch/pen use native momentum scrolling
          if (event.pointerType !== 'mouse' || event.button !== 0) return;
          const track = trackRef.current;
          if (!track) return;
          dragStateRef.current = {
            active: true,
            pointerId: event.pointerId,
            startX: event.clientX,
            startScrollLeft: track.scrollLeft,
          };
          track.setPointerCapture(event.pointerId);
          setIsDragging(true);
        }}
        onPointerMove={(event) => {
          const drag = dragStateRef.current;
          const track = trackRef.current;
          if (!drag.active || !track || event.pointerId !== drag.pointerId) return;
          const deltaX = event.clientX - drag.startX;
          track.scrollLeft = drag.startScrollLeft - deltaX;
        }}
        onPointerUp={(event) => {
          const drag = dragStateRef.current;
          const track = trackRef.current;
          if (!drag.active || event.pointerId !== drag.pointerId) return;
          drag.active = false;
          if (track?.hasPointerCapture(event.pointerId)) {
            track.releasePointerCapture(event.pointerId);
          }
          setIsDragging(false);
        }}
        onPointerCancel={(event) => {
          const drag = dragStateRef.current;
          const track = trackRef.current;
          if (!drag.active || event.pointerId !== drag.pointerId) return;
          drag.active = false;
          if (track?.hasPointerCapture(event.pointerId)) {
            track.releasePointerCapture(event.pointerId);
          }
          setIsDragging(false);
        }}
      >
        {slides.map((slide, idx) => {
          const centerIdx = Math.floor((slides.length - 1) / 2);
          const isFocal = idx === centerIdx || idx === centerIdx + 1;
          const isNearCenter =
            slides.length <= 4 || (idx >= centerIdx - 1 && idx <= centerIdx + 2);
          const isLocalAsset = slide.src.startsWith('/');
          const imgSizes = '(max-width: 639px) 84vw, (max-width: 1023px) 52vw, 540px';

          return (
            <div
              key={slide.id}
              className="hero-gallery-item shrink-0"
              style={{ aspectRatio: `${slide.width} / ${slide.height}` }}
            >
              <div className="hero-slide-frame relative h-full w-full overflow-hidden rounded-2xl border border-[var(--brand-navy)]/12 bg-[var(--surface-muted)] shadow-[0_18px_40px_-18px_rgb(var(--brand-shadow-rgb)/0.3)] sm:rounded-[1.6rem]">
                {isLocalAsset ? (
                  <Image
                    src={slide.src}
                    alt={slide.alt}
                    width={slide.width}
                    height={slide.height}
                    sizes={imgSizes}
                    loading={isNearCenter ? 'eager' : 'lazy'}
                    fetchPriority={isFocal ? 'high' : undefined}
                    draggable={false}
                    className="hero-slide-img h-full w-full select-none object-cover object-center"
                  />
                ) : (
                  /* eslint-disable-next-line @next/next/no-img-element */
                  <img
                    src={slide.src}
                    srcSet={slide.srcSet}
                    sizes={imgSizes}
                    alt={slide.alt}
                    width={slide.width}
                    height={slide.height}
                    loading={isNearCenter ? 'eager' : 'lazy'}
                    fetchPriority={isFocal ? 'high' : undefined}
                    draggable={false}
                    className="hero-slide-img h-full w-full select-none object-cover object-center"
                  />
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
