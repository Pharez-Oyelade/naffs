import { ArrowLeft, Calendar, Headphones, User } from 'lucide-react';
import type { Metadata } from 'next';
import Image from 'next/image';
import Link from 'next/link';
import { PLACEHOLDER_SERMON_MESSAGES } from '@/lib/mediaCatalog';

export const metadata: Metadata = {
  title: 'Message Library | NaFFS',
  description:
    'Explore sermons, teachings, and conference messages from the National Fellowship of Foursquare Students across Nigeria.',
};

export default function MediaLibraryPage() {
  return (
    <div className="mx-auto max-w-7xl space-y-10 px-4 pb-16 pt-24 sm:px-5 sm:pb-20 sm:pt-28">
      <header className="max-w-3xl">
        <p className="text-xs font-bold uppercase tracking-[0.2em] text-[var(--brand-amber)]">
          Media &amp; Teaching Archive
        </p>
        <h1
          tabIndex={-1}
          className="mt-2 font-serif text-3xl font-semibold tracking-tight text-[var(--brand-navy)] sm:text-4xl lg:text-5xl"
        >
          Message Library
        </h1>
        <p className="mt-3 text-base leading-relaxed text-[var(--text-secondary)]">
          Sermons, Bible expositions, and leadership charges from NaFFS national congresses,
          summits, and campus gatherings.
        </p>
      </header>

      {/* Transparent Archive Status Notice */}
      <div
        role="status"
        className="flex flex-col gap-3 rounded-2xl border border-[var(--brand-amber)]/35 bg-[#fdf6e9] p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6"
      >
        <div className="flex items-start gap-3">
          <Headphones
            className="mt-0.5 h-5 w-5 shrink-0 text-[var(--brand-amber)]"
            aria-hidden="true"
          />
          <div>
            <p className="font-serif text-lg font-semibold text-[var(--brand-navy)]">
              Audio &amp; video uploads launching soon
            </p>
            <p className="mt-1 max-w-2xl text-sm leading-relaxed text-[var(--text-secondary)]">
              Below is a preview of sessions from Global Students&apos; Congress &apos;25. Full
              streamable audio recordings, downloads, and speaker filters will be published here
              once the Media Archive opens.
            </p>
          </div>
        </div>

        <Link
          href="/fellowships"
          className="inline-flex min-h-11 shrink-0 items-center justify-center rounded-full bg-[var(--brand-navy)] px-5 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-[var(--brand-navy-soft)]"
        >
          Find a Campus Fellowship
        </Link>
      </div>

      {/* Preview Messages Grid */}
      <section aria-label="Preview message archive">
        <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
          {PLACEHOLDER_SERMON_MESSAGES.map((item) => (
            <article
              key={item.id}
              id={item.slug}
              className="flex scroll-mt-28 flex-col overflow-hidden rounded-2xl border border-[var(--border-subtle)] bg-white shadow-[0_12px_32px_-22px_rgba(54,7,12,0.18)]"
            >
              <div className="relative aspect-[16/10] w-full overflow-hidden bg-[var(--brand-navy-deep)]">
                <Image
                  src={item.coverImage.src}
                  alt={item.coverImage.alt}
                  fill
                  sizes="(max-width: 767px) 100vw, (max-width: 1023px) 50vw, 33vw"
                  style={{ objectPosition: item.coverImage.objectPosition }}
                  className="object-cover"
                />
                <div className="absolute left-3.5 top-3.5 flex items-center gap-2">
                  {item.isFeatured ? (
                    <span className="rounded-full bg-[var(--brand-amber-bright)] px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[var(--brand-navy-deep)]">
                      Featured
                    </span>
                  ) : null}
                  <span className="rounded-full border border-white/25 bg-black/50 px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-white backdrop-blur-xs">
                    {item.audioUrl ? 'Audio' : 'Recording Soon'}
                  </span>
                </div>
              </div>

              <div className="flex flex-1 flex-col justify-between p-5">
                <div>
                  <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-[var(--brand-amber)]">
                    {item.event}
                  </p>
                  <h2 className="mt-1.5 font-serif text-xl font-semibold leading-snug text-[var(--brand-navy)]">
                    {item.title}
                  </h2>
                  <p className="mt-2.5 text-sm leading-relaxed text-[var(--text-secondary)]">
                    {item.summary}
                  </p>
                </div>

                <dl className="mt-5 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-subtle)] pt-3.5 text-xs font-medium text-[var(--text-secondary)]">
                  <div className="inline-flex items-center gap-1.5">
                    <User className="h-3.5 w-3.5 text-[var(--brand-amber)]" aria-hidden="true" />
                    <dt className="sr-only">Speaker</dt>
                    <dd>{item.speaker}</dd>
                  </div>
                  <div className="inline-flex items-center gap-1.5">
                    <Calendar
                      className="h-3.5 w-3.5 text-[var(--brand-amber)]"
                      aria-hidden="true"
                    />
                    <dt className="sr-only">Date</dt>
                    <dd>{item.dateLabel}</dd>
                  </div>
                </dl>
              </div>
            </article>
          ))}
        </div>
      </section>

      <div className="pt-2">
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-[var(--brand-navy)] underline decoration-[var(--brand-amber)]/60 underline-offset-4 hover:text-[var(--brand-amber)]"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          <span>Back to Homepage</span>
        </Link>
      </div>
    </div>
  );
}
