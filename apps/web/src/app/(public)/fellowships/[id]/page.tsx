import {
  ArrowLeft,
  Building2,
  CalendarClock,
  CheckCircle2,
  ExternalLink,
  Mail,
  MapPin,
  MessageCircle,
  Phone,
} from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ConnectChapterButton } from '@/components/public/FellowshipModals';
import { getPublicFellowshipById } from '@/lib/publicApi';

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  const { id } = await params;
  const fellowship = await getPublicFellowshipById(id);
  if (!fellowship) return { title: 'Fellowship Not Found — NaFFS' };
  const instName = fellowship.institutionId?.name ?? 'Campus Fellowship';
  const stateName = fellowship.stateId?.name ?? 'Nigeria';
  return {
    title: `${instName}${fellowship.campusName ? ` (${fellowship.campusName})` : ''} — NaFFS`,
    description:
      fellowship.about?.slice(0, 155) ||
      `Connect with the Foursquare Students Fellowship at ${instName}, ${stateName}.`,
  };
}

export default async function FellowshipDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const fellowship = await getPublicFellowshipById(id);

  if (!fellowship) {
    notFound();
  }

  const institutionName = fellowship.institutionId?.name ?? 'Campus Fellowship';
  const institutionAbbr = fellowship.institutionId?.abbreviation ?? null;
  const institutionType = fellowship.institutionId?.type?.replace(/_/g, ' ') ?? 'Institution';
  const stateName = fellowship.stateId?.name ?? 'Nigeria';
  const stateSlug = fellowship.stateId?.slug ?? '';
  const meeting = fellowship.meetingInfo;
  const channels = fellowship.publicChannels;
  const schedules =
    meeting?.schedules && meeting.schedules.length > 0
      ? meeting.schedules
      : meeting?.days || meeting?.time
        ? [
            {
              label: 'Weekly Fellowship',
              day: meeting.days || 'Weekly',
              time: meeting.time || 'Check with chapter',
              venue: null,
            },
          ]
        : [];
  const headerLocation = [meeting?.venue, fellowship.campusName, stateName]
    .filter(Boolean)
    .join(' · ');

  return (
    <div className="bg-[var(--surface-ivory)] pt-28 pb-20 sm:pt-32 sm:pb-24">
      <div className="mx-auto max-w-5xl px-4 sm:px-5">
        <Link
          href={stateSlug ? `/fellowships?state=${encodeURIComponent(stateSlug)}` : '/fellowships'}
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-[var(--brand-navy)] hover:underline"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          <span>Back to {stateSlug ? `${stateName} Fellowships` : 'Find a Fellowship'}</span>
        </Link>

        {/* Crest Oxblood Chapter Header */}
        <header className="mt-6 rounded-[1.75rem] bg-[var(--brand-navy)] p-7 text-[var(--surface-ivory)] shadow-[0_24px_56px_-24px_rgba(34,3,7,0.5)] sm:p-10">
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--brand-amber-bright)]/40 bg-[var(--brand-navy-deep)]/85 px-3.5 py-1 text-xs font-bold text-[var(--brand-amber-light)]">
              <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{stateName}</span>
            </span>

            <span className="rounded-full border border-white/20 bg-white/10 px-3 py-1 text-xs font-semibold capitalize text-stone-100">
              {institutionType}
            </span>

            {fellowship.verified ? (
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/20 px-3 py-1 text-xs font-bold text-emerald-100 ring-1 ring-emerald-300/40">
                <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Verified NaFFS Chapter</span>
              </span>
            ) : null}
          </div>

          <h1 className="mt-4 font-serif text-[clamp(2rem,4.2vw,3.1rem)] font-semibold leading-[1.08] tracking-[-0.025em] text-white">
            {institutionName}
            {institutionAbbr ? (
              <span className="ml-3 inline-block align-middle rounded-lg border border-[var(--brand-amber-bright)]/40 bg-[var(--brand-navy-deep)]/85 px-2.5 py-1 font-mono text-sm font-bold tracking-wider text-[var(--brand-amber-light)]">
                {institutionAbbr}
              </span>
            ) : null}
          </h1>

          {fellowship.campusName ? (
            <p className="mt-2 flex items-center gap-2 text-sm font-semibold uppercase tracking-[0.12em] text-[var(--brand-amber-light)]">
              <Building2 className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{fellowship.campusName}</span>
            </p>
          ) : null}

          <div className="mt-4 inline-flex max-w-2xl items-start gap-2.5 rounded-xl border border-white/15 bg-[var(--brand-navy-deep)]/65 px-4 py-2.5 text-sm text-stone-100">
            <MapPin
              className="mt-0.5 h-4 w-4 shrink-0 text-[var(--brand-amber-light)]"
              aria-hidden="true"
            />
            <div>
              <span className="text-[10px] font-bold uppercase tracking-[0.14em] text-[var(--brand-amber-light)]">
                Fellowship Location
              </span>
              <p className="font-medium leading-snug text-white">{headerLocation}</p>
            </div>
          </div>
        </header>

        {/* Content & Contact Grid */}
        <div className="mt-8 grid gap-8 lg:grid-cols-12">
          <div className="space-y-6 lg:col-span-7">
            <section className="rounded-2xl border border-[var(--border-subtle)] bg-white p-6 sm:p-8">
              <h2 className="font-serif text-2xl font-semibold text-[var(--brand-navy)]">
                About This Fellowship
              </h2>
              <p className="mt-3 whitespace-pre-line text-sm leading-relaxed text-[var(--text-secondary)] sm:text-base">
                {fellowship.about ||
                  `The Foursquare Students Fellowship at ${institutionName} welcomes undergraduates, new students, and believers across campus for weekly worship, scripture study, prayer, and family community.`}
              </p>
            </section>

            <section className="rounded-2xl border border-[var(--border-subtle)] bg-white p-6 sm:p-8">
              <h2 className="flex items-center gap-2 font-serif text-2xl font-semibold text-[var(--brand-navy)]">
                <CalendarClock className="h-5 w-5 text-[var(--brand-amber)]" aria-hidden="true" />
                <span>Weekly Meeting Schedules</span>
              </h2>

              {schedules.length > 0 || meeting?.venue || meeting?.notes ? (
                <div className="mt-4 space-y-4">
                  {schedules.length > 0 ? (
                    <ul className="space-y-2.5">
                      {schedules.map((sched, idx) => (
                        <li
                          key={`${sched.day}-${sched.time}-${idx}`}
                          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-ivory)] px-4 py-3.5"
                        >
                          <div>
                            <p className="text-xs font-bold uppercase tracking-wider text-[var(--brand-amber)]">
                              {sched.label || 'Weekly Gathering'}
                            </p>
                            <p className="mt-0.5 text-base font-bold text-[var(--brand-navy)]">
                              {sched.day}
                            </p>
                            {sched.venue ? (
                              <p className="mt-0.5 flex items-center gap-1 text-xs text-[var(--text-secondary)]">
                                <MapPin className="h-3 w-3 text-[var(--brand-amber)]" aria-hidden="true" />
                                <span>{sched.venue}</span>
                              </p>
                            ) : null}
                          </div>

                          <span className="rounded-full bg-[var(--brand-navy)] px-3.5 py-1.5 text-xs font-bold text-[var(--brand-amber-light)]">
                            {sched.time}
                          </span>
                        </li>
                      ))}
                    </ul>
                  ) : null}

                  {meeting?.venue || meeting?.notes ? (
                    <dl className="space-y-2.5 border-t border-[var(--border-subtle)] pt-4 text-sm">
                      {meeting.venue ? (
                        <div>
                          <dt className="text-[11px] font-bold uppercase tracking-wider text-[var(--brand-amber)]">
                            Primary Venue
                          </dt>
                          <dd className="mt-0.5 font-semibold text-[var(--brand-navy)]">
                            {meeting.venue}
                          </dd>
                        </div>
                      ) : null}
                      {meeting.notes ? (
                        <div>
                          <dt className="text-[11px] font-bold uppercase tracking-wider text-[var(--brand-amber)]">
                            Directions &amp; Landmarks
                          </dt>
                          <dd className="mt-0.5 text-[var(--text-secondary)]">{meeting.notes}</dd>
                        </div>
                      ) : null}
                    </dl>
                  ) : null}
                </div>
              ) : (
                <p className="mt-3 text-sm text-[var(--text-secondary)]">
                  Meeting times are being updated by campus coordinators. Use the direct contact
                  links or request a connection to get this week&apos;s fellowship venue.
                </p>
              )}
            </section>
          </div>

          <aside className="lg:col-span-5">
            <div className="sticky top-28 space-y-5 rounded-2xl border border-[var(--border-subtle)] bg-white p-6 shadow-[0_18px_44px_-24px_rgba(54,7,12,0.24)]">
              <div>
                <p className="text-xs font-bold uppercase tracking-[0.16em] text-[var(--brand-amber)]">
                  Plug Into Campus Family
                </p>
                <h2 className="mt-1 font-serif text-2xl font-semibold text-[var(--brand-navy)]">
                  Connect with {institutionName}
                </h2>
                <p className="mt-1.5 text-sm leading-relaxed text-[var(--text-secondary)]">
                  New to campus or looking for a Foursquare fellowship family? Reach out directly or
                  leave your contact for a chapter leader.
                </p>
              </div>

              <ConnectChapterButton
                target={{
                  fellowshipId: fellowship._id,
                  institutionName,
                  campusName: fellowship.campusName,
                  stateName,
                }}
              />

              {/* Direct Low-Data Contact Channels */}
              {channels?.whatsappUrl ||
              channels?.phone ||
              channels?.email ||
              channels?.instagram ||
              channels?.facebook ||
              channels?.telegram ? (
                <div className="space-y-2.5 border-t border-[var(--border-subtle)] pt-4">
                  <p className="text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)]">
                    Direct Channels
                  </p>
                  <div className="flex flex-col gap-2">
                    {channels.whatsappUrl ? (
                      <a
                        href={channels.whatsappUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex min-h-11 items-center justify-between rounded-xl border border-emerald-300 bg-emerald-50 px-4 py-2.5 text-sm font-semibold text-emerald-950 hover:bg-emerald-100"
                      >
                        <span className="inline-flex items-center gap-2">
                          <MessageCircle className="h-4 w-4" aria-hidden="true" />
                          Chat on WhatsApp
                        </span>
                        <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                      </a>
                    ) : null}

                    {channels.phone ? (
                      <a
                        href={`tel:${channels.phone}`}
                        className="inline-flex min-h-11 items-center justify-between rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-ivory)] px-4 py-2.5 text-sm font-semibold text-[var(--brand-navy)] hover:bg-[var(--surface-muted)]"
                      >
                        <span className="inline-flex items-center gap-2">
                          <Phone className="h-4 w-4 text-[var(--brand-amber)]" aria-hidden="true" />
                          Call {channels.phone}
                        </span>
                      </a>
                    ) : null}

                    {channels.email ? (
                      <a
                        href={`mailto:${channels.email}`}
                        className="inline-flex min-h-11 items-center justify-between rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-ivory)] px-4 py-2.5 text-sm font-semibold text-[var(--brand-navy)] hover:bg-[var(--surface-muted)]"
                      >
                        <span className="inline-flex items-center gap-2 truncate">
                          <Mail className="h-4 w-4 shrink-0 text-[var(--brand-amber)]" aria-hidden="true" />
                          <span className="truncate">{channels.email}</span>
                        </span>
                      </a>
                    ) : null}

                    {channels.instagram || channels.facebook || channels.telegram ? (
                      <div className="flex flex-wrap gap-2 pt-1">
                        {channels.instagram ? (
                          <a
                            href={channels.instagram}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 rounded-full border border-[var(--border-subtle)] bg-white px-3 py-1.5 text-xs font-semibold text-[var(--brand-navy)] hover:bg-[var(--surface-muted)]"
                          >
                            Instagram
                            <ExternalLink className="h-3 w-3" aria-hidden="true" />
                          </a>
                        ) : null}
                        {channels.facebook ? (
                          <a
                            href={channels.facebook}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 rounded-full border border-[var(--border-subtle)] bg-white px-3 py-1.5 text-xs font-semibold text-[var(--brand-navy)] hover:bg-[var(--surface-muted)]"
                          >
                            Facebook
                            <ExternalLink className="h-3 w-3" aria-hidden="true" />
                          </a>
                        ) : null}
                        {channels.telegram ? (
                          <a
                            href={channels.telegram}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 rounded-full border border-[var(--border-subtle)] bg-white px-3 py-1.5 text-xs font-semibold text-[var(--brand-navy)] hover:bg-[var(--surface-muted)]"
                          >
                            Telegram
                            <ExternalLink className="h-3 w-3" aria-hidden="true" />
                          </a>
                        ) : null}
                      </div>
                    ) : null}
                  </div>
                </div>
              ) : null}
            </div>
          </aside>
        </div>
      </div>
    </div>
  );
}
