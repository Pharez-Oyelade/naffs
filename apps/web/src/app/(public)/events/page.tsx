import { ArrowRight, CalendarDays, MapPin, Ticket, Users } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { buildCloudinaryImageUrl } from '@naffs/shared';
import { getPublicEvents } from '@/lib/publicApi';

export const metadata: Metadata = {
  title: 'Events & Gatherings — NaFFS',
  description:
    'Explore upcoming NaFFS national gatherings, Leadership Summits, and Global Students’ Congresses. Register online and receive your official event pass.',
};

function formatEventFee(kobos: number[]): string {
  if (kobos.length === 0) return 'Free';
  const unique = Array.from(new Set(kobos));
  const min = Math.min(...unique);
  if (unique.length === 1) {
    return min <= 0
      ? 'Free'
      : `₦${(min / 100).toLocaleString('en-NG', { maximumFractionDigits: 0 })}`;
  }
  if (min <= 0) return 'Free / Paid options';
  return `From ₦${(min / 100).toLocaleString('en-NG', { maximumFractionDigits: 0 })}`;
}

export default async function PublicEventsPage() {
  const events = await getPublicEvents();
  const cloudName = process.env.NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME;

  return (
    <div className="bg-[var(--surface-ivory)] pt-28 pb-20 sm:pt-32 sm:pb-24">
      <div className="mx-auto max-w-7xl px-4 sm:px-5">
        {/* Editorial Header */}
        <header className="flex flex-col justify-between gap-6 border-b border-[var(--border-subtle)] pb-10 lg:flex-row lg:items-end">
          <div className="max-w-2xl">
            <p className="text-xs font-bold uppercase tracking-[0.18em] text-[var(--brand-amber)]">
              National &amp; Zonal Gatherings
            </p>
            <h1 className="mt-3 font-serif text-[clamp(2.2rem,4.6vw,3.5rem)] font-semibold leading-[1.06] tracking-[-0.025em] text-[var(--brand-navy)]">
              Gather with the fellowship across Nigeria.
            </h1>
            <p className="mt-4 text-base leading-relaxed text-[var(--text-secondary)]">
              Register as a Student / Participant, Alumni, or Volunteer and receive your official
              event pass for fast check-in at camp.
            </p>
          </div>

          <div className="flex shrink-0 flex-wrap items-center gap-3">
            <Link
              href="/events/ticket"
              className="inline-flex min-h-12 items-center gap-2 rounded-xl border border-[var(--brand-navy)]/25 bg-white px-5 py-3 text-sm font-semibold text-[var(--brand-navy)] transition-colors hover:bg-[var(--surface-muted)]"
            >
              <Ticket className="h-4 w-4 text-[var(--brand-amber)]" aria-hidden="true" />
              <span>Retrieve My Ticket Pass</span>
            </Link>
          </div>
        </header>

        {/* Published Events Grid */}
        {events.length === 0 ? (
          <section className="mt-12 rounded-[1.75rem] border border-[var(--border-subtle)] bg-white p-8 sm:p-12">
            <div className="max-w-xl space-y-3">
              <p className="text-xs font-bold uppercase tracking-[0.16em] text-[var(--brand-amber)]">
                Next Window Opening Soon
              </p>
              <h2 className="font-serif text-2xl font-semibold text-[var(--brand-navy)] sm:text-3xl">
                No active public registration window right now.
              </h2>
              <p className="text-sm leading-relaxed text-[var(--text-secondary)] sm:text-base">
                As soon as the National Secretariat opens registration for the upcoming Global
                Students’ Congress or Leadership Summit, full details and instant ticket
                registration will appear right here.
              </p>
              <div className="flex flex-wrap gap-3 pt-3">
                <Link
                  href="/fellowships"
                  className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-[var(--brand-navy)] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[var(--brand-navy-soft)]"
                >
                  <span>Find Your Campus Fellowship</span>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Link>
                <Link
                  href="/events/ticket"
                  className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-ivory)] px-5 py-2.5 text-sm font-semibold text-[var(--brand-navy)] hover:bg-[var(--surface-muted)]"
                >
                  <span>Already Registered? Retrieve Pass</span>
                </Link>
              </div>
            </div>
          </section>
        ) : (
          <div className="mt-12 grid gap-7 md:grid-cols-2">
            {events.map((ev) => {
              const priceSummary = formatEventFee(ev.ticketCategories.map((c) => c.priceKobo));
              const coverUrl = ev.coverImage?.publicId
                ? buildCloudinaryImageUrl(cloudName, ev.coverImage.publicId, { width: 1000 })
                : null;

              return (
                <article
                  key={ev.id}
                  className="flex flex-col overflow-hidden rounded-[1.5rem] border border-[var(--border-subtle)] bg-white shadow-[0_14px_40px_-24px_rgba(54,7,12,0.28)]"
                >
                  <div className="relative flex min-h-[190px] flex-col justify-between bg-[var(--brand-navy)] p-6 text-white">
                    {coverUrl ? (
                      <>
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={coverUrl}
                          alt={ev.coverImage?.altText || ev.title}
                          className="absolute inset-0 h-full w-full object-cover opacity-40"
                        />
                        <div
                          aria-hidden="true"
                          className="absolute inset-0 bg-gradient-to-t from-[var(--brand-navy-deep)] via-[var(--brand-navy)]/75 to-[var(--brand-navy)]/45"
                        />
                      </>
                    ) : null}

                    <div className="relative z-10 flex flex-wrap items-center justify-between gap-2">
                      <span className="rounded-full border border-white/25 bg-[var(--brand-navy-deep)]/80 px-3 py-1 font-mono text-xs font-bold tracking-wider text-[var(--brand-amber-light)]">
                        {ev.shortCode}
                      </span>

                      <span
                        className={`rounded-full px-3 py-1 text-xs font-bold ${
                          ev.registrationOpen
                            ? 'bg-emerald-500/20 text-emerald-100 ring-1 ring-emerald-300/40'
                            : 'bg-amber-500/20 text-amber-100 ring-1 ring-amber-300/40'
                        }`}
                      >
                        {ev.registrationOpen ? 'Registration Open' : 'Registration Paused'}
                      </span>
                    </div>

                    <div className="relative z-10 mt-6">
                      <h2 className="font-serif text-2xl font-semibold leading-tight text-white">
                        {ev.title}
                      </h2>
                      {ev.theme ? (
                        <p className="mt-1 text-xs font-medium italic text-[var(--brand-amber-light)]">
                          “{ev.theme}”
                        </p>
                      ) : null}
                    </div>
                  </div>

                  <div className="flex flex-1 flex-col justify-between gap-5 p-6">
                    <div className="space-y-4">
                      {ev.overview ? (
                        <p className="line-clamp-3 text-sm leading-relaxed text-[var(--text-secondary)]">
                          {ev.overview}
                        </p>
                      ) : null}

                      <dl className="space-y-2 border-t border-[var(--border-subtle)] pt-4 text-xs text-[var(--text-secondary)]">
                        <div className="flex items-center gap-2">
                          <CalendarDays
                            className="h-4 w-4 shrink-0 text-[var(--brand-amber)]"
                            aria-hidden="true"
                          />
                          <dt className="visually-hidden">Dates</dt>
                          <dd className="font-semibold text-[var(--text-primary)]">
                            {ev.validDateRange}
                          </dd>
                        </div>
                        <div className="flex items-center gap-2">
                          <MapPin
                            className="h-4 w-4 shrink-0 text-[var(--brand-amber)]"
                            aria-hidden="true"
                          />
                          <dt className="visually-hidden">Venue</dt>
                          <dd>{ev.venue}</dd>
                        </div>
                        <div className="flex items-center gap-2">
                          <Users
                            className="h-4 w-4 shrink-0 text-[var(--brand-amber)]"
                            aria-hidden="true"
                          />
                          <dt className="visually-hidden">Registration Fee</dt>
                          <dd>
                            Registration:{' '}
                            <strong className="text-[var(--brand-navy)]">{priceSummary}</strong>
                          </dd>
                        </div>
                      </dl>
                    </div>

                    <div className="flex flex-wrap items-center gap-3 pt-2">
                      {ev.registrationOpen ? (
                        <Link
                          href={`/events/${ev.slug}/register`}
                          className="naffs-interactive-btn inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-xl bg-[var(--brand-navy)] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[var(--brand-navy-soft)]"
                        >
                          <span className="inline-flex items-center gap-1">
                            Register <span className="hidden md:inline">Now</span>
                          </span>
                          <ArrowRight className="h-4 w-4" aria-hidden="true" />
                        </Link>
                      ) : null}

                      <Link
                        href={`/events/${ev.slug}`}
                        className="inline-flex min-h-11 flex-1 items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-ivory)] px-5 py-2.5 text-sm font-semibold text-[var(--brand-navy)] transition-colors hover:bg-[var(--surface-muted)]"
                      >
                        View Details
                      </Link>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
