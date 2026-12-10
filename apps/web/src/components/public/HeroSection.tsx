import { ArrowRight } from 'lucide-react';
import Link from 'next/link';
import {
  buildCloudinaryImageUrl,
  buildCloudinarySrcSet,
  HERO_SLIDES_MIN,
} from '@naffs/shared';
import type { PublicHeroPayload } from '@/lib/publicApi';
import { HeroImageStrip, type HeroSlideItem } from './HeroImageStrip';

const FIXED_HERO_SLIDES: HeroSlideItem[] = [
  {
    id: 'day-1-night-worship',
    src: '/images/hero/Day 1 Night -10.webp',
    alt: 'NaFFS choir members singing together during the Day One night worship session',
    width: 6000,
    height: 4000,
  },
  {
    id: 'day-2-fellowship-walk',
    src: '/images/hero/JSC_1789.webp',
    alt: 'Students walking together outside the camp auditorium during the NaFFS Global Students Congress',
    width: 5000,
    height: 4000,
  },
  {
    id: 'day-2-morning-study',
    src: '/images/hero/Day 2 Morning -38.webp',
    alt: 'Students listening attentively and taking notes with an open Bible during a morning teaching session',
    width: 4000,
    height: 6000,
  },
  {
    id: 'day-1-night-session',
    src: '/images/hero/Day 1 Night -6.webp',
    alt: 'Fellowship delegates seated together in the auditorium during the Day One evening session',
    width: 6000,
    height: 4000,
  },
  {
    id: 'day-3-morning-prayer',
    src: '/images/hero/Day 3 Morning-10.webp',
    alt: 'Day Three morning prayer session with students praying in the auditorium',
    width: 6000,
    height: 4000,
  },
  {
    id: 'day-3-morning-worship',
    src: '/images/hero/Day 3 Morning-33.webp',
    alt: 'Day Three morning worship session with students singing in the auditorium',
    width: 4000,
    height: 6000,
  },
];

export function HeroSection({ hero }: { hero: PublicHeroPayload; showSpotlightSlot?: boolean }) {
  const { config } = hero;
  const cloudName = process.env.NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME;

  const slides: HeroSlideItem[] =
    config.slides && config.slides.length >= HERO_SLIDES_MIN
      ? config.slides.map((slide) => ({
          id: slide.id,
          src: buildCloudinaryImageUrl(cloudName, slide.image.publicId, { width: 900 }),
          srcSet: buildCloudinarySrcSet(cloudName, slide.image.publicId, [480, 768, 1080]),
          alt: slide.image.altText,
          width: slide.image.width,
          height: slide.image.height,
        }))
      : FIXED_HERO_SLIDES;

  return (
    <section
      aria-labelledby="hero-heading"
      className="naffs-hero relative w-full overflow-x-clip pb-12 sm:pb-16"
    >
      {/* Hero backdrop spans the upper text area and upper portion of the photo strip so the full photos visibly overflow below the hero band */}
      <div
        aria-hidden="true"
        className="naffs-hero-backdrop pointer-events-none absolute inset-x-0 top-0 bottom-24 border-b border-[var(--border-subtle)]/80 sm:bottom-32 lg:bottom-40"
      />

      <div className="relative z-10 flex min-h-[calc(100svh+6rem)] flex-col justify-between sm:min-h-[min(calc(100svh+8.5rem),67rem)]">
        {/* Part 1: Centered editorial copy & primary actions */}
        <div className="mx-auto flex w-full max-w-4xl flex-1 flex-col items-center justify-center px-4 pb-12 pt-36 text-center sm:px-6 sm:pb-14 sm:pt-40 lg:pb-16 lg:pt-44">
          <h1
            id="hero-heading"
            tabIndex={-1}
            className="hero-enter-title max-w-3xl font-serif text-[clamp(2.25rem,5.4vw,4.05rem)] font-semibold leading-[1.08] tracking-[-0.025em] text-[var(--brand-navy)] text-balance"
          >
            {config.headline}
          </h1>

          <p className="hero-enter-copy mx-auto mt-5 max-w-xl text-base leading-relaxed text-[var(--text-secondary)] sm:text-lg">
            {config.subheadline}
          </p>

          <div className="hero-enter-actions mt-8 flex w-full max-w-sm flex-col items-stretch justify-center gap-3 sm:w-auto sm:max-w-none sm:flex-row sm:items-center">
            <Link
              href={config.primaryCta.href}
              className="naffs-interactive-btn group inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-[var(--brand-navy)] px-6 py-3 text-sm font-semibold text-white hover:bg-[var(--brand-navy-soft)]"
            >
              <span>{config.primaryCta.label}</span>
              <ArrowRight
                className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-0.5"
                aria-hidden="true"
              />
            </Link>

            {config.secondaryCta ? (
              <Link
                href={config.secondaryCta.href}
                className="naffs-interactive-btn inline-flex min-h-12 items-center justify-center rounded-xl border border-[var(--brand-navy)]/22 bg-white/85 px-6 py-3 text-sm font-semibold text-[var(--brand-navy)] hover:border-[var(--brand-navy)]/45 hover:bg-white"
              >
                {config.secondaryCta.label}
              </Link>
            ) : null}
          </div>
        </div>

        {/* Part 2: Side-by-side full-image overflowing strip */}
        <HeroImageStrip slides={slides} />
      </div>
    </section>
  );
}
