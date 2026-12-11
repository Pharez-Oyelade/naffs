import type { Metadata } from 'next';
import { FellowshipsDirectoryClient } from '@/components/public/FellowshipsDirectoryClient';
import {
  getPublicFellowships,
  getPublicInstitutionsIndex,
  getPublicOrgsCoverage,
} from '@/lib/publicApi';

export const metadata: Metadata = {
  title: 'Find a Fellowship | NaFFS',
  description:
    'Explore verified Foursquare student fellowships across Nigeria’s 36 states and FCT—search by state or campus for meeting times, venues, and contacts.',
};

interface FellowshipsPageProps {
  searchParams: Promise<{
    state?: string | string[];
    q?: string | string[];
    missing?: string | string[];
  }>;
}

function readSingleParam(val: string | string[] | undefined): string {
  if (Array.isArray(val)) return val[0]?.trim() ?? '';
  return val?.trim() ?? '';
}

export default async function FellowshipsPage({ searchParams }: FellowshipsPageProps) {
  const params = await searchParams;
  const stateSlug = readSingleParam(params.state).toLowerCase();
  const query = readSingleParam(params.q);
  const showMissingNotice = readSingleParam(params.missing) === '1';

  const [coverage, institutions, fellowships] = await Promise.all([
    getPublicOrgsCoverage(),
    getPublicInstitutionsIndex(),
    getPublicFellowships({
      stateSlug: stateSlug || undefined,
      q: query || undefined,
      limit: 48,
    }),
  ]);

  return (
    <div className="mx-auto max-w-7xl space-y-8 px-4 pb-14 pt-24 sm:px-5 sm:pb-16 sm:pt-28">
      <header className="max-w-3xl">
        <p className="text-xs font-bold uppercase tracking-[0.2em] text-[var(--brand-amber)]">
          Nationwide Directory
        </p>
        <h1
          tabIndex={-1}
          className="mt-2 font-serif text-3xl font-semibold tracking-tight text-[var(--brand-navy)] sm:text-4xl lg:text-5xl"
        >
          Find a Fellowship
        </h1>
        <p className="mt-3 text-base leading-relaxed text-[var(--text-secondary)]">
          Browse verified Foursquare student chapters across Nigeria&apos;s universities,
          polytechnics, and colleges. Select any state on the map or filter by institution to
          connect with a campus family near you.
        </p>
      </header>

      <FellowshipsDirectoryClient
        key={`${stateSlug}|${query}`}
        coverage={coverage}
        institutions={institutions}
        fellowships={fellowships}
        initialStateSlug={stateSlug}
        initialQuery={query}
        showMissingNotice={showMissingNotice}
      />
    </div>
  );
}
