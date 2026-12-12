import { ArrowRight } from 'lucide-react';
import Image from 'next/image';
import Link from 'next/link';

export function FinalCtaSection() {
  return (
    <section
      aria-labelledby="final-cta-heading"
      className="relative w-full bg-[var(--surface-ivory)] pb-4 pt-16 sm:pb-6 sm:pt-20 lg:pb-8 lg:pt-24"
    >
      <div className="mx-auto max-w-7xl px-4 sm:px-5">
        <div className="naffs-final-cta relative overflow-hidden rounded-[1.75rem] border border-[var(--brand-amber-bright)]/20 bg-gradient-to-b from-[var(--brand-navy)] via-[var(--brand-navy)] to-[var(--brand-navy-deep)] px-6 py-16 text-center text-white shadow-[0_32px_72px_-28px_rgba(54,7,12,0.52)] sm:rounded-[2.25rem] sm:px-12 sm:py-20 lg:px-16 lg:py-24">
          {/* Luminous crown glow + subtle architectural radial rings */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 top-0 h-80 bg-[radial-gradient(ellipse_62%_55%_at_50%_0%,rgb(var(--brand-glow-rgb)/0.24),transparent_72%)]"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -bottom-24 left-1/2 h-64 w-[38rem] -translate-x-1/2 rounded-full bg-[radial-gradient(closest-side,rgb(var(--brand-glow-rgb)/0.12),transparent)]"
          />

          <div className="relative z-10 mx-auto flex max-w-3xl flex-col items-center">
            <Image
              src="/naffs-logo.png"
              alt=""
              width={162}
              height={193}
              loading="lazy"
              className="h-12 w-auto object-contain drop-shadow-[0_6px_18px_rgba(224,169,56,0.28)] sm:h-14"
            />

            <h2
              id="final-cta-heading"
              className="mt-6 font-serif text-[clamp(2rem,4.6vw,3.5rem)] font-semibold leading-[1.08] tracking-[-0.025em] text-white text-balance"
            >
              Step into a family waiting on your campus.
            </h2>

            <p className="mt-4 max-w-xl text-base leading-relaxed text-stone-200/90 sm:text-lg">
              Whether you are arriving as a fresher, transferring schools, or looking to serve,
              there is a Foursquare student fellowship ready to welcome you.
            </p>

            <div className="mt-9 flex w-full max-w-sm flex-col items-stretch justify-center gap-3.5 sm:w-auto sm:max-w-none sm:flex-row sm:items-center">
              <Link
                href="/fellowships"
                className="naffs-interactive-btn group inline-flex min-h-13 items-center justify-center gap-2 rounded-full bg-[var(--brand-amber-bright)] px-8 py-3.5 text-sm font-bold text-[var(--brand-navy-deep)] shadow-md hover:bg-[var(--brand-amber-light)]"
              >
                <span>Find Your Fellowship</span>
                <ArrowRight
                  className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-0.5"
                  aria-hidden="true"
                />
              </Link>

              <Link
                href="/about"
                className="naffs-interactive-btn inline-flex min-h-13 items-center justify-center rounded-full border border-white/25 bg-white/8 px-8 py-3.5 text-sm font-semibold text-white backdrop-blur-xs hover:border-[var(--brand-amber-light)]/75 hover:bg-white/14"
              >
                Learn About NaFFS
              </Link>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
