import Link from 'next/link';
import { buildCloudinaryImageUrl, buildCloudinarySrcSet } from '@naffs/shared';
import type { PublicHeroPayload } from '@/lib/publicApi';

export function HeroSection({
  hero,
  showSpotlightSlot = true,
}: {
  hero: PublicHeroPayload;
  showSpotlightSlot?: boolean;
}) {
  const { config, activeSpotlight } = hero;
  const spotlight = showSpotlightSlot ? activeSpotlight : null;
  const cloudName = process.env.NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME;

  const hasRightVisual = Boolean(spotlight || config.media);

  return (
    <div className="space-y-4">
      {spotlight?.announcementBarText ? (
        <div
          role="region"
          aria-label="Active announcement"
          className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-[#f59e0b] px-4 py-3 text-sm font-semibold text-[#0b1f3a]"
        >
          <span>{spotlight.announcementBarText}</span>
          <Link href={spotlight.cta.href} className="underline">
            {spotlight.cta.label} →
          </Link>
        </div>
      ) : null}

      <section
        aria-labelledby="hero-heading"
        className="rounded-2xl bg-[var(--brand-navy)] p-7 text-white sm:p-12"
      >
        <div className={hasRightVisual ? 'grid items-center gap-8 lg:grid-cols-12' : 'max-w-3xl'}>
          <div className={hasRightVisual ? 'lg:col-span-7' : undefined}>
            {config.eyebrow ? (
              <p className="text-xs font-bold uppercase tracking-widest text-[#fbbf24]">
                {config.eyebrow}
              </p>
            ) : null}
            <h1
              id="hero-heading"
              tabIndex={-1}
              className="mt-3 text-3xl font-bold leading-tight sm:text-5xl"
            >
              {config.headline}
            </h1>
            <p className="mt-4 text-base leading-relaxed text-slate-200 sm:text-lg">
              {config.subheadline}
            </p>

            <div className="mt-8 flex flex-wrap gap-4">
              <Link
                href={config.primaryCta.href}
                className="inline-flex min-h-12 items-center justify-center rounded-lg bg-[#f59e0b] px-6 py-3 text-sm font-bold text-[#0b1f3a] hover:bg-[#fbbf24]"
              >
                {config.primaryCta.label}
              </Link>
              {config.secondaryCta ? (
                <Link
                  href={config.secondaryCta.href}
                  className="inline-flex min-h-12 items-center justify-center rounded-lg border border-slate-400 px-6 py-3 text-sm font-semibold text-white hover:bg-white/10"
                >
                  {config.secondaryCta.label}
                </Link>
              ) : null}
            </div>
          </div>

          {spotlight ? (
            <aside
              aria-label={`Featured spotlight: ${spotlight.title}`}
              className="rounded-xl border border-slate-700 bg-slate-900/75 p-4 lg:col-span-5"
            >
              {spotlight.badge ? (
                <span className="inline-block rounded-full bg-[#f59e0b] px-2.5 py-0.5 text-xs font-bold text-[#0b1f3a]">
                  {spotlight.badge}
                </span>
              ) : null}

              <div className="mt-3 overflow-hidden rounded-lg">
                <picture>
                  {spotlight.mobilePosterImage ? (
                    <source
                      media="(max-width: 640px)"
                      srcSet={
                        buildCloudinarySrcSet(cloudName, spotlight.mobilePosterImage.publicId, [
                          360, 640, 800,
                        ]) ??
                        buildCloudinaryImageUrl(cloudName, spotlight.mobilePosterImage.publicId, {
                          width: 640,
                        })
                      }
                      sizes="92vw"
                    />
                  ) : null}
                  {/* LCP image: explicit dimensions, fetchPriority="high", never loading="lazy" */}
                  <img
                    src={buildCloudinaryImageUrl(cloudName, spotlight.posterImage.publicId, {
                      width: 900,
                    })}
                    srcSet={buildCloudinarySrcSet(cloudName, spotlight.posterImage.publicId, [
                      480, 768, 1200,
                    ])}
                    sizes="(max-width: 1024px) 92vw, 40vw"
                    alt={spotlight.posterImage.altText}
                    width={spotlight.posterImage.width}
                    height={spotlight.posterImage.height}
                    fetchPriority="high"
                    className="h-auto w-full rounded-lg object-cover"
                  />
                </picture>
              </div>

              <h2 className="mt-3 text-lg font-bold text-white">{spotlight.title}</h2>
              {spotlight.summary ? (
                <p className="mt-1 text-sm text-slate-200">{spotlight.summary}</p>
              ) : null}
              <Link
                href={spotlight.cta.href}
                className="mt-4 inline-flex min-h-11 w-full items-center justify-center rounded-lg bg-white px-4 py-2.5 text-sm font-bold text-[var(--brand-navy)] hover:bg-slate-100"
              >
                {spotlight.cta.label}
              </Link>
            </aside>
          ) : config.media ? (
            <div className="overflow-hidden rounded-xl lg:col-span-5">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={buildCloudinaryImageUrl(cloudName, config.media.publicId, { width: 900 })}
                srcSet={buildCloudinarySrcSet(cloudName, config.media.publicId, [480, 768, 1200])}
                sizes="(max-width: 1024px) 92vw, 40vw"
                alt={config.media.altText}
                width={config.media.width}
                height={config.media.height}
                fetchPriority="high"
                className="h-auto w-full rounded-xl object-cover"
              />
            </div>
          ) : null}
        </div>
      </section>
    </div>
  );
}
