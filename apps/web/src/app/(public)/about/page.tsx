import { ArrowRight } from 'lucide-react';
import type { Metadata } from 'next';
import Image from 'next/image';
import Link from 'next/link';
import { CmsBlockRenderer } from '@/components/public/CmsBlockRenderer';
import { NAFFS_ABOUT_CONTENT } from '@/lib/aboutContent';
import { getPublicCmsPageData } from '@/lib/publicApi';

const LEGACY_ABOUT_BLOCK_IDS = new Set(['about-intro', 'about-milestones', 'about-faq']);

export async function generateMetadata(): Promise<Metadata> {
  const page = await getPublicCmsPageData('about');
  const isCustomPage = Boolean(page && !page.isPlaceholderSample);
  return {
    title: isCustomPage && page?.title ? page.title : 'About NaFFS',
    description:
      isCustomPage && page?.description
        ? page.description
        : NAFFS_ABOUT_CONTENT.whoWeAreSummary,
  };
}

export default async function AboutPage() {
  const page = await getPublicCmsPageData('about');
  const customBlocks =
    page && !page.isPlaceholderSample
      ? page.blocks.filter((block) => !LEGACY_ABOUT_BLOCK_IDS.has(block.id))
      : [];

  return (
    <div className="bg-[var(--surface-ivory)]">
      {/* 1. Editorial Intro: NaFFS: Who We Are! */}
      <section className="naffs-hero-backdrop relative w-full overflow-x-clip pb-16 pt-28 sm:pb-20 sm:pt-36 lg:pb-24 lg:pt-40">
        <div className="mx-auto max-w-7xl px-4 sm:px-5">
          <div className="grid items-center gap-10 lg:grid-cols-12 lg:gap-12">
            <div className="lg:col-span-7">
              <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[var(--brand-amber)]">
                {NAFFS_ABOUT_CONTENT.eyebrow}
              </p>

              <h1
                tabIndex={-1}
                className="hero-enter-title mt-3 font-serif text-[clamp(2.2rem,1.35rem+2.7vw,3.65rem)] font-semibold leading-[1.08] tracking-[-0.025em] text-[var(--brand-navy)] text-balance"
              >
                {NAFFS_ABOUT_CONTENT.heading}
              </h1>

              <div className="hero-enter-copy mt-6 max-w-[60ch] space-y-4 text-base leading-relaxed text-[var(--text-secondary)] text-pretty sm:text-[1.0625rem]">
                {NAFFS_ABOUT_CONTENT.whoWeAreParagraphs.map((paragraph) => (
                  <p key={paragraph}>{paragraph}</p>
                ))}
              </div>

              <dl className="hero-enter-actions mt-9 grid grid-cols-1 gap-5 border-t border-[var(--border-subtle)] pt-6 sm:grid-cols-3 sm:gap-6">
                <div>
                  <dt className="text-[11px] font-bold uppercase tracking-[0.16em] text-[var(--brand-amber)]">
                    Established
                  </dt>
                  <dd className="mt-1 font-serif text-xl font-semibold text-[var(--brand-navy)]">
                    {NAFFS_ABOUT_CONTENT.establishedYear}
                  </dd>
                </div>

                <div>
                  <dt className="text-[11px] font-bold uppercase tracking-[0.16em] text-[var(--brand-amber)]">
                    National Gathering
                  </dt>
                  <dd className="mt-1 font-serif text-xl font-semibold text-[var(--brand-navy)]">
                    {NAFFS_ABOUT_CONTENT.annualGathering}
                  </dd>
                </div>

                <div>
                  <dt className="text-[11px] font-bold uppercase tracking-[0.16em] text-[var(--brand-amber)]">
                    Corporate Motto
                  </dt>
                  <dd className="mt-1 font-serif text-lg font-semibold leading-snug text-[var(--brand-navy)]">
                    {NAFFS_ABOUT_CONTENT.motto.statement}
                  </dd>
                </div>
              </dl>
            </div>

            <div className="lg:col-span-5">
              <div className="about-photo-frame relative aspect-[5/4] w-full overflow-hidden rounded-[1.75rem] border border-[var(--brand-navy)]/12 bg-[var(--surface-muted)] shadow-[0_28px_60px_-28px_rgb(var(--brand-shadow-rgb)/0.35)]">
                <Image
                  src="/images/hero/JSC_1789.webp"
                  alt="Foursquare students walking together in fellowship outside the camp auditorium during the NaFFS Global Students Congress"
                  width={5000}
                  height={4000}
                  priority
                  sizes="(max-width: 1023px) 96vw, 42vw"
                  className="about-photo-img h-full w-full object-cover object-center"
                />
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 2. Corporate Vision & Corporate Slogan/Motto Band */}
      <section className="naffs-dark-band relative w-full overflow-x-clip bg-[var(--brand-navy)] py-16 text-[var(--surface-ivory)] sm:py-20 lg:py-24">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-72 bg-[radial-gradient(ellipse_62%_50%_at_50%_0%,rgb(var(--brand-glow-rgb)/0.16),transparent_72%)]"
        />

        <div className="relative mx-auto max-w-7xl px-4 sm:px-5">
          <div className="grid items-center gap-8 lg:grid-cols-12 lg:gap-12">
            <div className="lg:col-span-8">
              <p className="text-xs font-bold uppercase tracking-[0.2em] text-[var(--brand-amber-light)]">
                {NAFFS_ABOUT_CONTENT.vision.heading}
              </p>

              <h2 className="mt-4 max-w-3xl font-serif text-[clamp(1.65rem,1.1rem+1.8vw,2.6rem)] font-semibold leading-[1.24] tracking-[-0.02em] text-white text-balance">
                {NAFFS_ABOUT_CONTENT.vision.statement}
              </h2>
            </div>

            <div className="lg:col-span-4">
              <div className="rounded-[1.5rem] border border-[var(--brand-amber-bright)]/25 bg-[var(--brand-navy-deep)]/75 p-7 shadow-[0_24px_54px_-24px_rgba(0,0,0,0.48)] sm:p-8">
                <Image
                  src="/naffs-logo.png"
                  alt=""
                  width={162}
                  height={193}
                  loading="lazy"
                  className="h-11 w-auto object-contain drop-shadow-[0_4px_14px_rgba(224,169,56,0.24)]"
                />
                <p className="mt-5 text-[11px] font-bold uppercase tracking-[0.18em] text-[var(--brand-amber-light)]">
                  {NAFFS_ABOUT_CONTENT.motto.heading}
                </p>
                <p className="mt-2 font-serif text-[clamp(1.4rem,1.15rem+0.8vw,1.85rem)] font-semibold leading-snug tracking-[-0.015em] text-white">
                  “{NAFFS_ABOUT_CONTENT.motto.statement}”
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 3. Our Corporate Mission — Four-Legged Cardinal Mission */}
      <section className="relative w-full bg-[var(--surface-ivory)] py-16 sm:py-20 lg:py-24">
        <div className="mx-auto max-w-7xl px-4 sm:px-5">
          <div className="max-w-2xl">
            <p className="text-xs font-bold uppercase tracking-[0.2em] text-[var(--brand-amber)]">
              {NAFFS_ABOUT_CONTENT.mission.heading}
            </p>
            <h2 className="mt-3 font-serif text-[clamp(1.85rem,1.25rem+1.9vw,2.75rem)] font-semibold leading-[1.12] tracking-[-0.02em] text-[var(--brand-navy)] text-balance">
              {NAFFS_ABOUT_CONTENT.mission.intro}
            </h2>
          </div>

          <ol role="list" className="mt-10 grid gap-5 sm:gap-6 md:grid-cols-2 lg:mt-12">
            {NAFFS_ABOUT_CONTENT.mission.pillars.map((pillar) => (
              <li
                key={pillar.number}
                className="flex flex-col justify-between rounded-[1.5rem] border border-[var(--brand-navy)]/12 bg-white p-7 shadow-[0_20px_48px_-30px_rgb(var(--brand-shadow-rgb)/0.22)] sm:p-8"
              >
                <div>
                  <div className="flex items-center gap-3">
                    <span className="font-mono text-xs font-bold tracking-[0.18em] text-[var(--brand-amber)]">
                      {pillar.number}
                    </span>
                    <span
                      aria-hidden="true"
                      className="h-px flex-1 bg-[var(--border-subtle)]/80"
                    />
                  </div>

                  <h3 className="mt-5 font-serif text-xl font-semibold leading-snug tracking-[-0.015em] text-[var(--brand-navy)] sm:text-[1.35rem]">
                    {pillar.title}
                  </h3>

                  <p className="mt-3 max-w-[56ch] text-sm leading-relaxed text-[var(--text-secondary)] text-pretty sm:text-[15px]">
                    {pillar.statement}
                  </p>
                </div>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* 4. NaFFS Family Song */}
      <section className="relative w-full border-y border-[var(--border-subtle)]/80 bg-[var(--surface-muted)]/60 py-16 sm:py-20 lg:py-24">
        <div className="mx-auto max-w-7xl px-4 sm:px-5">
          <div className="grid items-start gap-10 lg:grid-cols-12 lg:gap-12">
            <div className="space-y-6 lg:col-span-5">
              <div>
                <p className="text-xs font-bold uppercase tracking-[0.2em] text-[var(--brand-amber)]">
                  Fellowship Anthem
                </p>
                <h2 className="mt-3 font-serif text-[clamp(1.85rem,1.25rem+1.9vw,2.65rem)] font-semibold leading-[1.12] tracking-[-0.02em] text-[var(--brand-navy)] text-balance">
                  {NAFFS_ABOUT_CONTENT.familySong.heading}
                </h2>
              </div>

              <div className="about-photo-frame relative aspect-[4/3] w-full overflow-hidden rounded-[1.5rem] border border-[var(--brand-navy)]/12 bg-[var(--brand-navy-deep)] shadow-[0_24px_52px_-26px_rgb(var(--brand-shadow-rgb)/0.32)]">
                <Image
                  src="/images/hero/Day 1 Night -10.webp"
                  alt="NaFFS choir members and students singing together in worship"
                  width={6000}
                  height={4000}
                  loading="lazy"
                  sizes="(max-width: 1023px) 96vw, 40vw"
                  className="about-photo-img h-full w-full object-cover object-center"
                />
              </div>
            </div>

            <div className="lg:col-span-7">
              <div className="rounded-[1.75rem] border border-[var(--brand-navy)]/12 bg-white p-7 shadow-[0_24px_54px_-30px_rgb(var(--brand-shadow-rgb)/0.22)] sm:p-10 lg:p-12">
                <div
                  aria-hidden="true"
                  className="h-1 w-14 rounded-full bg-[var(--brand-amber-bright)]"
                />

                <div className="mt-7 divide-y divide-[var(--border-subtle)]/80">
                  {NAFFS_ABOUT_CONTENT.familySong.stanzas.map((stanza, index) => (
                    <div
                      key={stanza.id}
                      className={index === 0 ? 'pb-7 sm:pb-8' : 'pt-7 sm:pt-8'}
                    >
                      <h3 className="text-[11px] font-bold uppercase tracking-[0.18em] text-[var(--brand-amber)]">
                        {stanza.label}
                      </h3>
                      <p className="mt-3.5 font-serif text-[clamp(1.1rem,0.98rem+0.45vw,1.3rem)] leading-[1.85] text-[var(--brand-navy)] text-pretty">
                        {stanza.lines.map((line, lineIndex) => (
                          <span key={line}>
                            {line}
                            {lineIndex < stanza.lines.length - 1 ? <br /> : null}
                          </span>
                        ))}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Optional custom CMS blocks when published later */}
      {customBlocks.length > 0 ? (
        <div className="mx-auto max-w-7xl px-4 py-12 sm:px-5 sm:py-16">
          <CmsBlockRenderer blocks={customBlocks} />
        </div>
      ) : null}

      {/* 5. Closing Campus Connection Band */}
      <section className="relative w-full bg-[var(--surface-ivory)] pb-4 pt-16 sm:pb-6 sm:pt-20 lg:pb-8 lg:pt-24">
        <div className="mx-auto max-w-7xl px-4 sm:px-5">
          <div className="naffs-final-cta relative overflow-hidden rounded-[1.75rem] border border-[var(--brand-amber-bright)]/20 bg-gradient-to-b from-[var(--brand-navy)] via-[var(--brand-navy)] to-[var(--brand-navy-deep)] px-6 py-14 text-center text-white shadow-[0_32px_72px_-28px_rgba(54,7,12,0.52)] sm:rounded-[2.25rem] sm:px-12 sm:py-16 lg:px-16 lg:py-20">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-0 top-0 h-72 bg-[radial-gradient(ellipse_62%_55%_at_50%_0%,rgb(var(--brand-glow-rgb)/0.22),transparent_72%)]"
            />

            <div className="relative z-10 mx-auto flex max-w-2xl flex-col items-center">
              <p className="text-xs font-bold uppercase tracking-[0.2em] text-[var(--brand-amber-light)]">
                {NAFFS_ABOUT_CONTENT.motto.statement}
              </p>

              <h2 className="mt-4 font-serif text-[clamp(1.85rem,1.25rem+2.2vw,3rem)] font-semibold leading-[1.1] tracking-[-0.025em] text-white text-balance">
                Connect with a Foursquare Students’ Fellowship on your campus.
              </h2>

              <div className="mt-8 flex w-full max-w-sm flex-col items-stretch justify-center gap-3.5 sm:w-auto sm:max-w-none sm:flex-row sm:items-center">
                <Link
                  href="/fellowships"
                  className="naffs-interactive-btn group inline-flex min-h-12 items-center justify-center gap-2 rounded-full bg-[var(--brand-amber-bright)] px-7 py-3 text-sm font-bold text-[var(--brand-navy-deep)] shadow-md hover:bg-[var(--brand-amber-light)]"
                >
                  <span>Find Your Fellowship</span>
                  <ArrowRight
                    className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-0.5"
                    aria-hidden="true"
                  />
                </Link>

                <Link
                  href="/events"
                  className="naffs-interactive-btn inline-flex min-h-12 items-center justify-center rounded-full border border-white/25 bg-white/8 px-7 py-3 text-sm font-semibold text-white backdrop-blur-xs hover:border-[var(--brand-amber-light)]/75 hover:bg-white/14"
                >
                  Explore Events
                </Link>
              </div>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
