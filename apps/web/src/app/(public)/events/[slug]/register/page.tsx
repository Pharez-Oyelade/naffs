import { ArrowLeft, CalendarDays, MapPin } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Suspense } from 'react';
import { EventRegistrationForm } from '@/components/public/EventRegistrationForm';
import { getPublicEventBySlug, getPublicInstitutionsIndex } from '@/lib/publicApi';

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const event = await getPublicEventBySlug(slug);
  if (!event) return { title: 'Registration Not Found — NaFFS' };
  return {
    title: `Register — ${event.title} | NaFFS`,
    description: `Individual registration for ${event.title} (${event.validDateRange}) at ${event.venue}.`,
  };
}

export default async function EventRegisterPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const [event, institutions] = await Promise.all([
    getPublicEventBySlug(slug),
    getPublicInstitutionsIndex(),
  ]);

  if (!event) {
    notFound();
  }

  return (
    <div className="bg-[var(--surface-ivory)] pt-28 pb-20 sm:pt-32 sm:pb-24">
      <div className="mx-auto max-w-4xl px-4 sm:px-5">
        <Link
          href={`/events/${event.slug}`}
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-[var(--brand-navy)] hover:underline"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          <span>Back to {event.title}</span>
        </Link>

        {/* Compact Event Summary Header */}
        <header className="mt-5 rounded-2xl bg-[var(--brand-navy)] p-6 text-[var(--surface-ivory)] sm:p-8">
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-full border border-[var(--brand-amber-bright)]/40 bg-[var(--brand-navy-deep)]/85 px-3 py-0.5 font-mono text-xs font-bold text-[var(--brand-amber-light)]">
              {event.shortCode}
            </span>
            <span className="text-xs font-semibold uppercase tracking-wider text-stone-200">
              Individual Registration
            </span>
          </div>

          <h1 className="mt-3 font-serif text-2xl font-semibold text-white sm:text-3xl">
            {event.title}
          </h1>

          <dl className="mt-3 flex flex-wrap gap-x-6 gap-y-1.5 text-xs text-stone-200 sm:text-sm">
            <div className="flex items-center gap-1.5">
              <CalendarDays
                className="h-4 w-4 text-[var(--brand-amber-light)]"
                aria-hidden="true"
              />
              <dt className="visually-hidden">Dates</dt>
              <dd className="font-medium">{event.validDateRange}</dd>
            </div>
            <div className="flex items-center gap-1.5">
              <MapPin className="h-4 w-4 text-[var(--brand-amber-light)]" aria-hidden="true" />
              <dt className="visually-hidden">Venue</dt>
              <dd>{event.venue}</dd>
            </div>
          </dl>
        </header>

        <div className="mt-7">
          {!event.registrationOpen ? (
            <div className="space-y-4 rounded-2xl border border-amber-300 bg-white p-8 text-center">
              <h2 className="font-serif text-2xl font-semibold text-[var(--brand-navy)]">
                Registration is currently paused
              </h2>
              <p className="mx-auto max-w-md text-sm text-[var(--text-secondary)]">
                The National Secretariat has paused new registrations for {event.title}. If you have
                already registered, you can still view or download your identification pass.
              </p>
              <div className="flex flex-wrap justify-center gap-3 pt-2">
                <Link
                  href="/events/ticket"
                  className="inline-flex min-h-11 items-center rounded-xl bg-[var(--brand-navy)] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[var(--brand-navy-soft)]"
                >
                  Retrieve My Ticket Pass
                </Link>
                <Link
                  href="/events"
                  className="inline-flex min-h-11 items-center rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-ivory)] px-5 py-2.5 text-sm font-semibold text-[var(--brand-navy)]"
                >
                  View Other Events
                </Link>
              </div>
            </div>
          ) : (
            <Suspense
              fallback={
                <div className="rounded-2xl border border-[var(--border-subtle)] bg-white p-8 text-sm text-[var(--text-secondary)]">
                  Loading registration form…
                </div>
              }
            >
              <EventRegistrationForm event={event} institutions={institutions} />
            </Suspense>
          )}
        </div>
      </div>
    </div>
  );
}
