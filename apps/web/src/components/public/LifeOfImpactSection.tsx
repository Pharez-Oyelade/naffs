'use client';

import { ArrowLeft, ArrowRight } from 'lucide-react';
import Image from 'next/image';
import {
  useId,
  useRef,
  useState,
  useSyncExternalStore,
  type CSSProperties,
  type KeyboardEvent,
  type PointerEvent as ReactPointerEvent,
} from 'react';

export interface ImpactDimension {
  id: string;
  number: string;
  title: string;
  headline: string;
  description: string;
  pillars: readonly [string, string];
  imageSrc: string;
  imageAlt: string;
  imageWidth: number;
  imageHeight: number;
}

const IMPACT_DIMENSIONS: readonly ImpactDimension[] = [
  {
    id: 'spiritual-growth',
    number: '01',
    title: 'Spiritual Growth',
    headline: 'Deepening your walk with Christ on campus.',
    description:
      'Through weekly Bible study, fervent prayer meetings, and sound Foursquare teaching, students build a steady, personal devotion to Jesus that lasts far beyond graduation.',
    pillars: ['Scripture & Prayer Cells', 'Personal Discipleship'],
    imageSrc: '/images/hero/Day 3 Morning-10.webp',
    imageAlt: 'NaFFS students praying intently during a morning spiritual growth session',
    imageWidth: 6000,
    imageHeight: 4000,
  },
  {
    id: 'leadership-development',
    number: '02',
    title: 'Leadership Development',
    headline: 'Raising servant leaders with conviction and character.',
    description:
      'From leading campus units to serving at state and national levels, NaFFS trains students in stewardship, integrity, and Christ-like leadership for the church and society.',
    pillars: ['Hands-On Campus Ministry', 'Annual Leadership Summit'],
    imageSrc: '/images/hero/Media- 3.webp',
    imageAlt: 'Student leaders gathered for training and mentorship at the NaFFS Leadership Summit',
    imageWidth: 6000,
    imageHeight: 4000,
  },
  {
    id: 'campus-evangelism',
    number: '03',
    title: 'Campus Evangelism',
    headline: 'Carrying the Gospel to every hostel and faculty.',
    description:
      'Every chapter serves as a living witness, reaching fellow students with compassion, freshers’ outreach, worship gatherings, and bold invitations to know Christ.',
    pillars: ['Hostel & Faculty Outreach', 'Freshers’ Welcome Missions'],
    imageSrc: '/images/hero/Day 1 Night -10.webp',
    imageAlt: 'NaFFS choir and students leading vibrant worship during an evening outreach session',
    imageWidth: 6000,
    imageHeight: 4000,
  },
  {
    id: 'community-relationships',
    number: '04',
    title: 'Community & Relationships',
    headline: 'A trusted spiritual family wherever school takes you.',
    description:
      'Campus life can feel isolating, especially far from home. NaFFS surrounds students with authentic friendships, godly counsel, and lifelong brotherhood and sisterhood.',
    pillars: ['Authentic Campus Family', 'Care & Accountability'],
    imageSrc: '/images/hero/JSC_1789.webp',
    imageAlt:
      'Foursquare students walking and smiling together in fellowship across campus grounds',
    imageWidth: 5000,
    imageHeight: 4000,
  },
  {
    id: 'academic-career',
    number: '05',
    title: 'Academic & Career Development',
    headline: 'Honouring God through diligent scholarship and vocation.',
    description:
      'Spiritual fervour and academic excellence belong together. Fellowships nurture disciplined study habits, career guidance, and alumni mentorship for impact in the marketplace.',
    pillars: ['Academic Mentorship', 'Career & Alumni Guidance'],
    imageSrc: '/images/hero/Day 2 Morning -38.webp',
    imageAlt: 'Student taking careful notes with an open Bible during a focused teaching session',
    imageWidth: 4000,
    imageHeight: 6000,
  },
];

const SWIPE_THRESHOLD_PX = 48;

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

export function LifeOfImpactSection({
  dimensions = IMPACT_DIMENSIONS,
}: {
  dimensions?: readonly ImpactDimension[];
}) {
  const headingId = useId();
  const total = dimensions.length;

  const [activeIndex, setActiveIndex] = useState(0);
  const [hasInteracted, setHasInteracted] = useState(false);
  const [dragOffsetX, setDragOffsetX] = useState(0);
  const [isDragging, setIsDragging] = useState(false);

  const dragRef = useRef({
    active: false,
    pointerId: -1,
    startX: 0,
    startY: 0,
    axisLocked: null as 'x' | 'y' | null,
  });

  const isReducedMotion = useSyncExternalStore(
    subscribeReducedMotion,
    prefersReducedMotion,
    () => false,
  );

  const activeItem = dimensions[activeIndex] ?? dimensions[0];

  function goToIndex(nextIndex: number) {
    const wrapped = ((nextIndex % total) + total) % total;
    setActiveIndex(wrapped);
    setHasInteracted(true);
  }

  function goNext() {
    goToIndex(activeIndex + 1);
  }

  function goPrev() {
    goToIndex(activeIndex - 1);
  }

  function handleDeckKeyDown(e: KeyboardEvent<HTMLDivElement>) {
    if (e.key === 'ArrowRight') {
      e.preventDefault();
      goNext();
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      goPrev();
    } else if (e.key === 'Home') {
      e.preventDefault();
      goToIndex(0);
    } else if (e.key === 'End') {
      e.preventDefault();
      goToIndex(total - 1);
    }
  }

  function handleFrontPointerDown(e: ReactPointerEvent<HTMLDivElement>) {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    dragRef.current = {
      active: true,
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      axisLocked: null,
    };
    e.currentTarget.setPointerCapture(e.pointerId);
    setIsDragging(true);
  }

  function handleFrontPointerMove(e: ReactPointerEvent<HTMLDivElement>) {
    const drag = dragRef.current;
    if (!drag.active || drag.pointerId !== e.pointerId) return;

    const dx = e.clientX - drag.startX;
    const dy = e.clientY - drag.startY;

    if (!drag.axisLocked && (Math.abs(dx) > 6 || Math.abs(dy) > 6)) {
      drag.axisLocked = Math.abs(dx) >= Math.abs(dy) ? 'x' : 'y';
    }

    if (drag.axisLocked === 'x') {
      // Gentle resistance clamp so card feels weighted and physical
      const clamped = Math.max(-140, Math.min(140, dx));
      setDragOffsetX(clamped);
    }
  }

  function finishFrontDrag(e: ReactPointerEvent<HTMLDivElement>, cancelled = false) {
    const drag = dragRef.current;
    if (!drag.active || drag.pointerId !== e.pointerId) return;

    const dx = e.clientX - drag.startX;
    const wasHorizontal = drag.axisLocked === 'x';

    drag.active = false;
    drag.axisLocked = null;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }

    setIsDragging(false);
    setDragOffsetX(0);

    if (!cancelled && wasHorizontal && Math.abs(dx) >= SWIPE_THRESHOLD_PX) {
      if (dx < 0) {
        goNext();
      } else {
        goPrev();
      }
    }
  }

  return (
    <section
      aria-labelledby={headingId}
      aria-roledescription="carousel"
      className="bg-[var(--surface-ivory)] py-16 sm:py-20 lg:py-24"
    >
      <div className="mx-auto max-w-7xl px-4 sm:px-5">
        {/* Compact Section Header */}
        <div className="max-w-3xl">
          <p className="text-xs font-bold uppercase tracking-[0.2em] text-[var(--brand-amber)]">
            A Life of Impact
          </p>
          <h2
            id={headingId}
            className="mt-2.5 font-serif text-3xl font-semibold tracking-tight text-[var(--brand-navy)] text-balance sm:text-4xl lg:text-[2.5rem] lg:leading-[1.14]"
          >
            “Till we all come in the unity of the faith.”
          </h2>
        </div>

        {/* Main 2-Column Stage: Synchronized Text Left + 3D Depth Carousel Right */}
        <div className="mt-10 grid grid-cols-1 items-center gap-10 lg:mt-12 lg:grid-cols-12 lg:gap-30">
          {/* Left Column: Dynamic Synchronized Editorial Copy + Accessible Controls */}
          <div className="flex flex-col justify-between lg:col-span-5">
            {/* Fixed-min-height dynamic text block prevents layout jump between dimensions */}
            <div className="min-h-[180px] sm:min-h-[175px]">
              <div key={activeItem.id} className="impact-copy-stage">
                <h3 className="font-serif text-2xl font-semibold leading-snug tracking-tight text-[var(--brand-navy)] sm:text-[1.95rem]">
                  {activeItem.headline}
                </h3>

                <p className="mt-4 text-base leading-relaxed text-[var(--text-secondary)]">
                  {activeItem.description}
                </p>
              </div>
            </div>

            {/* Carousel Controls (Prev/Next + Marker Pills) */}
            <div className="mt-6 border-t border-[var(--border-subtle)] pt-5">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={goPrev}
                    aria-label="Previous impact dimension"
                    className="inline-flex h-11 w-11 touch-manipulation items-center justify-center rounded-full border border-[#cbb8a4] bg-white text-[var(--brand-navy)] shadow-2xs transition-colors hover:border-[var(--brand-navy)] hover:bg-[var(--brand-navy)] hover:text-white"
                  >
                    <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                  </button>

                  <button
                    type="button"
                    onClick={goNext}
                    aria-label="Next impact dimension"
                    className="inline-flex h-11 w-11 touch-manipulation items-center justify-center rounded-full border border-[#cbb8a4] bg-white text-[var(--brand-navy)] shadow-2xs transition-colors hover:border-[var(--brand-navy)] hover:bg-[var(--brand-navy)] hover:text-white"
                  >
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>

                {/* Accessible Marker Buttons (active state shown via width + fill + border, not color alone) */}
                <nav aria-label="Choose an impact dimension" className="flex items-center gap-1">
                  {dimensions.map((item, idx) => {
                    const isCurrent = idx === activeIndex;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => goToIndex(idx)}
                        aria-label={`Show ${item.title} (${idx + 1} of ${total})`}
                        aria-current={isCurrent ? 'true' : undefined}
                        className="group inline-flex min-h-8 min-w-8 touch-manipulation items-center justify-center rounded-full p-1.5"
                      >
                        <span
                          className={`block h-2 rounded-full transition-all duration-300 ${
                            isCurrent
                              ? 'w-7 bg-[var(--brand-navy)] ring-2 ring-[var(--brand-amber-bright)]/70 ring-offset-1'
                              : 'w-2 bg-[#cbb8a4] group-hover:bg-[var(--brand-amber)]'
                          }`}
                        />
                      </button>
                    );
                  })}
                </nav>
              </div>
            </div>

            {/* Visually hidden polite live region — silent on initial load */}
            <p className="visually-hidden" role="status" aria-live="polite">
              {hasInteracted
                ? `${activeItem.title}: ${activeItem.headline} (Slide ${activeIndex + 1} of ${total})`
                : ''}
            </p>
          </div>

          {/* Right Column: 3D Depth Carousel Deck */}
          <div className="lg:col-span-7">
            <div
              tabIndex={0}
              role="group"
              aria-label="Impact dimensions depth deck — use Left or Right arrow keys, swipe, or click a card behind to switch"
              onKeyDown={handleDeckKeyDown}
              className="impact-depth-stage relative mx-auto h-[370px] w-full max-w-[660px] select-none overflow-x-clip rounded-3xl sm:h-[430px] lg:h-[470px]"
            >
              {dimensions.map((item, idx) => {
                // Cyclic depth position: 0 = front active, 1..3 = receding right stack, 4 = exiting left/wrapped
                const rel = (idx - activeIndex + total) % total;
                const isFront = rel === 0;
                const isStackedVisible = rel >= 1 && rel <= 3;

                const cardStyle: CSSProperties | undefined =
                  isFront && isDragging && !isReducedMotion
                    ? {
                        transform: `translate3d(${dragOffsetX}px, 0, 0) rotateY(${
                          dragOffsetX * 0.045
                        }deg)`,
                        transition: 'none',
                      }
                    : undefined;

                return (
                  <div
                    key={item.id}
                    role="group"
                    aria-roledescription="slide"
                    aria-label={`${idx + 1} of ${total}: ${item.title}`}
                    data-depth={rel}
                    data-dragging={isFront && isDragging ? 'true' : undefined}
                    style={cardStyle}
                    onPointerDown={isFront ? handleFrontPointerDown : undefined}
                    onPointerMove={isFront ? handleFrontPointerMove : undefined}
                    onPointerUp={isFront ? (e) => finishFrontDrag(e, false) : undefined}
                    onPointerCancel={isFront ? (e) => finishFrontDrag(e, true) : undefined}
                    className="impact-depth-card"
                  >
                    <div className="relative h-full w-full overflow-hidden rounded-[1.5rem] border border-[var(--brand-navy)]/15 bg-[var(--brand-navy-deep)] shadow-[0_24px_52px_-24px_rgba(54,7,12,0.52)] sm:rounded-[1.75rem]">
                      <Image
                        src={item.imageSrc}
                        alt={item.imageAlt}
                        fill
                        sizes="(max-width: 639px) 82vw, (max-width: 1023px) 70vw, 440px"
                        priority={idx === 0}
                        draggable={false}
                        className="object-cover object-center"
                      />

                      {/* Subtle bottom oxblood scrim for crisp card label legibility */}
                      <div
                        aria-hidden="true"
                        className="pointer-events-none absolute inset-x-0 bottom-0 h-32 bg-gradient-to-t from-[var(--brand-navy-deep)]/90 via-[var(--brand-navy-deep)]/45 to-transparent"
                      />

                      <div
                        className={`pointer-events-none absolute inset-x-0 bottom-0 p-5 transition-opacity duration-300 sm:p-6 ${
                          isFront ? 'opacity-100' : 'opacity-0'
                        }`}
                      >
                        <span className="font-mono text-xs font-semibold tracking-widest text-[var(--brand-amber-light)]">
                          {item.number}
                        </span>
                        <p className="mt-0.5 font-serif text-xl font-semibold text-white sm:text-2xl">
                          {item.title}
                        </p>
                      </div>

                      {/* Native clickable overlay for stacked cards behind the front card */}
                      {isStackedVisible ? (
                        <button
                          type="button"
                          onClick={() => goToIndex(idx)}
                          aria-label={`Bring ${item.title} to front (${idx + 1} of ${total})`}
                          className="absolute inset-0 z-10 cursor-pointer bg-transparent focus-visible:outline-3 focus-visible:outline-offset-[-3px] focus-visible:outline-[var(--brand-amber-light)]"
                        />
                      ) : null}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
