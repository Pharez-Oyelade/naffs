'use client';

import { ArrowRight, MapPin, RotateCcw } from 'lucide-react';
import Link from 'next/link';
import { useMemo, useRef, useState, type KeyboardEvent } from 'react';
import type { PublicOrgsCoveragePayload, PublicStateCoverageItem } from '@/lib/publicApi';
import {
  NIGERIA_MAP_VIEWBOX,
  NIGERIA_STATE_SHAPES,
  type NigeriaStateShape,
} from './nigeriaMapPaths';

export interface NigeriaFellowshipMapProps {
  coverage: PublicOrgsCoveragePayload;
  selectedStateSlug: string;
  onSelectState: (slug: string) => void;
  mode?: 'teaser' | 'directory';
  searchQuery?: string;
  className?: string;
}

// Minimum polygon SVG area for permanently showing the 2-letter state code
const LABEL_AREA_THRESHOLD = 2100;

// Subtle centroid nudges for concave/narrow polygons so 2-letter codes sit cleanly inside
const LABEL_OFFSETS: Record<string, { dx: number; dy: number }> = {
  kebbi: { dx: 8, dy: -16 },
  ogun: { dx: 4, dy: 2 },
};

function formatStateStats(item: PublicStateCoverageItem | undefined): string {
  if (!item || item.fellowshipCount === 0) {
    return 'Directory expanding · open for campus submissions';
  }
  const chapters =
    item.fellowshipCount === 1 ? '1 campus chapter' : `${item.fellowshipCount} campus chapters`;
  if (item.verifiedCount > 0 && item.verifiedCount < item.fellowshipCount) {
    return `${chapters} (${item.verifiedCount} verified)`;
  }
  if (item.verifiedCount > 0) {
    return `${chapters} · verified`;
  }
  return chapters;
}

export function buildFellowshipsHref(stateSlug?: string, query?: string): string {
  const params = new URLSearchParams();
  if (stateSlug?.trim()) params.set('state', stateSlug.trim().toLowerCase());
  if (query?.trim()) params.set('q', query.trim());
  const qs = params.toString();
  return qs ? `/fellowships?${qs}` : '/fellowships';
}

export function NigeriaFellowshipMap({
  coverage,
  selectedStateSlug,
  onSelectState,
  mode = 'teaser',
  searchQuery = '',
  className = '',
}: NigeriaFellowshipMapProps) {
  const [hoveredSlug, setHoveredSlug] = useState<string | null>(null);
  const pathRefs = useRef<Record<string, SVGPathElement | null>>({});

  const coverageBySlug = useMemo(() => {
    const map = new Map<string, PublicStateCoverageItem>();
    for (const st of coverage.states) {
      map.set(st.slug, st);
    }
    return map;
  }, [coverage.states]);

  const activeSlug = hoveredSlug ?? (selectedStateSlug || null);
  const activeShape: NigeriaStateShape | null = useMemo(
    () => NIGERIA_STATE_SHAPES.find((s) => s.slug === activeSlug) ?? null,
    [activeSlug],
  );
  const selectedShape: NigeriaStateShape | null = useMemo(
    () => NIGERIA_STATE_SHAPES.find((s) => s.slug === selectedStateSlug) ?? null,
    [selectedStateSlug],
  );

  const activeCoverage = activeShape ? coverageBySlug.get(activeShape.slug) : undefined;
  const selectedCoverage = selectedShape ? coverageBySlug.get(selectedShape.slug) : undefined;

  // Roving tabIndex anchor so keyboard users can explore the map with arrows without 37 Tab stops
  const focusTargetSlug = selectedStateSlug || NIGERIA_STATE_SHAPES[0]?.slug || 'lagos';

  function handleStateClick(slug: string) {
    if (selectedStateSlug === slug) {
      onSelectState('');
    } else {
      onSelectState(slug);
    }
  }

  function handleStateKeyDown(e: KeyboardEvent<SVGPathElement>, index: number, slug: string) {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      handleStateClick(slug);
      return;
    }

    let nextIndex: number | null = null;
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
      nextIndex = (index + 1) % NIGERIA_STATE_SHAPES.length;
    } else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
      nextIndex = (index - 1 + NIGERIA_STATE_SHAPES.length) % NIGERIA_STATE_SHAPES.length;
    } else if (e.key === 'Home') {
      nextIndex = 0;
    } else if (e.key === 'End') {
      nextIndex = NIGERIA_STATE_SHAPES.length - 1;
    }

    if (nextIndex !== null) {
      e.preventDefault();
      const target = NIGERIA_STATE_SHAPES[nextIndex];
      if (target) {
        onSelectState(target.slug);
        pathRefs.current[target.slug]?.focus();
      }
    }
  }

  const displayShape = activeShape ?? selectedShape;
  const displayCoverage = activeShape ? activeCoverage : selectedCoverage;
  const hasAnySeededChapters = coverage.totals.activeFellowships > 0;

  return (
    <div
      className={`overflow-hidden rounded-2xl border border-[var(--border-subtle)] bg-white shadow-[0_12px_36px_-22px_rgba(54,7,12,0.22)] ${className}`}
    >
      {/* Top Map Header Bar */}
      {/* <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-subtle)] bg-[#fbf8f3] px-4 py-3 sm:px-5">
        <div className="flex items-center gap-2 text-xs font-semibold tracking-wide text-[var(--brand-navy)]">
          <MapPin className="h-3.5 w-3.5 text-[var(--brand-amber)]" aria-hidden="true" />
          <span>Interactive Nigeria Campus Map</span>
        </div>

        <div className="flex items-center gap-3 text-[11px] font-medium text-[var(--text-secondary)]">
          {hasAnySeededChapters ? (
            <span className="inline-flex items-center gap-1.5">
              <span
                className="h-2.5 w-2.5 rounded-full border border-[#c3923e] bg-[#ecd6b0]"
                aria-hidden="true"
              />
              Active chapters
            </span>
          ) : null}
          <span className="inline-flex items-center gap-1.5">
            <span
              className="h-2.5 w-2.5 rounded-full bg-[var(--brand-navy)]"
              aria-hidden="true"
            />
            Selected
          </span>
        </div>
      </div> */}

      {/* SVG Canvas */}
      <div className="relative bg-[radial-gradient(circle_at_50%_45%,#ffffff_0%,#fbf8f3_70%,#f4ece3_100%)] px-3 py-4 sm:px-6 sm:py-5">
        <svg
          viewBox={NIGERIA_MAP_VIEWBOX}
          role="group"
          aria-label="Interactive map of Nigeria's 36 states and Federal Capital Territory. Select a state or use arrow keys to navigate."
          className="mx-auto block h-auto w-full max-w-[560px] select-none"
          onMouseLeave={() => setHoveredSlug(null)}
        >
          {/* State Polygons */}
          <g>
            {NIGERIA_STATE_SHAPES.map((state, index) => {
              const info = coverageBySlug.get(state.slug);
              const count = info?.fellowshipCount ?? 0;
              const isSelected = selectedStateSlug === state.slug;
              const isHovered = hoveredSlug === state.slug;
              const hasChapters = count > 0;

              let fill = '#f2e8dc';
              let stroke = '#d7c3ae';
              let strokeWidth = 1.1;

              if (hasChapters) {
                fill = '#ecd6b0';
                stroke = '#c79b56';
              }
              if (isHovered && !isSelected) {
                fill = '#e0a938';
                stroke = '#561018';
                strokeWidth = 1.6;
              }
              if (isSelected) {
                fill = '#36070c';
                stroke = '#f0c259';
                strokeWidth = 2.1;
              }

              return (
                <path
                  key={state.slug}
                  ref={(el) => {
                    pathRefs.current[state.slug] = el;
                  }}
                  d={state.d}
                  fill={fill}
                  stroke={stroke}
                  strokeWidth={strokeWidth}
                  strokeLinejoin="round"
                  role="button"
                  tabIndex={state.slug === focusTargetSlug ? 0 : -1}
                  aria-pressed={isSelected}
                  aria-label={`${state.name} (${state.zone}): ${formatStateStats(info)}`}
                  onMouseEnter={() => setHoveredSlug(state.slug)}
                  onFocus={() => setHoveredSlug(state.slug)}
                  onBlur={() => setHoveredSlug((prev) => (prev === state.slug ? null : prev))}
                  onClick={() => handleStateClick(state.slug)}
                  onKeyDown={(e) => handleStateKeyDown(e, index, state.slug)}
                  className="cursor-pointer outline-none transition-[fill,stroke] duration-200 ease-out focus-visible:stroke-[#94600c] focus-visible:stroke-[3px]"
                >
                  <title>{`${state.name} · ${state.zone}`}</title>
                </path>
              );
            })}
          </g>

          {/* Subtle State Code Labels & Active Chapter Dots (non-interactive overlay) */}
          <g pointerEvents="none" aria-hidden="true">
            {NIGERIA_STATE_SHAPES.map((state) => {
              const info = coverageBySlug.get(state.slug);
              const count = info?.fellowshipCount ?? 0;
              const isSelected = selectedStateSlug === state.slug;
              const isHovered = hoveredSlug === state.slug;
              const isTinyStrip = state.area < 1000;
              const isNarrow = state.area < 1600;
              const showCode =
                !isTinyStrip && (state.area >= LABEL_AREA_THRESHOLD || isSelected || isHovered);
              const offset = LABEL_OFFSETS[state.slug] ?? { dx: 0, dy: 0 };
              const lx = state.labelX + offset.dx;
              const ly = state.labelY + offset.dy;

              return (
                <g key={`lbl-${state.slug}`}>
                  {isTinyStrip && (isSelected || isHovered) ? (
                    <circle
                      cx={lx}
                      cy={ly}
                      r={3.5}
                      fill={isSelected ? '#f0c259' : '#36070c'}
                      stroke={isSelected ? '#36070c' : '#fbf8f3'}
                      strokeWidth={1.2}
                    />
                  ) : null}
                  {count > 0 && !isSelected ? (
                    <circle
                      cx={lx}
                      cy={showCode ? ly - 10 : ly}
                      r={3.2}
                      fill="#561018"
                      stroke="#fbf8f3"
                      strokeWidth={1.2}
                    />
                  ) : null}
                  {showCode ? (
                    <text
                      x={lx}
                      y={ly + 3.5}
                      textAnchor="middle"
                      fontSize={isNarrow ? 9.5 : isSelected || isHovered ? 12 : 10.5}
                      fontWeight={isSelected || isHovered ? 700 : 600}
                      letterSpacing="0.04em"
                      paintOrder="stroke"
                      stroke={isSelected ? '#36070c' : isHovered ? '#e0a938' : 'none'}
                      strokeWidth={isSelected || isHovered ? 2.5 : 0}
                      strokeLinejoin="round"
                      fill={isSelected ? '#f0c259' : isHovered ? '#220307' : '#523c40'}
                    >
                      {state.code}
                    </text>
                  ) : null}
                </g>
              );
            })}
          </g>
        </svg>
      </div>

      {/* Anchored Bottom Readout Bar — zero overlap with southern states */}
      <div
        aria-live="polite"
        className="flex flex-col gap-3 border-t border-[var(--border-subtle)] bg-[#fbf8f3] px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between sm:px-5"
      >
        <div className="min-w-0">
          {displayShape ? (
            <>
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-serif text-lg font-semibold leading-tight text-[var(--brand-navy)]">
                  {displayShape.name}
                </span>
                <span className="rounded-full border border-[var(--border-subtle)] bg-white px-2.5 py-0.5 text-[11px] font-semibold text-[var(--brand-amber)]">
                  {displayShape.zone}
                </span>
              </div>
              <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
                {formatStateStats(displayCoverage)}
              </p>
            </>
          ) : (
            <>
              <p className="font-serif text-base font-semibold text-[var(--brand-navy)]">
                36 States &amp; FCT Abuja
              </p>
              <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
                {mode === 'teaser'
                  ? 'Select a state on the map or choose from the dropdown to jump straight to its chapters.'
                  : 'Click any state on the map to filter fellowships in that state.'}
              </p>
            </>
          )}
        </div>

        {/* Action controls in readout bar */}
        <div className="flex shrink-0 items-center gap-2">
          {selectedShape ? (
            <button
              type="button"
              onClick={() => onSelectState('')}
              className="inline-flex min-h-9 items-center gap-1.5 rounded-full border border-[var(--border-subtle)] bg-white px-3 py-1.5 text-xs font-semibold text-[var(--text-secondary)] transition-colors hover:border-[var(--brand-navy)]/30 hover:text-[var(--brand-navy)]"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Clear</span>
            </button>
          ) : null}

          {mode === 'teaser' && selectedShape ? (
            <Link
              href={buildFellowshipsHref(selectedShape.slug, searchQuery)}
              className="inline-flex min-h-9 items-center gap-1.5 rounded-full bg-[var(--brand-navy)] px-4 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-[var(--brand-navy-soft)]"
            >
              <span>View {selectedShape.name}</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          ) : null}
        </div>
      </div>
    </div>
  );
}
