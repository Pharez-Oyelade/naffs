'use client';

import { Building2, Check, ChevronDown, Search, X } from 'lucide-react';
import {
  useDeferredValue,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
} from 'react';
import type { PublicInstitutionOption } from '@/lib/publicApi';

const MAX_VISIBLE_OPTIONS = 40;
const IGNORED_ACRONYM_WORDS = new Set(['of', 'the', 'and', 'for', 'in', 'at', 'on']);

export interface IndexedInstitution {
  readonly item: PublicInstitutionOption;
  readonly nameLower: string;
  readonly slugLower: string;
  readonly abbreviationLower: string;
  readonly stateNameLower: string;
  readonly acronym: string;
  readonly words: readonly string[];
}

export interface FilteredInstitutionsResult {
  readonly primary: readonly PublicInstitutionOption[];
  readonly otherStates: readonly PublicInstitutionOption[];
  readonly totalPrimaryCount: number;
  readonly totalOtherCount: number;
}

const TYPE_LABELS: Record<string, string> = {
  university: 'University',
  polytechnic: 'Polytechnic',
  college_of_education: 'College of Education',
  monotechnic: 'Monotechnic',
  other: 'Institution',
};

function computeAcronym(name: string): string {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length > 0 && !IGNORED_ACRONYM_WORDS.has(w))
    .map((w) => w[0])
    .join('');
}

export function buildInstitutionSearchIndex(
  institutions: readonly PublicInstitutionOption[],
): readonly IndexedInstitution[] {
  return institutions.map((item) => {
    const nameLower = item.name.toLowerCase();
    const slugLower = item.slug.toLowerCase();
    const words = nameLower
      .replace(/[^a-z0-9\s]/g, ' ')
      .split(/\s+/)
      .filter(Boolean);

    return {
      item,
      nameLower,
      slugLower,
      abbreviationLower: (item.abbreviation ?? '').trim().toLowerCase(),
      stateNameLower: item.stateName.toLowerCase(),
      acronym: computeAcronym(item.name),
      words,
    };
  });
}

function scoreEntry(
  entry: IndexedInstitution,
  q: string,
  includeStateName: boolean,
): number {
  if (!q) return 1;
  if (
    entry.slugLower === q ||
    entry.nameLower === q ||
    entry.acronym === q ||
    (entry.abbreviationLower && entry.abbreviationLower === q)
  ) {
    return 100;
  }
  if (entry.abbreviationLower && entry.abbreviationLower.startsWith(q)) return 85;
  if (entry.nameLower.startsWith(q) || entry.slugLower.startsWith(q)) return 80;
  if (entry.acronym.startsWith(q) && q.length >= 2) return 75;
  if (entry.words.some((w) => w.startsWith(q))) return 60;
  if (entry.nameLower.includes(q) || entry.slugLower.includes(q)) return 40;
  if (includeStateName && entry.stateNameLower.includes(q)) return 20;
  return 0;
}

function normalizeInstitutionQuery(rawQuery: string): string {
  return rawQuery.trim().toLowerCase().replace(/^fsf[\s-]+/i, '').trim();
}

export function filterIndexedInstitutions(
  indexed: readonly IndexedInstitution[],
  selectedStateSlug: string,
  rawQuery: string,
  maxVisible = MAX_VISIBLE_OPTIONS,
): FilteredInstitutionsResult {
  const q = normalizeInstitutionQuery(rawQuery);
  const hasState = Boolean(selectedStateSlug);

  const primaryScored: Array<{ item: PublicInstitutionOption; score: number }> = [];
  const otherScored: Array<{ item: PublicInstitutionOption; score: number }> = [];

  for (const entry of indexed) {
    const inSelectedState = !hasState || entry.item.stateSlug === selectedStateSlug;
    if (inSelectedState) {
      const score = scoreEntry(entry, q, !hasState);
      if (score > 0) {
        primaryScored.push({ item: entry.item, score });
      }
    } else if (q.length >= 2) {
      const score = scoreEntry(entry, q, false);
      if (score >= 40) {
        otherScored.push({ item: entry.item, score });
      }
    }
  }

  const sortScored = (
    a: { item: PublicInstitutionOption; score: number },
    b: { item: PublicInstitutionOption; score: number },
  ) => (b.score !== a.score ? b.score - a.score : a.item.name.localeCompare(b.item.name));

  primaryScored.sort(sortScored);
  otherScored.sort(sortScored);

  const includeOther = hasState && q.length >= 2 && primaryScored.length < 5 && otherScored.length > 0;
  const primarySlice = primaryScored.slice(0, maxVisible).map((s) => s.item);
  const remainingSlots = Math.max(0, maxVisible - primarySlice.length);
  const otherSlice = includeOther
    ? otherScored.slice(0, Math.min(8, remainingSlots)).map((s) => s.item)
    : [];

  return {
    primary: primarySlice,
    otherStates: otherSlice,
    totalPrimaryCount: primaryScored.length,
    totalOtherCount: includeOther ? otherScored.length : 0,
  };
}

export function findExactInstitutionMatch(
  indexed: readonly IndexedInstitution[],
  rawQuery: string,
  selectedStateSlug: string,
): PublicInstitutionOption | null {
  const q = normalizeInstitutionQuery(rawQuery);
  if (q.length < 2) return null;

  const matches = indexed.filter(
    (entry) =>
      entry.nameLower === q ||
      entry.slugLower === q ||
      (entry.abbreviationLower.length >= 2 && entry.abbreviationLower === q) ||
      (entry.acronym.length >= 2 && entry.acronym === q),
  );

  if (matches.length === 1) {
    return matches[0].item;
  }

  if (matches.length > 1 && selectedStateSlug) {
    const scoped = matches.filter((m) => m.item.stateSlug === selectedStateSlug);
    if (scoped.length === 1) return scoped[0].item;
  }

  return null;
}

export interface InstitutionComboboxProps {
  id: string;
  name?: string;
  label?: string;
  optionalHint?: boolean;
  institutions: readonly PublicInstitutionOption[];
  selectedStateSlug: string;
  selectedStateName?: string | null;
  value: string;
  onChange: (nextValue: string) => void;
  onSelectInstitution: (institution: PublicInstitutionOption) => void;
  onAutoFillState?: (institution: PublicInstitutionOption) => void;
  placeholder?: string;
}

export function InstitutionCombobox({
  id,
  name = 'q',
  label = 'Institution or campus',
  optionalHint = false,
  institutions,
  selectedStateSlug,
  selectedStateName,
  value,
  onChange,
  onSelectInstitution,
  onAutoFillState,
  placeholder = 'Select or type campus (e.g. UNILAG, UI, ABU)',
}: InstitutionComboboxProps) {
  const listboxId = useId();
  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const optionRefs = useRef<Record<string, HTMLLIElement | null>>({});

  const [isOpen, setIsOpen] = useState(false);
  const [openUpward, setOpenUpward] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);

  const deferredQuery = useDeferredValue(value);

  const indexed = useMemo(
    () => buildInstitutionSearchIndex(institutions),
    [institutions],
  );

  const filtered = useMemo(
    () => filterIndexedInstitutions(indexed, selectedStateSlug, deferredQuery),
    [indexed, selectedStateSlug, deferredQuery],
  );

  const flatOptions = useMemo(
    () => [...filtered.primary, ...filtered.otherStates],
    [filtered.primary, filtered.otherStates],
  );

  // Close on outside pointer click
  useEffect(() => {
    if (!isOpen) return;
    function handleOutsidePointer(e: PointerEvent) {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false);
        setActiveIndex(-1);
      }
    }
    document.addEventListener('pointerdown', handleOutsidePointer);
    return () => document.removeEventListener('pointerdown', handleOutsidePointer);
  }, [isOpen]);

  // Keep highlighted option scrolled into view during keyboard navigation
  useEffect(() => {
    if (!isOpen || activeIndex < 0) return;
    const option = flatOptions[activeIndex];
    if (option) {
      optionRefs.current[option.id]?.scrollIntoView({ block: 'nearest' });
    }
  }, [isOpen, activeIndex, flatOptions]);

  function openDropdown() {
    if (containerRef.current) {
      const rect = containerRef.current.getBoundingClientRect();
      const spaceBelow = window.innerHeight - rect.bottom;
      const spaceAbove = rect.top;
      setOpenUpward(spaceBelow < 140 && spaceAbove > 220);
    }
    setIsOpen(true);
  }

  function handleInputChange(nextRaw: string) {
    onChange(nextRaw);
    setActiveIndex(-1);
    if (!isOpen) openDropdown();

    // Auto-fill state without hijacking the user's typed text when an unambiguous institution is entered
    if (!selectedStateSlug && onAutoFillState) {
      const exact = findExactInstitutionMatch(indexed, nextRaw, selectedStateSlug);
      if (exact) {
        onAutoFillState(exact);
      }
    }
  }

  function handlePick(inst: PublicInstitutionOption) {
    onSelectInstitution(inst);
    setIsOpen(false);
    setActiveIndex(-1);
    inputRef.current?.focus();
  }

  function handleKeyDown(e: KeyboardEvent<HTMLInputElement>) {
    if (e.nativeEvent.isComposing) return;

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (!isOpen) {
        openDropdown();
        setActiveIndex(flatOptions.length > 0 ? 0 : -1);
      } else if (flatOptions.length > 0) {
        setActiveIndex((prev) => (prev + 1) % flatOptions.length);
      }
      return;
    }

    if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (!isOpen) {
        openDropdown();
        setActiveIndex(flatOptions.length > 0 ? flatOptions.length - 1 : -1);
      } else if (flatOptions.length > 0) {
        setActiveIndex((prev) => (prev <= 0 ? flatOptions.length - 1 : prev - 1));
      }
      return;
    }

    if (e.key === 'Home' && isOpen && flatOptions.length > 0) {
      e.preventDefault();
      setActiveIndex(0);
      return;
    }

    if (e.key === 'End' && isOpen && flatOptions.length > 0) {
      e.preventDefault();
      setActiveIndex(flatOptions.length - 1);
      return;
    }

    if (e.key === 'Escape' && isOpen) {
      e.preventDefault();
      setIsOpen(false);
      setActiveIndex(-1);
      return;
    }

    if (e.key === 'Enter' && isOpen && activeIndex >= 0 && flatOptions[activeIndex]) {
      e.preventDefault();
      handlePick(flatOptions[activeIndex]);
      return;
    }

    if (e.key === 'Tab' && isOpen) {
      setIsOpen(false);
      setActiveIndex(-1);
    }
  }

  const activeOption = activeIndex >= 0 ? flatOptions[activeIndex] : undefined;
  const activeDescendantId = activeOption ? `${listboxId}-opt-${activeOption.id}` : undefined;
  const normalizedValue = normalizeInstitutionQuery(value);

  return (
    <div ref={containerRef} className="relative">
      <label htmlFor={id} className="mb-1.5 block text-sm font-semibold text-[var(--brand-navy)]">
        {label}{' '}
        {optionalHint ? (
          <span className="font-normal text-[var(--text-secondary)]">(optional)</span>
        ) : null}
      </label>

      <div className="relative">
        <Search
          className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-secondary)]"
          aria-hidden="true"
        />

        <input
          ref={inputRef}
          id={id}
          name={name}
          type="text"
          role="combobox"
          aria-autocomplete="list"
          aria-expanded={isOpen}
          aria-controls={listboxId}
          aria-activedescendant={activeDescendantId}
          value={value}
          onChange={(e) => handleInputChange(e.target.value)}
          onFocus={() => openDropdown()}
          onKeyDown={handleKeyDown}
          placeholder={placeholder}
          autoComplete="off"
          autoCorrect="off"
          autoCapitalize="none"
          spellCheck={false}
          enterKeyHint="search"
          className="min-h-12 w-full rounded-xl border border-[#cbb8a4] bg-[#fbf8f3] py-3 pl-10 pr-16 text-base text-[var(--text-primary)] placeholder:text-[var(--text-secondary)]/70 transition-colors hover:border-[var(--brand-navy)]/50 focus-visible:border-[var(--brand-navy)] focus-visible:bg-white focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--brand-amber)]"
        />

        <div className="absolute right-1.5 top-1/2 flex -translate-y-1/2 items-center gap-0.5">
          {value ? (
            <button
              type="button"
              onClick={() => {
                onChange('');
                setActiveIndex(-1);
                inputRef.current?.focus();
              }}
              aria-label="Clear institution"
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[var(--text-secondary)] transition-colors hover:bg-[#efe4d7] hover:text-[var(--brand-navy)]"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          ) : null}

          <button
            type="button"
            tabIndex={-1}
            aria-label={isOpen ? 'Close institutions dropdown' : 'Open institutions dropdown'}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => {
              if (isOpen) {
                setIsOpen(false);
                setActiveIndex(-1);
              } else {
                inputRef.current?.focus();
                openDropdown();
              }
            }}
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[var(--text-secondary)] transition-colors hover:bg-[#efe4d7] hover:text-[var(--brand-navy)]"
          >
            <ChevronDown
              className={`h-4 w-4 transition-transform duration-150 ${isOpen ? 'rotate-180' : ''}`}
              aria-hidden="true"
            />
          </button>
        </div>
      </div>

      {/* Dropdown Listbox */}
      {isOpen ? (
        <div
          className={`absolute inset-x-0 z-30 overflow-hidden rounded-xl border border-[#cbb8a4] bg-white shadow-[0_18px_40px_-14px_rgba(54,7,12,0.28)] ${
            openUpward ? 'bottom-[calc(100%+6px)]' : 'top-[calc(100%+6px)]'
          }`}
        >
          {/* Context Header */}
          <div className="flex items-center justify-between gap-2 border-b border-[var(--border-subtle)] bg-[#fbf8f3] px-3.5 py-2 text-[11px] font-semibold text-[var(--text-secondary)]">
            <span>
              {selectedStateSlug
                ? `Institutions in ${selectedStateName || selectedStateSlug}`
                : 'All recorded institutions'}
            </span>
            <span className="tabular-nums text-[var(--brand-amber)]">
              {filtered.totalPrimaryCount}
              {filtered.totalPrimaryCount === 1 ? ' match' : ' matches'}
            </span>
          </div>

          <ul
            id={listboxId}
            role="listbox"
            aria-label={
              selectedStateName
                ? `Institutions in ${selectedStateName}`
                : 'Recorded Nigerian institutions'
            }
            className="max-h-64 overflow-y-auto overscroll-contain py-1"
          >
            {flatOptions.length > 0 ? (
              <>
                {filtered.primary.map((inst, idx) => {
                  const isHighlighted = idx === activeIndex;
                  const isSelected =
                    inst.name.toLowerCase() === normalizedValue ||
                    Boolean(
                      inst.abbreviation &&
                        inst.abbreviation.trim().toLowerCase() === normalizedValue,
                    );
                  const typeLabel = TYPE_LABELS[inst.type] ?? 'Institution';

                  return (
                    <li
                      key={inst.id}
                      id={`${listboxId}-opt-${inst.id}`}
                      ref={(el) => {
                        optionRefs.current[inst.id] = el;
                      }}
                      role="option"
                      aria-selected={isSelected}
                      onMouseDown={(e) => e.preventDefault()}
                      onMouseEnter={() => setActiveIndex(idx)}
                      onClick={() => handlePick(inst)}
                      className={`flex cursor-pointer items-center justify-between gap-3 px-3.5 py-2.5 text-sm transition-colors ${
                        isHighlighted
                          ? 'bg-[#f4ece3] text-[var(--brand-navy)]'
                          : 'text-[var(--text-primary)] hover:bg-[#fbf8f3]'
                      }`}
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5 font-medium leading-snug">
                          <Building2
                            className="h-3.5 w-3.5 shrink-0 text-[var(--brand-amber)]"
                            aria-hidden="true"
                          />
                          <span className="truncate">{inst.name}</span>
                          {inst.abbreviation ? (
                            <span className="shrink-0 rounded bg-[#f4ece3] px-1.5 py-0.5 font-mono text-[10px] font-bold uppercase text-[var(--brand-navy)]">
                              {inst.abbreviation}
                            </span>
                          ) : null}
                        </div>
                        <p className="mt-0.5 pl-5 text-[11px] text-[var(--text-secondary)]">
                          {typeLabel}
                          {!selectedStateSlug ? ` · ${inst.stateName}` : ''}
                        </p>
                      </div>

                      <div className="flex shrink-0 items-center gap-1.5">
                        {!selectedStateSlug ? (
                          <span className="rounded-full border border-[var(--border-subtle)] bg-[#fbf8f3] px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-[var(--brand-navy)]">
                            {inst.stateCode || inst.stateName}
                          </span>
                        ) : null}
                        {isSelected ? (
                          <Check
                            className="h-4 w-4 text-[var(--brand-navy)]"
                            aria-hidden="true"
                          />
                        ) : null}
                      </div>
                    </li>
                  );
                })}

                {filtered.otherStates.length > 0 ? (
                  <>
                    <li
                      role="presentation"
                      className="mt-1 border-t border-[var(--border-subtle)] bg-[#fbf8f3] px-3.5 py-1.5 text-[11px] font-semibold text-[var(--text-secondary)]"
                    >
                      Found in other states (selecting updates State)
                    </li>
                    {filtered.otherStates.map((inst, offsetIdx) => {
                      const idx = filtered.primary.length + offsetIdx;
                      const isHighlighted = idx === activeIndex;
                      const isSelected =
                        inst.name.toLowerCase() === normalizedValue ||
                        Boolean(
                          inst.abbreviation &&
                            inst.abbreviation.trim().toLowerCase() === normalizedValue,
                        );
                      const typeLabel = TYPE_LABELS[inst.type] ?? 'Institution';

                      return (
                        <li
                          key={inst.id}
                          id={`${listboxId}-opt-${inst.id}`}
                          ref={(el) => {
                            optionRefs.current[inst.id] = el;
                          }}
                          role="option"
                          aria-selected={isSelected}
                          onMouseDown={(e) => e.preventDefault()}
                          onMouseEnter={() => setActiveIndex(idx)}
                          onClick={() => handlePick(inst)}
                          className={`flex cursor-pointer items-center justify-between gap-3 px-3.5 py-2.5 text-sm transition-colors ${
                            isHighlighted
                              ? 'bg-[#f4ece3] text-[var(--brand-navy)]'
                              : 'text-[var(--text-primary)] hover:bg-[#fbf8f3]'
                          }`}
                        >
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-1.5 font-medium leading-snug">
                              <Building2
                                className="h-3.5 w-3.5 shrink-0 text-[var(--brand-amber)]"
                                aria-hidden="true"
                              />
                              <span className="truncate">{inst.name}</span>
                          {inst.abbreviation ? (
                            <span className="shrink-0 rounded bg-[#f4ece3] px-1.5 py-0.5 font-mono text-[10px] font-bold uppercase text-[var(--brand-navy)]">
                              {inst.abbreviation}
                            </span>
                          ) : null}
                            </div>
                            <p className="mt-0.5 pl-5 text-[11px] text-[var(--text-secondary)]">
                              {typeLabel} · {inst.stateName}
                            </p>
                          </div>

                          <span className="shrink-0 rounded-full border border-[var(--brand-amber)]/35 bg-[#fdf6e9] px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-[var(--brand-amber)]">
                            {inst.stateName}
                          </span>
                        </li>
                      );
                    })}
                  </>
                ) : null}
              </>
            ) : (
              <li
                role="presentation"
                className="px-3.5 py-4 text-center text-xs leading-relaxed text-[var(--text-secondary)]"
              >
                {institutions.length === 0
                  ? 'No institutions recorded yet — type any campus name to search.'
                  : selectedStateSlug && !value.trim()
                    ? `No institutions recorded in ${selectedStateName || selectedStateSlug} yet — you can still type any campus name.`
                    : `No recorded institution matching “${value.trim()}” — press Enter to search fellowships anyway.`}
              </li>
            )}
          </ul>

          {filtered.totalPrimaryCount > filtered.primary.length ? (
            <div className="border-t border-[var(--border-subtle)] bg-[#fbf8f3] px-3.5 py-1.5 text-[11px] text-[var(--text-secondary)]">
              Showing top {filtered.primary.length} of {filtered.totalPrimaryCount} — type to narrow
              results.
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
