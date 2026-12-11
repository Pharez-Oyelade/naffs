'use client';

import {
  Building2,
  CalendarClock,
  CheckCircle2,
  Mail,
  MapPin,
  MessageCircle,
  Phone,
  RotateCcw,
  Search,
} from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useId, useMemo, useState, type FormEvent } from 'react';
import type {
  PublicFellowshipsPayload,
  PublicInstitutionOption,
  PublicOrgsCoveragePayload,
  PublicStateCoverageItem,
} from '@/lib/publicApi';
import { InstitutionCombobox } from './InstitutionCombobox';
import { buildFellowshipsHref, NigeriaFellowshipMap } from './NigeriaFellowshipMap';

const ZONE_ORDER = [
  'North Central',
  'North East',
  'North West',
  'South East',
  'South South',
  'South West',
] as const;

export interface FellowshipsDirectoryClientProps {
  coverage: PublicOrgsCoveragePayload;
  institutions: readonly PublicInstitutionOption[];
  fellowships: PublicFellowshipsPayload;
  initialStateSlug: string;
  initialQuery: string;
  showMissingNotice: boolean;
}

export function FellowshipsDirectoryClient({
  coverage,
  institutions,
  fellowships,
  initialStateSlug,
  initialQuery,
  showMissingNotice,
}: FellowshipsDirectoryClientProps) {
  const router = useRouter();
  const filterHeadingId = useId();
  const stateSelectId = useId();
  const queryInputId = useId();

  const [stateSlug, setStateSlug] = useState(initialStateSlug);
  const [query, setQuery] = useState(initialQuery);
  const [autoFilledStateName, setAutoFilledStateName] = useState<string | null>(null);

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

  const activeStateObj = useMemo(
    () => coverage.states.find((s) => s.slug === initialStateSlug) ?? null,
    [coverage.states, initialStateSlug],
  );

  const formStateObj = useMemo(
    () => coverage.states.find((s) => s.slug === stateSlug) ?? null,
    [coverage.states, stateSlug],
  );

  function resolveNextQueryForState(nextSlug: string, currentQuery: string): string {
    if (!nextSlug || !currentQuery.trim()) return currentQuery;
    const qLower = currentQuery.trim().toLowerCase();
    const matchedOther = institutions.find(
      (inst) =>
        inst.stateSlug !== nextSlug &&
        (inst.name.toLowerCase() === qLower || inst.slug.toLowerCase() === qLower),
    );
    return matchedOther ? '' : currentQuery;
  }

  function handleStateSelectChange(nextSlug: string) {
    setStateSlug(nextSlug);
    setAutoFilledStateName(null);
    setQuery((prev) => resolveNextQueryForState(nextSlug, prev));
  }

  function handleAutoFillState(inst: PublicInstitutionOption) {
    if (stateSlug !== inst.stateSlug) {
      setStateSlug(inst.stateSlug);
      setAutoFilledStateName(inst.stateName);
    }
  }

  function handleSelectInstitution(inst: PublicInstitutionOption) {
    setQuery(inst.name);
    handleAutoFillState(inst);
  }

  function handleQueryChange(nextVal: string) {
    setQuery(nextVal);
    if (!nextVal.trim()) {
      setAutoFilledStateName(null);
    }
  }

  function handleFormSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    router.push(buildFellowshipsHref(stateSlug, query), { scroll: false });
  }

  function handleMapSelectState(nextSlug: string) {
    const nextQuery = resolveNextQueryForState(nextSlug, query);
    setStateSlug(nextSlug);
    setQuery(nextQuery);
    setAutoFilledStateName(null);
    router.push(buildFellowshipsHref(nextSlug, nextQuery), { scroll: false });
  }

  function handleClearAll() {
    setStateSlug('');
    setQuery('');
    setAutoFilledStateName(null);
    router.push('/fellowships', { scroll: false });
  }

  const hasActiveFilters = Boolean(initialStateSlug || initialQuery);

  return (
    <div className="space-y-10">
      {/* Missing Campus Banner when navigated from "Campus not listed?" */}
      {showMissingNotice ? (
        <div
          role="status"
          className="rounded-2xl border border-[var(--brand-amber)]/35 bg-[#fdf6e9] p-5 text-sm text-[var(--brand-navy)] sm:p-6"
        >
          <p className="font-serif text-lg font-semibold">Don&apos;t see your campus listed yet?</p>
          <p className="mt-1.5 max-w-3xl leading-relaxed text-[var(--text-secondary)]">
            Our nationwide campus directory is actively growing with verified chapters. Self-service
            campus submissions and student connection requests are coming in our next directory
            update—in the meantime, state &amp; national coordinators can register chapters directly
            through the Secretariat or Admin Portal.
          </p>
        </div>
      ) : null}

      {/* Top Split: Filter Controls + Reusable Interactive Nigeria Map */}
      <div className="grid grid-cols-1 items-start gap-8 lg:grid-cols-12">
        <search className="block rounded-2xl border border-[var(--border-subtle)] bg-white p-5 shadow-[0_12px_32px_-22px_rgba(54,7,12,0.16)] sm:p-6 lg:col-span-5">
          <h2
            id={filterHeadingId}
            className="font-serif text-xl font-semibold text-[var(--brand-navy)]"
          >
            Filter Campus Chapters
          </h2>
          <p className="mt-1 text-sm text-[var(--text-secondary)]">
            Choose a state or search by university, polytechnic, or college name.
          </p>

          <form
            action="/fellowships"
            method="GET"
            onSubmit={handleFormSubmit}
            aria-labelledby={filterHeadingId}
            className="mt-5 space-y-4"
          >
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
                value={stateSlug}
                onChange={(e) => handleStateSelectChange(e.target.value)}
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

            <InstitutionCombobox
              id={queryInputId}
              name="q"
              label="Institution or campus"
              institutions={institutions}
              selectedStateSlug={stateSlug}
              selectedStateName={formStateObj?.name ?? null}
              value={query}
              onChange={handleQueryChange}
              onSelectInstitution={handleSelectInstitution}
              onAutoFillState={handleAutoFillState}
              placeholder="Select or type campus (e.g. UNILAG, UI, ABU)"
            />

            <div className="flex flex-wrap items-center gap-2.5 pt-1">
              <button
                type="submit"
                className="inline-flex min-h-12 flex-1 items-center justify-center gap-2 rounded-full bg-[var(--brand-navy)] px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[var(--brand-navy-soft)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--brand-amber)]"
              >
                <Search className="h-4 w-4" aria-hidden="true" />
                <span>Apply Filters</span>
              </button>

              {hasActiveFilters || stateSlug || query ? (
                <button
                  type="button"
                  onClick={handleClearAll}
                  className="inline-flex min-h-12 items-center justify-center gap-1.5 rounded-full border border-[var(--border-subtle)] bg-[#fbf8f3] px-4 py-2.5 text-sm font-semibold text-[var(--text-secondary)] transition-colors hover:border-[var(--brand-navy)]/30 hover:text-[var(--brand-navy)]"
                >
                  <RotateCcw className="h-4 w-4" aria-hidden="true" />
                  <span>Reset</span>
                </button>
              ) : null}
            </div>
          </form>

          {/* Compact National Summary */}
          <dl className="mt-6 grid grid-cols-2 gap-3 border-t border-[var(--border-subtle)] pt-5">
            <div className="rounded-xl bg-[#fbf8f3] px-3.5 py-2.5">
              <dt className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
                States Indexed
              </dt>
              <dd className="mt-0.5 font-serif text-xl font-semibold text-[var(--brand-navy)]">
                {coverage.totals.totalStates}
              </dd>
            </div>
            <div className="rounded-xl bg-[#fbf8f3] px-3.5 py-2.5">
              <dt className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
                Active Chapters
              </dt>
              <dd className="mt-0.5 font-serif text-xl font-semibold text-[var(--brand-navy)]">
                {coverage.totals.activeFellowships}
              </dd>
            </div>
          </dl>
        </search>

        <div className="lg:col-span-7">
          <NigeriaFellowshipMap
            coverage={coverage}
            selectedStateSlug={stateSlug}
            onSelectState={handleMapSelectState}
            mode="directory"
          />
        </div>
      </div>

      {/* Results Header */}
      <section aria-label="Fellowship search results" className="space-y-5">
        <div className="flex flex-wrap items-end justify-between gap-3 border-b border-[var(--border-subtle)] pb-4">
          <div>
            <h2 className="font-serif text-2xl font-semibold text-[var(--brand-navy)]">
              {activeStateObj
                ? `${activeStateObj.name} Campus Fellowships`
                : 'Nationwide Campus Fellowships'}
            </h2>
            <p className="mt-1 text-sm text-[var(--text-secondary)]">
              Showing {fellowships.items.length} of {fellowships.pagination.total}{' '}
              {fellowships.pagination.total === 1 ? 'chapter' : 'chapters'}
              {initialQuery ? ` matching “${initialQuery}”` : ''}.
            </p>
          </div>

          {hasActiveFilters ? (
            <button
              type="button"
              onClick={handleClearAll}
              className="text-sm font-semibold text-[var(--brand-navy)] underline decoration-[var(--brand-amber)]/60 underline-offset-4 hover:text-[var(--brand-amber)]"
            >
              View all states
            </button>
          ) : null}
        </div>

        {/* Directory Listing or Empty State */}
        {fellowships.items.length > 0 ? (
          <ul className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
            {fellowships.items.map((item, idx) => {
              const institutionName = item.institutionId?.name ?? 'Campus Fellowship';
              const stateName = item.stateId?.name ?? '';
              const channels = item.publicChannels;
              const meeting = item.meetingInfo;
              const isDeferred = idx >= 4;

              return (
                <li
                  key={item._id}
                  className={`flex flex-col justify-between rounded-2xl border border-[var(--border-subtle)] bg-white p-5 shadow-[0_10px_28px_-22px_rgba(54,7,12,0.16)] ${
                    isDeferred ? 'deferred-directory-card' : ''
                  }`}
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <span className="inline-flex items-center gap-1 rounded-full bg-[#fbf8f3] px-2.5 py-1 text-[11px] font-semibold text-[var(--brand-amber)]">
                        <MapPin className="h-3 w-3" aria-hidden="true" />
                        <span>{stateName || 'Nigeria'}</span>
                      </span>

                      {item.verified ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-800">
                          <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                          <span>Verified</span>
                        </span>
                      ) : null}
                    </div>

                    <h3 className="mt-3 font-serif text-xl font-semibold leading-snug text-[var(--brand-navy)]">
                      {institutionName}
                    </h3>

                    {item.campusName ? (
                      <p className="mt-1 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-[var(--text-secondary)]">
                        <Building2 className="h-3.5 w-3.5 text-[var(--brand-amber)]" aria-hidden="true" />
                        <span>{item.campusName}</span>
                      </p>
                    ) : null}

                    {item.about ? (
                      <p className="mt-2.5 line-clamp-3 text-sm leading-relaxed text-[var(--text-secondary)]">
                        {item.about}
                      </p>
                    ) : null}

                    {meeting?.days || meeting?.time || meeting?.venue ? (
                      <div className="mt-4 rounded-xl bg-[#fbf8f3] p-3 text-xs text-[var(--text-secondary)]">
                        <div className="flex items-center gap-1.5 font-semibold text-[var(--brand-navy)]">
                          <CalendarClock className="h-3.5 w-3.5 text-[var(--brand-amber)]" aria-hidden="true" />
                          <span>
                            {[meeting.days, meeting.time].filter(Boolean).join(' · ') || 'Weekly Fellowship'}
                          </span>
                        </div>
                        {meeting.venue ? <p className="mt-1">{meeting.venue}</p> : null}
                      </div>
                    ) : null}
                  </div>

                  {/* Low-Data Direct Contact Links */}
                  {channels?.whatsappUrl || channels?.phone || channels?.email ? (
                    <div className="mt-4 flex flex-wrap gap-2 border-t border-[var(--border-subtle)] pt-4">
                      {channels.whatsappUrl ? (
                        <a
                          href={channels.whatsappUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex min-h-9 items-center gap-1.5 rounded-full bg-[var(--brand-navy)] px-3.5 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-[var(--brand-navy-soft)]"
                        >
                          <MessageCircle className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>WhatsApp</span>
                        </a>
                      ) : null}
                      {channels.phone ? (
                        <a
                          href={`tel:${channels.phone}`}
                          className="inline-flex min-h-9 items-center gap-1.5 rounded-full border border-[var(--border-subtle)] bg-[#fbf8f3] px-3.5 py-1.5 text-xs font-semibold text-[var(--brand-navy)] transition-colors hover:border-[var(--brand-navy)]/30"
                        >
                          <Phone className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Call</span>
                        </a>
                      ) : null}
                      {channels.email ? (
                        <a
                          href={`mailto:${channels.email}`}
                          className="inline-flex min-h-9 items-center gap-1.5 rounded-full border border-[var(--border-subtle)] bg-[#fbf8f3] px-3.5 py-1.5 text-xs font-semibold text-[var(--brand-navy)] transition-colors hover:border-[var(--brand-navy)]/30"
                        >
                          <Mail className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Email</span>
                        </a>
                      ) : null}
                    </div>
                  ) : null}
                </li>
              );
            })}
          </ul>
        ) : (
          <div className="rounded-2xl border border-dashed border-[#cbb8a4] bg-white px-6 py-12 text-center">
            <p className="font-serif text-2xl font-semibold text-[var(--brand-navy)]">
              {activeStateObj
                ? `No verified chapters listed in ${activeStateObj.name} yet`
                : 'No matching campus chapters found yet'}
            </p>
            <p className="mx-auto mt-2 max-w-xl text-sm leading-relaxed text-[var(--text-secondary)]">
              {hasActiveFilters
                ? 'Try clearing your filters or picking a nearby state on the map. Verified chapters are added continuously by state and national coordinators.'
                : 'Verified chapters across Nigerian universities, polytechnics, and colleges are currently being populated into the directory.'}
            </p>
            <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
              {hasActiveFilters ? (
                <button
                  type="button"
                  onClick={handleClearAll}
                  className="inline-flex min-h-11 items-center gap-2 rounded-full bg-[var(--brand-navy)] px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[var(--brand-navy-soft)]"
                >
                  <span>Clear Filters</span>
                </button>
              ) : null}
              <Link
                href="/about"
                className="inline-flex min-h-11 items-center gap-2 rounded-full border border-[var(--border-subtle)] bg-[#fbf8f3] px-5 py-2.5 text-sm font-semibold text-[var(--brand-navy)] transition-colors hover:border-[var(--brand-navy)]/35"
              >
                <span>About NaFFS</span>
              </Link>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
