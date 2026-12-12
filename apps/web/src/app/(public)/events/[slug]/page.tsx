import {
  ArrowLeft,
  ArrowRight,
  Building2,
  CalendarDays,
  CheckCircle2,
  MapPin,
  ShieldCheck,
  Ticket,
} from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ATTENDEE_ROLE_LABELS, buildCloudinaryImageUrl } from '@naffs/shared';
import { getPublicEventBySlug } from '@/lib/publicApi';

function formatNaira(kobo: number): string {
  if (!kobo) return 'Free';
  return `₦${(kobo / 100).toLocaleString('en-NG', { maximumFractionDigits: 0 })}`;
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const event = await getPublicEventBySlug(slug);
  if (!event) return { title: 'Event Not Found — NaFFS' };
  return {
    title: `${event.title} — NaFFS Events`,
    description:
      event.overview?.slice(0, 155) ||
      `${event.title} (${event.validDateRange}) at ${event.venue}.`,
  };
}

export default async function PublicEventDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const event = await getPublicEventBySlug(slug);

  if (!event) {
    notFound();
  }

  const cloudName = process.env.NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME;
  const coverUrl = event.coverImage?.publicId
    ? buildCloudinaryImageUrl(cloudName, event.coverImage.publicId, { width: 1400 })
    : null;

  return (
    <div className="bg-[var(--surface-ivory)] pt-28 pb-20 sm:pt-32 sm:pb-24">
      <div className="mx-auto max-w-7xl px-4 sm:px-5">
        <Link
          href="/events"
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-[var(--brand-navy)] hover:underline"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          <span>Back to All Events</span>
        </Link>

        {/* Hero Banner */}
        <section className="relative mt-6 overflow-hidden rounded-[1.75rem] bg-[var(--brand-navy)] p-7 text-[var(--surface-ivory)] shadow-[0_24px_60px_-24px_rgba(34,3,7,0.55)] sm:p-10 lg:p-12">
          {coverUrl ? (
            <>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={coverUrl}
                alt={event.coverImage?.altText || event.title}
                className="absolute inset-0 h-full w-full object-cover opacity-35"
              />
              <div
                aria-hidden="true"
                className="absolute inset-0 bg-gradient-to-r from-[var(--brand-navy-deep)] via-[var(--brand-navy)]/85 to-[var(--brand-navy)]/55"
              />
            </>
          ) : null}

          <div className="relative z-10 max-w-3xl space-y-4">
            <div className="flex flex-wrap items-center gap-2.5">
              <span className="rounded-full border border-[var(--brand-amber-bright)]/40 bg-[var(--brand-navy-deep)]/85 px-3.5 py-1 font-mono text-xs font-bold tracking-wider text-[var(--brand-amber-light)]">
                {event.shortCode}
              </span>
              <span
                className={`rounded-full px-3.5 py-1 text-xs font-bold ${
                  event.registrationOpen
                    ? 'bg-emerald-500/20 text-emerald-100 ring-1 ring-emerald-300/40'
                    : 'bg-amber-500/20 text-amber-100 ring-1 ring-amber-300/40'
                }`}
              >
                {event.registrationOpen ? 'Registration Open' : 'Registration Currently Paused'}
              </span>
            </div>

            <h1 className="font-serif text-[clamp(2rem,4.4vw,3.3rem)] font-semibold leading-[1.06] tracking-[-0.025em] text-white">
              {event.title}
            </h1>

            {event.theme ? (
              <p className="text-base font-medium italic text-[var(--brand-amber-light)] sm:text-lg">
                Theme: “{event.theme}”
              </p>
            ) : null}

            <dl className="flex flex-wrap gap-x-6 gap-y-2 pt-2 text-sm text-stone-100">
              <div className="flex items-center gap-2">
                <CalendarDays
                  className="h-4 w-4 text-[var(--brand-amber-light)]"
                  aria-hidden="true"
                />
                <dt className="visually-hidden">Dates</dt>
                <dd className="font-semibold">{event.validDateRange}</dd>
              </div>
              <div className="flex items-center gap-2">
                <MapPin className="h-4 w-4 text-[var(--brand-amber-light)]" aria-hidden="true" />
                <dt className="visually-hidden">Venue</dt>
                <dd>{event.venue}</dd>
              </div>
            </dl>
          </div>
        </section>

        {/* Body Grid */}
        <div className="mt-10 grid gap-8 lg:grid-cols-12">
          <div className="space-y-8 lg:col-span-7">
            {event.overview ? (
              <section className="rounded-2xl border border-[var(--border-subtle)] bg-white p-6 sm:p-8">
                <h2 className="font-serif text-2xl font-semibold text-[var(--brand-navy)]">
                  About This Gathering
                </h2>
                <p className="mt-3 whitespace-pre-line text-sm leading-relaxed text-[var(--text-secondary)] sm:text-base">
                  {event.overview}
                </p>
              </section>
            ) : null}

            {event.accommodationInfo || event.travelInfo ? (
              <section className="grid gap-5 sm:grid-cols-2">
                {event.accommodationInfo ? (
                  <div className="rounded-2xl border border-[var(--border-subtle)] bg-white p-6">
                    <h2 className="flex items-center gap-2 text-base font-bold text-[var(--brand-navy)]">
                      <Building2
                        className="h-4 w-4 text-[var(--brand-amber)]"
                        aria-hidden="true"
                      />
                      Accommodation
                    </h2>
                    <p className="mt-2 whitespace-pre-line text-sm leading-relaxed text-[var(--text-secondary)]">
                      {event.accommodationInfo}
                    </p>
                  </div>
                ) : null}

                {event.travelInfo ? (
                  <div className="rounded-2xl border border-[var(--border-subtle)] bg-white p-6">
                    <h2 className="flex items-center gap-2 text-base font-bold text-[var(--brand-navy)]">
                      <MapPin className="h-4 w-4 text-[var(--brand-amber)]" aria-hidden="true" />
                      Arrival &amp; Travel
                    </h2>
                    <p className="mt-2 whitespace-pre-line text-sm leading-relaxed text-[var(--text-secondary)]">
                      {event.travelInfo}
                    </p>
                  </div>
                ) : null}
              </section>
            ) : null}

            {/* Registration Fee Breakdown */}
            <section className="rounded-2xl border border-[var(--border-subtle)] bg-white p-6 sm:p-8">
              <h2 className="font-serif text-2xl font-semibold text-[var(--brand-navy)]">
                {event.ticketCategories.length > 1 ? 'Registration Categories' : 'Registration Fee'}
              </h2>

              {event.ticketCategories.length <= 1 ? (
                <div className="mt-4 flex flex-wrap items-center justify-between gap-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-ivory)] p-5">
                  <div className="space-y-1">
                    <h3 className="text-base font-bold text-[var(--brand-navy)]">
                      General Attendance
                    </h3>
                    <p className="text-xs text-[var(--text-secondary)]">
                      Open to Students / Participants, Alumni, and Volunteers.
                    </p>
                  </div>
                  <p className="text-2xl font-bold text-[var(--brand-navy)]">
                    {formatNaira(event.ticketCategories[0]?.priceKobo ?? 0)}
                  </p>
                </div>
              ) : (
                <>
                  <p className="mt-1 text-sm text-[var(--text-secondary)]">
                    Select your role during registration to see eligible pass options.
                  </p>
                  <div className="mt-5 space-y-3">
                    {event.ticketCategories.map((cat) => (
                      <div
                        key={cat.id}
                        className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-ivory)] p-4"
                      >
                        <div className="space-y-1">
                          <h3 className="text-base font-bold text-[var(--brand-navy)]">
                            {cat.name}
                          </h3>
                          {cat.description ? (
                            <p className="text-xs text-[var(--text-secondary)]">
                              {cat.description}
                            </p>
                          ) : null}
                          <div className="flex flex-wrap gap-1.5 pt-1">
                            {cat.allowedRoles.length === 0 ? (
                              <span className="rounded-full border border-[var(--border-subtle)] bg-white px-2.5 py-0.5 text-[11px] font-semibold text-[var(--text-secondary)]">
                                Open to all roles
                              </span>
                            ) : (
                              cat.allowedRoles.map((role) => (
                                <span
                                  key={role}
                                  className="rounded-full border border-[var(--brand-navy)]/20 bg-white px-2.5 py-0.5 text-[11px] font-semibold text-[var(--brand-navy)]"
                                >
                                  {ATTENDEE_ROLE_LABELS[role]}
                                </span>
                              ))
                            )}
                          </div>
                        </div>

                        <div className="text-right">
                          <p className="text-lg font-bold text-[var(--brand-navy)]">
                            {formatNaira(cat.priceKobo)}
                          </p>
                          {cat.remaining !== null ? (
                            <p className="text-xs font-medium text-[var(--text-secondary)]">
                              {cat.remaining > 0 ? `${cat.remaining} seats left` : 'Sold out'}
                            </p>
                          ) : null}
                        </div>
                      </div>
                    ))}
                  </div>
                </>
              )}
            </section>
          </div>

          {/* Right Sidebar CTA */}
          <aside className="lg:col-span-5">
            <div className="sticky top-28 space-y-5 rounded-2xl border border-[var(--border-subtle)] bg-white p-6 shadow-[0_18px_44px_-24px_rgba(54,7,12,0.28)] sm:p-7">
              <div className="space-y-2">
                <p className="text-xs font-bold uppercase tracking-[0.16em] text-[var(--brand-amber)]">
                  Individual Registration
                </p>
                <h2 className="font-serif text-2xl font-semibold text-[var(--brand-navy)]">
                  {event.registrationOpen
                    ? 'Reserve your spot now'
                    : 'Registration is currently paused'}
                </h2>
                <p className="text-sm leading-relaxed text-[var(--text-secondary)]">
                  {event.registrationOpen
                    ? 'Complete your registration online to receive your official NaFFS Event Pass.'
                    : 'The organizers have temporarily paused registration for this event. Check back soon or retrieve an already-issued ticket pass below.'}
                </p>
              </div>

              {event.registrationOpen ? (
                <Link
                  href={`/events/${event.slug}/register`}
                  className="naffs-interactive-btn inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-[var(--brand-navy)] px-6 py-3 text-sm font-bold text-white hover:bg-[var(--brand-navy-soft)]"
                >
                  <span>Proceed to Registration</span>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Link>
              ) : (
                <div className="rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-xs font-medium text-amber-950">
                  Registration window is paused by the National Secretariat. Already registered
                  attendees can still retrieve their pass.
                </div>
              )}

              <ul className="space-y-2.5 border-t border-[var(--border-subtle)] pt-4 text-xs text-[var(--text-secondary)]">
                <li className="flex items-start gap-2">
                  <CheckCircle2
                    className="mt-0.5 h-4 w-4 shrink-0 text-[var(--brand-amber)]"
                    aria-hidden="true"
                  />
                  <span>Supports Student / Participant, Alumni, and Volunteer roles</span>
                </li>
                <li className="flex items-start gap-2">
                  <ShieldCheck
                    className="mt-0.5 h-4 w-4 shrink-0 text-[var(--brand-amber)]"
                    aria-hidden="true"
                  />
                  <span>Fast check-in at the venue using your event pass</span>
                </li>
                <li className="flex items-start gap-2">
                  <Ticket
                    className="mt-0.5 h-4 w-4 shrink-0 text-[var(--brand-amber)]"
                    aria-hidden="true"
                  />
                  <span>Downloadable PDF pass &amp; instant WhatsApp share on completion</span>
                </li>
              </ul>

              <div className="border-t border-[var(--border-subtle)] pt-4">
                <Link
                  href="/events/ticket"
                  className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-ivory)] px-4 py-2.5 text-xs font-semibold text-[var(--brand-navy)] hover:bg-[var(--surface-muted)]"
                >
                  <Ticket className="h-3.5 w-3.5 text-[var(--brand-amber)]" aria-hidden="true" />
                  <span>Already registered? Retrieve your ticket pass</span>
                </Link>
              </div>
            </div>
          </aside>
        </div>
      </div>
    </div>
  );
}
