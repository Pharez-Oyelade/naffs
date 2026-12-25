'use client';

import { ArrowRight, Building2, CheckCircle2, Compass } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useId, useMemo, useState, type FormEvent } from 'react';
import type {
  PublicInstitutionOption,
  PublicOrgsCoveragePayload,
  PublicStateCoverageItem,
} from '@/lib/publicApi';
import {
  buildInstitutionSearchIndex,
  filterIndexedInstitutions,
  InstitutionCombobox,
} from './InstitutionCombobox';
import { buildFellowshipsHref, NigeriaFellowshipMap } from './NigeriaFellowshipMap';

const ZONE_ORDER = [
  'North Central',
  'North East',
  'North West',
  'South East',
  'South South',
  'South West',
] as const;

export function FindFellowshipSection({
  coverage,
  institutions,
}: {
  coverage: PublicOrgsCoveragePayload;
  institutions: readonly PublicInstitutionOption[];
}) {
  const router = useRouter();
  const headingId = useId();
  const stateSelectId = useId();
  const queryInputId = useId();

  const [selectedStateSlug, setSelectedStateSlug] = useState('');
  const [query, setQuery] = useState('');
  const [selectedInstitution, setSelectedInstitution] = useState<PublicInstitutionOption | null>(
    null,
  );
  const [autoFilledStateName, setAutoFilledStateName] = useState<string | null>(null);

  const indexedInstitutions = useMemo(
    () => buildInstitutionSearchIndex(institutions),
    [institutions],
  );

  const mapFilterMatch = useMemo(() => {
    const trimmed = query.trim();
    if (!trimmed) {
      return { stateSlugs: [] as string[], label: null as string | null };
    }
    const filtered = filterIndexedInstitutions(indexedInstitutions, selectedStateSlug, trimmed, 50);
    const matchedInsts = [...filtered.primary, ...filtered.otherStates];
    const stateSlugs = Array.from(new Set(matchedInsts.map((i) => i.stateSlug)));
    const singleInst = matchedInsts.length === 1 ? matchedInsts[0] : null;
    const label = singleInst
      ? `${singleInst.abbreviation ? `${singleInst.abbreviation} — ` : ''}${singleInst.name} · ${singleInst.stateName}`
      : null;
    return { stateSlugs, label };
  }, [indexedInstitutions, selectedStateSlug, query]);

  const statesByZone = useMemo(() => {
    const grouped = new Map<string, PublicStateCoverageItem[]>();
    for (const zone of ZONE_ORDER) {
      grouped.set(zone, []);
    }
    for (const state of coverage.states) {
      const key = state.zone && grouped.has(state.zone) ? state.zone : 'Other';
      const bucket = grouped.get(key) ?? [];
      bucket.push(state);
      grouped.set(key, bucket);
    }
    return Array.from(grouped.entries()).filter(([, list]) => list.length > 0);
  }, [coverage.states]);

  const selectedState = useMemo(
    () => coverage.states.find((s) => s.slug === selectedStateSlug) ?? null,
    [coverage.states, selectedStateSlug],
  );

  const selectedStateInstitutions = useMemo(() => {
    if (!selectedStateSlug) {
      return { active: [] as PublicInstitutionOption[], unlisted: [] as PublicInstitutionOption[] };
    }
    const inState = institutions.filter((inst) => inst.stateSlug === selectedStateSlug);
    const active: PublicInstitutionOption[] = [];
    const unlisted: PublicInstitutionOption[] = [];
    for (const inst of inState) {
      if (inst.primaryFellowshipId || (inst.activeFellowshipCount ?? 0) > 0) {
        active.push(inst);
      } else {
        unlisted.push(inst);
      }
    }
    return { active, unlisted };
  }, [institutions, selectedStateSlug]);

  function handleStateChange(nextSlug: string) {
    setSelectedStateSlug(nextSlug);
    setAutoFilledStateName(null);

    if (nextSlug && query.trim()) {
      const qLower = query.trim().toLowerCase();
      const matchedOtherState = institutions.find(
        (inst) =>
          inst.stateSlug !== nextSlug &&
          (inst.name.toLowerCase() === qLower || inst.slug.toLowerCase() === qLower),
      );
      if (matchedOtherState) {
        setQuery('');
        setSelectedInstitution(null);
      }
    }
  }

  function handleAutoFillState(inst: PublicInstitutionOption) {
    setSelectedInstitution(inst);
    if (selectedStateSlug !== inst.stateSlug) {
      setSelectedStateSlug(inst.stateSlug);
      setAutoFilledStateName(inst.stateName);
    }
  }

  function handleSelectInstitution(inst: PublicInstitutionOption) {
    setQuery(inst.name);
    setSelectedInstitution(inst);
    handleAutoFillState(inst);
  }

  function handleQueryChange(nextVal: string) {
    setQuery(nextVal);
    if (
      selectedInstitution &&
      nextVal.trim().toLowerCase() !== selectedInstitution.name.toLowerCase()
    ) {
      setSelectedInstitution(null);
    }
    if (!nextVal.trim()) {
      setAutoFilledStateName(null);
      setSelectedInstitution(null);
    }
  }

  const directFellowshipHref = selectedInstitution?.primaryFellowshipId
    ? `/fellowships/${selectedInstitution.primaryFellowshipId}`
    : null;

  function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (directFellowshipHref) {
      router.push(directFellowshipHref);
      return;
    }
    router.push(buildFellowshipsHref(selectedStateSlug, query));
  }

  return (
    <section
      aria-labelledby={headingId}
      className="border-y border-[var(--border-subtle)] bg-[var(--surface-muted)] py-14 sm:py-16 lg:py-20"
    >
      <div className="mx-auto max-w-7xl px-4 sm:px-5">
        <div className="grid grid-cols-1 items-center gap-8 lg:grid-cols-12 lg:gap-10">
          {/* Left Column: Editorial Launchpad + Semantic <search> Form */}
          <div className="lg:col-span-5">
            {/* <p className="text-xs font-bold uppercase tracking-[0.2em] text-[var(--brand-amber)]">
              Campus Directory
            </p> */}
            <h2
              id={headingId}
              className="mt-3 font-serif text-3xl font-semibold tracking-tight text-[var(--brand-navy)] sm:text-4xl lg:text-[2.55rem] lg:leading-[1.12]"
            >
              Find a fellowship on your campus.
            </h2>
            <p className="mt-3.5 max-w-lg text-base leading-relaxed text-[var(--text-secondary)]">
              Connect with a verified Foursquare Students&apos; Fellowship in your state. Get
              meeting venues, service times, and campus contacts in one place.
            </p>

            {/* Quick-Launch Search Card (Progressive enhancement GET /fellowships) */}
            <search className="mt-6 block rounded-2xl border border-[var(--border-subtle)] bg-white p-5 shadow-[0_12px_32px_-22px_rgba(54,7,12,0.18)] sm:p-6">
              <form
                action="/fellowships"
                method="GET"
                onSubmit={handleSubmit}
                aria-labelledby={headingId}
                className="space-y-4"
              >
                {/* State Selector — native picker preserved on mobile, synced with map & institution */}
                <div>
                  <div className="mb-1.5 flex items-center justify-between gap-2">
                    <label
                      htmlFor={stateSelectId}
                      className="block text-sm font-semibold text-[var(--brand-navy)]"
                    >
                      State
                    </label>
                    <span
                      aria-live="polite"
                      className="text-[11px] font-medium text-[var(--brand-amber)]"
                    >
                      {autoFilledStateName ? `Auto-filled: ${autoFilledStateName}` : ''}
                    </span>
                  </div>
                  <select
                    id={stateSelectId}
                    name="state"
                    value={selectedStateSlug}
                    onChange={(e) => handleStateChange(e.target.value)}
                    className="min-h-12 w-full rounded-xl border border-[#cbb8a4] bg-[#fbf8f3] px-3.5 py-3 text-base text-[var(--text-primary)] transition-colors hover:border-[var(--brand-navy)]/50 focus-visible:border-[var(--brand-navy)] focus-visible:bg-white focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--brand-amber)]"
                  >
                    <option value="">All 36 States &amp; FCT</option>
                    {statesByZone.map(([zone, items]) => (
                      <optgroup key={zone} label={zone}>
                        {items.map((st) => (
                          <option key={st.slug} value={st.slug}>
                            {st.name}
                            {st.fellowshipCount > 0 ? ` (${st.fellowshipCount})` : ''}
                          </option>
                        ))}
                      </optgroup>
                    ))}
                  </select>
                </div>

                {/* Institution / Campus Combobox — searchable + dropdown filtered by state, auto-fills state */}
                <InstitutionCombobox
                  id={queryInputId}
                  name="q"
                  label="Institution or campus"
                  optionalHint
                  institutions={institutions}
                  selectedStateSlug={selectedStateSlug}
                  selectedStateName={selectedState?.name ?? null}
                  value={query}
                  onChange={handleQueryChange}
                  onSelectInstitution={handleSelectInstitution}
                  onAutoFillState={handleAutoFillState}
                  placeholder="Select or type campus (e.g. UNILAG, UI, ABU)"
                />

                {/* Primary Submit CTA */}
                <button
                  type="submit"
                  className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-full bg-[var(--brand-navy)] px-6 py-3 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-[var(--brand-navy-soft)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--brand-amber)]"
                >
                  <span>
                    {directFellowshipHref && selectedInstitution
                      ? `Open ${selectedInstitution.abbreviation || selectedInstitution.name} Fellowship`
                      : selectedState
                        ? `Explore ${selectedState.name} Fellowships`
                        : 'Find Your Fellowship'}
                  </span>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </button>
              </form>
            </search>

            {/* Quiet Utility Row: Nationwide Coverage Totals */}
            <div className="mt-4 flex flex-wrap items-center justify-between gap-x-4 gap-y-2 px-1 text-xs text-[var(--text-secondary)]">
              <span className="inline-flex items-center gap-1.5 font-medium">
                <Compass className="h-3.5 w-3.5 text-[var(--brand-amber)]" aria-hidden="true" />
                {coverage.totals.activeFellowships > 0 ? (
                  <>
                    {coverage.totals.activeFellowships} active{' '}
                    {coverage.totals.activeFellowships === 1 ? 'chapter' : 'chapters'} across{' '}
                    {coverage.totals.coveredStates}{' '}
                    {coverage.totals.coveredStates === 1 ? 'state' : 'states'}
                  </>
                ) : (
                  <>36 States &amp; FCT indexed nationwide</>
                )}
              </span>

              <Link
                href="/fellowships"
                className="font-semibold text-[var(--brand-navy)] underline decoration-[var(--brand-amber)]/60 underline-offset-4 transition-colors hover:text-[var(--brand-amber)]"
              >
                Browse full directory →
              </Link>
            </div>
          </div>

          {/* Right Column: Interactive Nigeria Map (desktop) / State Campuses List (mobile) */}
          <div className={`${selectedState ? '' : 'hidden '}lg:col-span-7 lg:block`}>
            {/* Mobile: show selected state's campuses inline without rendering the map */}
            {selectedState ? (
              <div className="overflow-hidden rounded-2xl border border-[var(--border-subtle)] bg-white shadow-[0_12px_32px_-22px_rgba(54,7,12,0.18)] lg:hidden">
                <div className="flex items-center justify-between gap-2 border-b border-[var(--border-subtle)] bg-[#fbf8f3] px-4 py-3">
                  <div>
                    <p className="font-serif text-base font-semibold text-[var(--brand-navy)]">
                      {selectedState.name} Campuses
                    </p>
                    <p className="text-xs text-[var(--text-secondary)]">
                      {selectedStateInstitutions.active.length > 0
                        ? `${selectedStateInstitutions.active.length} active ${selectedStateInstitutions.active.length === 1 ? 'fellowship' : 'fellowships'}`
                        : 'No active fellowship listed yet'}
                    </p>
                  </div>
                  <Link
                    href={buildFellowshipsHref(selectedState.slug)}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--brand-amber)] hover:text-[var(--brand-navy)]"
                  >
                    <span>View all</span>
                    <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </Link>
                </div>

                {selectedStateInstitutions.active.length > 0 ? (
                  <ul className="divide-y divide-[var(--border-subtle)]">
                    {selectedStateInstitutions.active.slice(0, 6).map((inst) => (
                      <li key={inst.id}>
                        <Link
                          href={
                            inst.primaryFellowshipId
                              ? `/fellowships/${inst.primaryFellowshipId}`
                              : buildFellowshipsHref(inst.stateSlug, inst.name)
                          }
                          className="flex items-center justify-between gap-2 px-4 py-3 text-left transition-colors hover:bg-[#fbf8f3]"
                        >
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-1.5">
                              <Building2
                                className="h-3.5 w-3.5 shrink-0 text-[var(--brand-amber)]"
                                aria-hidden="true"
                              />
                              <span className="truncate text-sm font-semibold text-[var(--brand-navy)]">
                                {inst.name}
                              </span>
                            </div>
                            {inst.abbreviation || inst.verified ? (
                              <div className="mt-0.5 flex items-center gap-1.5 pl-5">
                                {inst.abbreviation ? (
                                  <span className="rounded bg-[#f4ece3] px-1.5 py-0.5 font-mono text-[10px] font-bold uppercase text-[var(--brand-navy)]">
                                    {inst.abbreviation}
                                  </span>
                                ) : null}
                                {inst.verified ? (
                                  <span className="inline-flex items-center gap-0.5 text-[11px] font-semibold text-emerald-800">
                                    <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                                    Verified
                                  </span>
                                ) : null}
                              </div>
                            ) : null}
                          </div>
                          <ArrowRight
                            className="h-4 w-4 shrink-0 text-[var(--brand-amber)]"
                            aria-hidden="true"
                          />
                        </Link>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <div className="p-4 text-xs text-[var(--text-secondary)]">
                    <p>
                      No campus fellowships are listed in <strong>{selectedState.name}</strong> yet.
                    </p>
                  </div>
                )}
              </div>
            ) : null}

            {/* Desktop: full interactive map */}
            <div className="hidden lg:block">
              <NigeriaFellowshipMap
                coverage={coverage}
                selectedStateSlug={selectedStateSlug}
                onSelectState={handleStateChange}
                mode="teaser"
                searchQuery={query}
                matchedStateSlugs={mapFilterMatch.stateSlugs}
                focusedInstitutionLabel={mapFilterMatch.label}
                directActionHref={directFellowshipHref}
                directActionLabel={
                  directFellowshipHref && selectedInstitution
                    ? `Open ${selectedInstitution.abbreviation || selectedInstitution.name}`
                    : null
                }
                institutions={institutions}
              />
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
