import Link from 'next/link';
import { ROLES, type CmsBlock } from '@naffs/shared';
import { Card, CardDescription, CardTitle } from '@/components/ui/card';

const PROVISIONAL_MODULES: Array<{
  title: string;
  summary: string;
  phase: string;
}> = [
  {
    title: 'Find Your Fellowship',
    summary: 'Multi-campus search across 37 states, verified meeting details, and instant WhatsApp/connection routing.',
    phase: 'Phase 1 & 5',
  },
  {
    title: 'Events, Tickets & Offline Check-In',
    summary: 'Individual & delegation registration, Paystack + manual transfer reconciliation, and Ed25519 QR PWA scanning.',
    phase: 'Phase 3 & 4',
  },
  {
    title: 'Media Hub (Sermons, Gallery & Highlights)',
    summary: 'Low-data sermon embeds/audio, compressed Cloudinary photo albums, and curated event highlights.',
    phase: 'Phase 6',
  },
  {
    title: 'NaFFS Journal & Typed CMS',
    summary: 'Editorial TipTap JSON publishing with progressive section-block CMS pages and scheduled Hero Spotlights.',
    phase: 'Phase 2 & 6',
  },
];

const PROVISIONAL_HERO_BLOCK: CmsBlock = {
  id: 'hero-preview',
  blockType: 'hero_structured',
  variant: 'default',
  showSpotlightSlot: true,
};

export default function HomePage() {
  return (
    <>
      <header className="border-b border-[var(--border-subtle)] bg-white">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-4 sm:px-6">
          <Link href="/" className="text-lg font-bold tracking-tight text-[var(--brand-navy)]">
            NaFFS Platform
          </Link>
          <nav aria-label="Primary" className="flex items-center gap-6 text-sm font-medium">
            <Link href="/admin" className="text-[var(--text-secondary)] hover:text-[var(--brand-navy)]">
              Admin Shell
            </Link>
            <Link
              href="/admin/check-in"
              className="rounded-lg bg-[var(--brand-navy)] px-4 py-2 text-white hover:bg-[var(--brand-navy-soft)]"
            >
              Check-In PWA
            </Link>
          </nav>
        </div>
      </header>

      <main id="main-content" className="mx-auto max-w-6xl px-4 py-12 sm:px-6">
        <section aria-labelledby="hero-heading" className="rounded-2xl bg-[var(--brand-navy)] p-8 text-white sm:p-12">
          <p className="text-xs font-semibold uppercase tracking-widest text-[#fbbf24]">
            Phase 0 Foundation · {PROVISIONAL_HERO_BLOCK.blockType}
          </p>
          <h1 id="hero-heading" tabIndex={-1} className="mt-3 max-w-3xl text-3xl font-bold sm:text-5xl">
            National Fellowship of Foursquare Students
          </h1>
          <p className="mt-4 max-w-2xl text-base text-slate-200 sm:text-lg">
            Provisional structured hero shell ready to bind your progressive frontend page designs,
            typed CMS section blocks, and scheduled Event Spotlight slot.
          </p>
          <div className="mt-8 flex flex-wrap gap-4">
            <span className="inline-flex min-h-12 items-center rounded-lg bg-[#f59e0b] px-5 py-2.5 text-sm font-semibold text-[#0b1f3a]">
              Find Your Fellowship (Coming Phase 5)
            </span>
            <Link
              href="/admin"
              className="inline-flex min-h-12 items-center rounded-lg border border-slate-400 px-5 py-2.5 text-sm font-semibold text-white hover:bg-white/10"
            >
              Open Admin Shell
            </Link>
          </div>
        </section>

        <section aria-labelledby="modules-heading" className="mt-12">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 id="modules-heading" className="text-2xl font-bold text-[var(--brand-navy)]">
              Platform Architecture Modules
            </h2>
            <span className="text-xs font-medium text-[var(--brand-amber)]">
              RBAC Roles Configured: {ROLES.length}
            </span>
          </div>
          <div className="mt-6 grid gap-6 sm:grid-cols-2">
            {PROVISIONAL_MODULES.map((mod) => (
              <Card key={mod.title}>
                <div className="flex items-center justify-between gap-2">
                  <CardTitle>{mod.title}</CardTitle>
                  <span className="rounded-full bg-[var(--surface-muted)] px-3 py-1 text-xs font-semibold text-[var(--brand-navy)]">
                    {mod.phase}
                  </span>
                </div>
                <CardDescription>{mod.summary}</CardDescription>
              </Card>
            ))}
          </div>
        </section>
      </main>

      <footer className="mt-16 border-t border-[var(--border-subtle)] bg-white py-8 text-center text-sm text-[var(--text-secondary)]">
        NaFFS Digital Platform · Phase 0 Workspace Skeleton (Provisional Placeholder Layout)
      </footer>
    </>
  );
}
