import { ArrowRight, MapPin, Users } from 'lucide-react';
import Image from 'next/image';
import Link from 'next/link';
import { buildCloudinaryImageUrl } from '@naffs/shared';
import type { PublicEventItem } from '@/lib/publicApi';

export interface MajorEventFeature {
  id: string;
  chapter: string;
  tag: string;
  title: string;
  description: string;
  timingLabel: string;
  audienceLabel: string;
  locationLabel: string;
  ctaLabel: string;
  ctaHref: string;
  image: {
    src: string;
    alt: string;
    width: number;
    height: number;
    objectPosition?: string;
  };
}

const DEFAULT_MAJOR_EVENTS: [MajorEventFeature, MajorEventFeature] = [
  {
    id: 'global-students-congress',
    chapter: '01',
    tag: 'Flagship Annual Gathering',
    title: 'Global Students’ Congress',
    description:
      'Four unhurried days of worship, scripture teaching, and cross-campus fellowship where Foursquare students from across Nigeria and beyond gather as one family.',
    timingLabel: 'Annual National Edition',
    audienceLabel: 'Individual & Campus Fellowships',
    locationLabel: 'National Camp Grounds',
    ctaLabel: 'See Congress Details',
    ctaHref: '/events',
    image: {
      src: '/images/hero/Day 3 Morning-105.webp',
      alt: 'Four smiling NaFFS students in Global Students Congress tees standing together outdoors on campus grounds',
      width: 5293,
      height: 3495,
      objectPosition: 'center 22%',
    },
  },
  {
    id: 'national-leadership-summit',
    chapter: '02',
    tag: 'Leadership & Campus Equipping',
    title: 'Leadership Summit',
    description:
      'Focused workshops, prayer, and practical strategy sessions equipping campus presidents, unit leaders, and emerging student voices across every state and zone.',
    timingLabel: 'Upcoming Zonal & National Tracks',
    audienceLabel: 'Campus Executives & Members',
    locationLabel: 'Foursquare Camp, Ajebo',
    ctaLabel: 'Explore Summit & Events',
    ctaHref: '/events',
    image: {
      src: '/images/hero/Media- 3.webp',
      alt: 'NaFFS student leader engaged in a candid moment during a congress hall session',
      width: 4913,
      height: 3509,
      objectPosition: 'center 18%',
    },
  },
];

const MAX_HOME_EVENT_OVERVIEW_CHARS = 180;

function truncateEventOverview(text: string, maxLength = MAX_HOME_EVENT_OVERVIEW_CHARS): string {
  const normalized = text.replace(/\s+/g, ' ').trim();
  if (normalized.length <= maxLength) return normalized;
  const slice = normalized.slice(0, maxLength);
  const lastSpace = slice.lastIndexOf(' ');
  const cutoff = lastSpace > maxLength * 0.6 ? lastSpace : maxLength;
  return `${slice.slice(0, cutoff).replace(/[.,;:!?-]+$/, '')}…`;
}

function mapLiveEventToFeature(
  live: PublicEventItem,
  fallback: MajorEventFeature,
): MajorEventFeature {
  const cloudName = process.env.NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME;
  const coverSrc = live.coverImage?.publicId
    ? buildCloudinaryImageUrl(cloudName, live.coverImage.publicId, { width: 1200 })
    : fallback.image.src;
  const rawOverview = live.overview?.trim();

  return {
    id: live.id,
    chapter: fallback.chapter,
    tag: live.registrationOpen ? `Registration Open · ${live.shortCode}` : live.shortCode,
    title: live.title,
    description: rawOverview ? truncateEventOverview(rawOverview) : fallback.description,
    timingLabel: live.validDateRange,
    audienceLabel: 'Students, Alumni & Volunteers',
    locationLabel: live.venue,
    ctaLabel: live.registrationOpen ? 'Register Now' : 'View Event Details',
    ctaHref: live.registrationOpen ? `/events/${live.slug}/register` : `/events/${live.slug}`,
    image: live.coverImage?.publicId
      ? {
          src: coverSrc,
          alt: live.coverImage.altText,
          width: live.coverImage.width,
          height: live.coverImage.height,
          objectPosition: 'center',
        }
      : fallback.image,
  };
}

export function UpcomingEventsSection({
  events = DEFAULT_MAJOR_EVENTS,
  liveEvents = [],
}: {
  events?: [MajorEventFeature, MajorEventFeature];
  liveEvents?: PublicEventItem[];
}) {
  const resolvedFlagship = liveEvents[0]
    ? mapLiveEventToFeature(liveEvents[0], events[0])
    : events[0];
  const resolvedCompanion = liveEvents[1]
    ? mapLiveEventToFeature(liveEvents[1], events[1])
    : events[1];

  const flagship = resolvedFlagship;
  const companion = resolvedCompanion;

  return (
    <section
      id="upcoming-events"
      aria-labelledby="upcoming-events-heading"
      className="naffs-events-band relative w-full overflow-x-clip bg-[var(--brand-navy)] py-20 text-[var(--surface-ivory)] sm:py-24 lg:py-28"
    >
      {/* Subtle warm radial glow anchoring the dark architectural band */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-80 bg-[radial-gradient(ellipse_65%_55%_at_50%_0%,rgb(var(--brand-glow-rgb)/0.16),transparent_72%)]"
      />

      <div className="relative mx-auto max-w-7xl px-4 sm:px-5">
        {/* Asymmetric editorial intro row */}
        <div className="grid items-end gap-6 lg:grid-cols-12 lg:gap-10">
          <div className="lg:col-span-7">
            {/* <p className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.18em] text-[#fbbf24]">
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Two Flagship Gatherings Ahead</span>
            </p> */}
            <h2
              id="upcoming-events-heading"
              className="mt-4 font-serif text-[clamp(2.1rem,4.4vw,3.4rem)] font-semibold leading-[1.07] tracking-[-0.025em] text-[var(--surface-ivory)] text-balance"
            >
              Moments the whole family gathers for.
            </h2>
          </div>

          <div className="lg:col-span-5 lg:pb-1">
            <p className="text-base leading-relaxed text-stone-200/90">
              Across universities, polytechnics, and colleges in all 36 states, students set aside
              these landmark gatherings to worship, sharpen their calling, and build relationships
              that outlast campus. Come with your fellowship or join on your own.
            </p>
          </div>
        </div>

        {/* Asymmetric two-experience editorial showcase */}
        <div className="mt-12 grid gap-6 lg:mt-14 lg:grid-cols-12 lg:gap-7">
          {/* Experience 01: Full-bleed photographic flagship monolith */}
          <article className="event-feature-card event-feature-card--flagship group relative flex min-h-[500px] flex-col justify-end overflow-hidden rounded-[1.75rem] border border-white/15 bg-[var(--brand-navy-deep)] shadow-[0_28px_64px_-24px_rgba(0,0,0,0.55)] sm:min-h-[530px] sm:justify-between lg:col-span-7 lg:min-h-[580px]">
            <Image
              src={flagship.image.src}
              alt={flagship.image.alt}
              width={flagship.image.width}
              height={flagship.image.height}
              sizes="(max-width: 1023px) 96vw, 58vw"
              loading="lazy"
              style={{ objectPosition: flagship.image.objectPosition ?? 'center' }}
              className="event-feature-img absolute inset-0 h-full w-full object-cover"
            />

            {/* Balanced bottom-up scrim keeping faces luminous above while ensuring high contrast on lower copy */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[var(--brand-navy-deep)] via-[var(--brand-navy-deep)]/82 via-44% to-transparent sm:via-[var(--brand-navy-deep)]/74 sm:via-42% sm:to-[var(--brand-navy-deep)]/15"
            />

            <header className="relative z-10 hidden items-center justify-between gap-3 p-6 sm:flex sm:p-8">
              {/* <span className="inline-flex items-center gap-2 rounded-full border border-white/20 bg-[#071529]/65 px-3.5 py-1.5 text-xs font-semibold tracking-wide text-[var(--surface-ivory)] backdrop-blur-md">
                <span className="font-mono text-[#fbbf24]">{flagship.chapter}</span>
                <span aria-hidden="true" className="text-white/35">
                  /
                </span>
                <span>{flagship.tag}</span>
              </span> */}
            </header>

            <div className="relative z-10 mt-auto space-y-5 p-6 pt-52 sm:p-8 sm:pt-20">
              <div>
                <h3 className="font-serif text-[clamp(1.85rem,3vw,2.55rem)] font-semibold leading-[1.08] tracking-[-0.02em] text-white">
                  {flagship.title}
                </h3>
                <p className="mt-3 line-clamp-3 max-w-xl text-sm leading-relaxed text-slate-200 sm:text-base">
                  {flagship.description}
                </p>
              </div>

              <dl className="hidden gap-3 border-y border-white/15 py-4 text-xs text-stone-200 sm:grid sm:grid-cols-3">
                <div>
                  <dt className="text-[11px] font-semibold uppercase tracking-wider text-[var(--brand-amber-light)]">
                    Cadence
                  </dt>
                  <dd className="mt-0.5 font-medium text-white">{flagship.timingLabel}</dd>
                </div>
                <div>
                  <dt className="text-[11px] font-semibold uppercase tracking-wider text-[var(--brand-amber-light)]">
                    Attendance
                  </dt>
                  <dd className="mt-0.5 font-medium text-white">{flagship.audienceLabel}</dd>
                </div>
                <div>
                  <dt className="text-[11px] font-semibold uppercase tracking-wider text-[var(--brand-amber-light)]">
                    Setting
                  </dt>
                  <dd className="mt-0.5 font-medium text-white">{flagship.locationLabel}</dd>
                </div>
              </dl>

              <footer className="flex flex-wrap items-center justify-between gap-4 pt-1">
                <Link
                  href={flagship.ctaHref}
                  className="naffs-interactive-btn group/cta inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-[var(--brand-amber-bright)] px-6 py-3 text-sm font-bold text-[var(--brand-navy)] hover:bg-[var(--brand-amber-light)]"
                >
                  <span>{flagship.ctaLabel}</span>
                  <span className="visually-hidden"> for {flagship.title}</span>
                  <ArrowRight
                    className="h-4 w-4 transition-transform duration-200 group-hover/cta:translate-x-0.5"
                    aria-hidden="true"
                  />
                </Link>
                <span className="text-xs font-medium text-stone-200/85">
                  Registration window announced here first
                </span>
              </footer>
            </div>
          </article>

          {/* Experience 02: Contrasting warm ivory editorial split feature */}
          <article className="event-feature-card event-feature-card--companion group flex flex-col overflow-hidden rounded-[1.75rem] border border-white/12 bg-[var(--surface-ivory)] text-[var(--brand-navy)] shadow-[0_28px_64px_-24px_rgba(0,0,0,0.48)] lg:col-span-5">
            <div className="relative aspect-[16/10] w-full overflow-hidden bg-[var(--surface-muted)] lg:aspect-[5/4] lg:max-h-[268px]">
              <Image
                src={companion.image.src}
                alt={companion.image.alt}
                width={companion.image.width}
                height={companion.image.height}
                sizes="(max-width: 1023px) 96vw, 40vw"
                loading="lazy"
                style={{ objectPosition: companion.image.objectPosition ?? 'center' }}
                className="event-feature-img h-full w-full object-cover"
              />
              {/* <span className="absolute left-5 top-5 inline-flex items-center gap-1.5 rounded-full bg-[var(--surface-ivory)]/92 px-3 py-1 text-xs font-bold text-[var(--brand-navy)] shadow-xs backdrop-blur-sm">
                <span className="font-mono text-[var(--brand-amber)]">{companion.chapter}</span>
                <span aria-hidden="true" className="text-[var(--brand-navy)]/30">
                  /
                </span>
                <span>Major Gathering</span>
              </span> */}
            </div>

            <div className="event-companion-body flex flex-1 flex-col justify-between gap-6 p-6 sm:p-8">
              <div className="space-y-3">
                {/* <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[var(--brand-amber)]">
                  {companion.tag}
                </p> */}
                <h3 className="font-serif text-[clamp(1.6rem,2.4vw,2.05rem)] font-semibold leading-[1.12] tracking-[-0.02em] text-[var(--brand-navy)]">
                  {companion.title}
                </h3>
                <p className="line-clamp-3 text-sm leading-relaxed text-[var(--text-secondary)] sm:text-[15px]">
                  {companion.description}
                </p>
              </div>

              <div className="space-y-5">
                <ul className="space-y-2 border-t border-[var(--brand-navy)]/12 pt-4 text-xs font-medium text-[var(--text-secondary)]">
                  <li className="flex items-center gap-2">
                    <Users
                      className="h-3.5 w-3.5 shrink-0 text-[var(--brand-amber)]"
                      aria-hidden="true"
                    />
                    <span>{companion.audienceLabel}</span>
                  </li>
                  <li className="flex items-start sm:items-center gap-2">
                    <MapPin
                      className="h-3.5 w-3.5 shrink-0 text-[var(--brand-amber)]"
                      aria-hidden="true"
                    />
                    <span>
                      {companion.locationLabel} · {companion.timingLabel}
                    </span>
                  </li>
                </ul>

                <footer>
                  <Link
                    href={companion.ctaHref}
                    className="naffs-interactive-btn group/cta inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-[var(--brand-navy)] px-5 py-3 text-sm font-semibold text-white hover:bg-[var(--brand-navy-soft)] sm:w-auto"
                  >
                    <span>{companion.ctaLabel}</span>
                    <span className="visually-hidden"> for {companion.title}</span>
                    <ArrowRight
                      className="h-4 w-4 transition-transform duration-200 group-hover/cta:translate-x-0.5"
                      aria-hidden="true"
                    />
                  </Link>
                </footer>
              </div>
            </div>
          </article>
        </div>

        {/* Quiet community participation reassurance strip */}
        <div className="mt-10 flex flex-col gap-3 border-t border-white/15 pt-7 text-sm text-stone-200/90 sm:flex-row sm:items-center sm:justify-between">
          <p className="max-w-2xl leading-relaxed">
            Whether you are traveling with a full campus delegation or registering on your own,
            every participant receives an instant event pass for fast gate check-in.
          </p>
          <p className="shrink-0 text-xs font-semibold uppercase tracking-[0.14em] text-[var(--brand-amber-light)]">
            All 36 States &amp; FCT Invited
          </p>
        </div>
      </div>
    </section>
  );
}
