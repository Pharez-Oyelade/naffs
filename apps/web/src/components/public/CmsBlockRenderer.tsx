import Link from 'next/link';
import { buildCloudinaryImageUrl, type CmsBlock } from '@naffs/shared';
import { Badge } from '@/components/ui/badge';
import { Card, CardDescription, CardTitle } from '@/components/ui/card';
import type { PublicHeroPayload } from '@/lib/publicApi';
import { FaqAccordion } from './FaqAccordion';
import { HeroSection } from './HeroSection';
import { TipTapRenderer } from './TipTapRenderer';

export function CmsBlockRenderer({
  blocks,
  hero,
}: {
  blocks: CmsBlock[];
  hero?: PublicHeroPayload;
}) {
  const cloudName = process.env.NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME;

  return (
    <div className="space-y-12">
      {blocks.map((block) => {
        switch (block.blockType) {
          case 'hero_structured':
            return hero ? (
              <HeroSection
                key={block.id}
                hero={hero}
                showSpotlightSlot={block.showSpotlightSlot}
              />
            ) : null;

          case 'rich_text':
            return (
              <section key={block.id} className="space-y-4">
                {block.heading ? (
                  <h2 className="text-2xl font-bold text-[var(--brand-navy)]">{block.heading}</h2>
                ) : null}
                <Card>
                  <TipTapRenderer doc={block.body} />
                </Card>
              </section>
            );

          case 'stats_band':
            return (
              <section key={block.id} className="space-y-4">
                {block.heading ? (
                  <h2 className="text-2xl font-bold text-[var(--brand-navy)]">{block.heading}</h2>
                ) : null}
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  {block.items.map((item, idx) => (
                    <Card key={`${block.id}-stat-${idx}`}>
                      <p className="text-3xl font-extrabold text-[var(--brand-navy)]">
                        {item.value}
                      </p>
                      <p className="mt-1 text-sm font-bold text-[var(--text-primary)]">
                        {item.label}
                      </p>
                      {item.note ? (
                        <p className="mt-1 text-xs text-[var(--text-secondary)]">{item.note}</p>
                      ) : null}
                    </Card>
                  ))}
                </div>
              </section>
            );

          case 'milestone_timeline':
            return (
              <section key={block.id} className="space-y-4">
                <h2 className="text-2xl font-bold text-[var(--brand-navy)]">{block.heading}</h2>
                <ol className="space-y-4 border-l-2 border-[var(--brand-navy)] pl-6">
                  {block.items.map((item, idx) => (
                    <li key={`${block.id}-ms-${idx}`} className="rounded-xl border border-[var(--border-subtle)] bg-white p-5">
                      <Badge tone="navy">{item.year}</Badge>
                      <h3 className="mt-2 text-lg font-bold text-[var(--brand-navy)]">
                        {item.title}
                      </h3>
                      <p className="mt-1 text-sm text-[var(--text-secondary)]">
                        {item.description}
                      </p>
                    </li>
                  ))}
                </ol>
              </section>
            );

          case 'leadership_grid':
            return (
              <section key={block.id} className="space-y-4">
                <div>
                  <h2 className="text-2xl font-bold text-[var(--brand-navy)]">{block.heading}</h2>
                  {block.subtitle ? (
                    <p className="mt-1 text-sm text-[var(--text-secondary)]">{block.subtitle}</p>
                  ) : null}
                </div>
                <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
                  {block.members.map((member, idx) => (
                    <Card key={`${block.id}-leader-${idx}`}>
                      {member.photo ? (
                        /* Standard below-the-fold image: loading="lazy" alone without fetchpriority="low" */
                        /* eslint-disable-next-line @next/next/no-img-element */
                        <img
                          src={buildCloudinaryImageUrl(cloudName, member.photo.publicId, { width: 480 })}
                          alt={member.photo.altText}
                          width={member.photo.width}
                          height={member.photo.height}
                          loading="lazy"
                          className="mb-4 h-48 w-full rounded-lg object-cover"
                        />
                      ) : null}
                      <h3 className="text-lg font-bold text-[var(--brand-navy)]">{member.name}</h3>
                      <p className="text-sm font-semibold text-[var(--brand-amber)]">
                        {member.office}
                      </p>
                      {member.tenure ? (
                        <p className="mt-0.5 text-xs text-[var(--text-secondary)]">{member.tenure}</p>
                      ) : null}
                      {member.bio ? (
                        <p className="mt-3 text-sm text-[var(--text-secondary)]">{member.bio}</p>
                      ) : null}
                    </Card>
                  ))}
                </div>
              </section>
            );

          case 'faq_accordion':
            return <FaqAccordion key={block.id} heading={block.heading} items={block.items} />;

          case 'cta_banner': {
            const toneStyles =
              block.tone === 'navy'
                ? 'bg-[var(--brand-navy)] text-white'
                : block.tone === 'amber'
                  ? 'bg-[#fef3c7] text-[var(--brand-navy)] border border-amber-300'
                  : 'bg-white text-[var(--text-primary)] border border-[var(--border-subtle)]';
            return (
              <section key={block.id} className={`rounded-2xl p-8 ${toneStyles}`}>
                {block.eyebrow ? (
                  <p className="text-xs font-bold uppercase tracking-widest opacity-85">
                    {block.eyebrow}
                  </p>
                ) : null}
                <h2 className="mt-2 text-2xl font-bold">{block.heading}</h2>
                {block.body ? <p className="mt-2 max-w-2xl text-sm opacity-90">{block.body}</p> : null}
                <div className="mt-6 flex flex-wrap gap-3">
                  <Link
                    href={block.primaryCta.href}
                    className="inline-flex min-h-11 items-center rounded-lg bg-[var(--brand-amber-bright)] px-5 py-2.5 text-sm font-bold text-[var(--brand-navy)] hover:bg-[var(--brand-amber-light)]"
                  >
                    {block.primaryCta.label}
                  </Link>
                  {block.secondaryCta ? (
                    <Link
                      href={block.secondaryCta.href}
                      className="inline-flex min-h-11 items-center rounded-lg border border-current px-5 py-2.5 text-sm font-semibold"
                    >
                      {block.secondaryCta.label}
                    </Link>
                  ) : null}
                </div>
              </section>
            );
          }

          case 'fellowship_finder_strip':
            return (
              <Card key={block.id}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <CardTitle>{block.heading}</CardTitle>
                  <Badge tone="warning">Directory UI · Phase 5</Badge>
                </div>
                {block.subheading ? <CardDescription>{block.subheading}</CardDescription> : null}
                <p className="mt-3 text-xs text-[var(--text-secondary)]">
                  37 states & multi-campus org APIs are live; public campus search UI plugs directly into this slot in Phase 5.
                </p>
              </Card>
            );

          case 'featured_events':
          case 'media_highlights':
          case 'latest_sermons':
          case 'gallery_preview':
          case 'journal_strip':
            return (
              <Card key={block.id}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <CardTitle>{block.heading}</CardTitle>
                  <Badge tone="neutral">{block.blockType}</Badge>
                </div>
                <CardDescription>
                  Dynamic domain feed slot configured for up to {block.maxItems} item(s). Data will populate automatically as Phases 3–6 publish records.
                </CardDescription>
              </Card>
            );

          default:
            return null;
        }
      })}
    </div>
  );
}
