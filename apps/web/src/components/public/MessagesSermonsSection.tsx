'use client';

import { ArrowLeft, ArrowRight, Calendar, Headphones, User } from 'lucide-react';
import Image from 'next/image';
import Link from 'next/link';
import { useId, useRef } from 'react';
import { PLACEHOLDER_SERMON_MESSAGES, type PublicMessageItem } from '@/lib/mediaCatalog';

export function MessagesSermonsSection({
  messages = PLACEHOLDER_SERMON_MESSAGES,
}: {
  messages?: readonly PublicMessageItem[];
}) {
  const headingId = useId();
  const railRef = useRef<HTMLDivElement>(null);

  if (messages.length === 0) return null;

  const featured = messages.find((m) => m.isFeatured) ?? messages[0];
  const recentMessages = messages.filter((m) => m.id !== featured.id);

  function scrollRail(direction: 'prev' | 'next') {
    const rail = railRef.current;
    if (!rail) return;
    const step = Math.max(280, Math.round(rail.clientWidth * 0.72));
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    rail.scrollBy({
      left: direction === 'next' ? step : -step,
      behavior: prefersReduced ? 'auto' : 'smooth',
    });
  }

  return (
    <section
      id="messages"
      aria-labelledby={headingId}
      className="naffs-messages-band relative w-full scroll-mt-24 overflow-x-clip bg-[var(--brand-navy)] py-16 text-[var(--surface-ivory)] sm:py-20 lg:py-24"
    >
      {/* Subtle warm radial gold glow at top edge */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-72 bg-[radial-gradient(ellipse_62%_50%_at_50%_0%,rgb(var(--brand-glow-rgb)/0.14),transparent_72%)]"
      />

      <div className="relative mx-auto max-w-7xl px-4 sm:px-5">
        {/* Section Header Row */}
        <div className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
          <div className="max-w-2xl">
            <p className="text-xs font-bold uppercase tracking-[0.2em] text-[var(--brand-amber-light)]">
              Messages &amp; Sermons
            </p>
            <h2
              id={headingId}
              className="mt-2.5 font-serif text-3xl font-semibold tracking-tight text-white sm:text-4xl lg:text-[2.65rem] lg:leading-[1.1]"
            >
              Sound teaching for every season on campus.
            </h2>
          </div>

          <Link
            href="/media"
            className="inline-flex min-h-12 shrink-0 items-center justify-center gap-2 self-start rounded-full bg-[var(--brand-amber-bright)] px-6 py-3 text-sm font-semibold text-[var(--brand-navy-deep)] shadow-sm transition-colors hover:bg-[var(--brand-amber-light)] sm:self-auto"
          >
            <span>Explore Message Library</span>
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </div>

        {/* Part 1: Full-Bleed Photographic Featured Sermon Card (Right-Side Text Overlay on Desktop) */}
        <article className="sermon-featured-card group relative mt-9 flex flex-col overflow-hidden rounded-[1.5rem] border border-white/15 bg-[var(--brand-navy-deep)] shadow-[0_28px_64px_-24px_rgba(0,0,0,0.58)] sm:mt-10 sm:rounded-[1.75rem] lg:min-h-[450px] lg:justify-center">
          {/* Top-left featured badge */}
          {/* <div className="absolute left-4 top-4 z-20 flex flex-wrap items-center gap-2 sm:left-6 sm:top-6 lg:left-7 lg:top-7">
            <span className="rounded-full bg-[var(--brand-amber-bright)] px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-[var(--brand-navy-deep)] shadow-sm">
              Featured Message
            </span>
          </div> */}

          {/* Mobile/tablet: clean top photo stage dissolving seamlessly into dark body; Desktop: full-bleed backdrop */}
          <div className="relative aspect-[16/11] w-full overflow-hidden lg:absolute lg:inset-0 lg:aspect-auto lg:h-full">
            <Image
              src={featured.coverImage.src}
              alt={featured.coverImage.alt}
              fill
              unoptimized={featured.coverImage.src.startsWith('/api/')}
              sizes="(max-width: 1023px) 100vw, 1240px"
              style={{ objectPosition: featured.coverImage.objectPosition }}
              className="sermon-cover-img h-full w-full object-cover"
            />

            {/* Directional scrim: seamless bottom dissolve on mobile; bright left / deep right overlay on desktop */}
            <div
              aria-hidden="true"
              className="sermon-featured-scrim pointer-events-none absolute inset-0"
            />
          </div>

          {/* Right-side overlaid editorial content panel on desktop, seamless lower stage on mobile */}
          <div className="relative z-10 -mt-8 flex flex-col justify-center space-y-5 px-6 pb-6 pt-2 sm:px-8 sm:pb-8 lg:ml-auto lg:mt-0 lg:w-[54%] lg:p-10 xl:w-[50%] xl:p-12">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[var(--brand-amber-light)]">
                {featured.event}
              </p>

              <h3 className="mt-2.5 font-serif text-[clamp(1.8rem,3vw,2.5rem)] font-semibold leading-[1.08] tracking-[-0.02em] text-white">
                {featured.title}
              </h3>

              <p className="mt-3 max-w-xl text-sm leading-relaxed text-stone-200/90 sm:text-base">
                {featured.summary}
              </p>
            </div>

            <dl className="grid grid-cols-2 gap-4 border-y border-white/15 py-3.5 text-xs text-stone-200 sm:grid-cols-2">
              <div>
                <dt className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[var(--brand-amber-light)]">
                  <User className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Speaker</span>
                </dt>
                <dd className="mt-1 font-medium text-white">{featured.speaker}</dd>
              </div>
              <div>
                <dt className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[var(--brand-amber-light)]">
                  <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Date</span>
                </dt>
                <dd className="mt-1 font-medium text-white">{featured.dateLabel}</dd>
              </div>
            </dl>

            <footer className="flex flex-wrap items-center justify-between gap-4 pt-1">
              <Link
                href={featured.isPlaceholder ? '/media' : `/media/sermons/${encodeURIComponent(featured.slug)}`}
                className="naffs-interactive-btn group/cta inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-[var(--brand-amber-bright)] px-6 py-3 text-sm font-bold text-[var(--brand-navy)] hover:bg-[var(--brand-amber-light)]"
              >
                <span>{featured.audioUrl ? 'Listen & View Notes' : 'View Message Details'}</span>
                <ArrowRight
                  className="h-4 w-4 transition-transform duration-200 group-hover/cta:translate-x-0.5"
                  aria-hidden="true"
                />
              </Link>

              <span className="inline-flex items-center gap-2 text-xs font-medium text-stone-200/85">
                <Headphones
                  className="h-4 w-4 text-[var(--brand-amber-light)]"
                  aria-hidden="true"
                />
                <span>
                  {featured.audioUrl ? 'Audio recording ready' : 'Audio archive launching soon'}
                </span>
              </span>
            </footer>
          </div>
        </article>

        {/* Part 2: Full-Width Horizontal Recent Messages Rail */}
        {recentMessages.length > 0 ? (
          <div className="mt-10 sm:mt-12">
            <div className="flex items-center justify-between gap-4">
              <h3 className="text-xs font-bold uppercase tracking-[0.18em] text-stone-300">
                Recent Messages
              </h3>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => scrollRail('prev')}
                  aria-label="Scroll recent messages left"
                  className="inline-flex h-10 w-10 touch-manipulation items-center justify-center rounded-full border border-white/20 bg-white/6 text-white transition-colors hover:border-[var(--brand-amber-light)] hover:bg-white/14"
                >
                  <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={() => scrollRail('next')}
                  aria-label="Scroll recent messages right"
                  className="inline-flex h-10 w-10 touch-manipulation items-center justify-center rounded-full border border-white/20 bg-white/6 text-white transition-colors hover:border-[var(--brand-amber-light)] hover:bg-white/14"
                >
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            </div>

            <div
              ref={railRef}
              tabIndex={0}
              role="region"
              aria-label="Recent messages — scroll horizontally to browse"
              className="sermon-rail mt-4 flex gap-4 overflow-x-auto pb-3 sm:gap-5"
            >
              {recentMessages.map((item) => (
                <article
                  key={item.id}
                  className="sermon-card group flex w-[80vw] max-w-[300px] shrink-0 snap-start flex-col overflow-hidden rounded-2xl border border-white/12 bg-white/[0.045] transition-colors hover:border-[var(--brand-amber-light)]/45 hover:bg-white/[0.08] sm:w-[308px] lg:w-[320px]"
                >
                  <Link
                    href={item.isPlaceholder ? '/media' : `/media/sermons/${encodeURIComponent(item.slug)}`}
                    className="flex h-full flex-col"
                  >
                    <div className="relative aspect-[16/10] w-full overflow-hidden bg-black/40">
                      <Image
                        src={item.coverImage.src}
                        alt={item.coverImage.alt}
                        fill
                        unoptimized={item.coverImage.src.startsWith('/api/')}
                        sizes="(max-width: 639px) 80vw, 320px"
                        style={{ objectPosition: item.coverImage.objectPosition }}
                        className="sermon-cover-img object-cover"
                      />
                      <div
                        aria-hidden="true"
                        className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[var(--brand-navy-deep)]/65 via-transparent to-transparent"
                      />
                      {/* <span className="absolute right-3 top-3 rounded-full border border-white/20 bg-black/45 px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-white/90 backdrop-blur-xs">
                        {item.audioUrl ? 'Audio' : 'Soon'}
                      </span> */}
                    </div>

                    <div className="flex flex-1 flex-col justify-between p-4 sm:p-5">
                      <div>
                        <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[var(--brand-amber-light)]">
                          {item.event}
                        </p>
                        <h4 className="mt-1.5 line-clamp-2 font-serif text-lg font-semibold leading-snug text-white group-hover:text-[var(--brand-amber-light)] transition-colors">
                          {item.title}
                        </h4>
                      </div>

                      <div className="mt-4 flex items-center justify-between gap-2 border-t border-white/10 pt-3 text-xs text-stone-300/85">
                        <span className="truncate">{item.speaker}</span>
                        <span className="shrink-0 text-stone-400">{item.dateLabel}</span>
                      </div>
                    </div>
                  </Link>
                </article>
              ))}
            </div>
          </div>
        ) : null}
      </div>
    </section>
  );
}
