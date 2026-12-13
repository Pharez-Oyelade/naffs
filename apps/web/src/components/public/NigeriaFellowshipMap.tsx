'use client';

import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  Building2,
  CalendarClock,
  CheckCircle2,
  ChevronRight,
  Compass,
  MapPin,
  MessageCircle,
  Phone,
  RotateCcw,
  X,
  ZoomOut,
} from 'lucide-react';
import Link from 'next/link';
import { useMemo, useRef, useState, type KeyboardEvent } from 'react';
import type {
  PublicFellowshipItem,
  PublicOrgsCoveragePayload,
  PublicStateCoverageItem,
} from '@/lib/publicApi';
import {
  NIGERIA_MAP_VIEWBOX,
  NIGERIA_STATE_SHAPES,
  type NigeriaStateShape,
} from './nigeriaMapPaths';

const MAP_ZONES = [
  'South West',
  'South East',
  'South South',
  'North Central',
  'North East',
  'North West',
] as const;

type MapZone = (typeof MAP_ZONES)[number];

export interface NigeriaFellowshipMapProps {
  coverage: PublicOrgsCoveragePayload;
  selectedStateSlug: string;
  onSelectState: (slug: string) => void;
  mode?: 'teaser' | 'directory';
  searchQuery?: string;
  /** Distinct state slugs matching the active institution/campus filter */
  matchedStateSlugs?: readonly string[];
  /** Human-readable label for an active institution filter (e.g. "UI — University of Ibadan") */
  focusedInstitutionLabel?: string | null;
  /** Live matching fellowships rendered in the in-map spotlight tray (directory mode) */
  fellowships?: readonly PublicFellowshipItem[];
  /** Optional total count of matching fellowships for "See all N below" cue */
  totalMatchingCount?: number;
  /** Smoothly scrolls to the full results grid below */
  onJumpToResults?: () => void;
  /** Optional direct href & label for teaser mode when a single institution fellowship is selected */
  directActionHref?: string | null;
  directActionLabel?: string | null;
  className?: string;
}

const MAP_WIDTH = 800;
const MAP_HEIGHT = 657;

function clamp(val: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, val));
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
  matchedStateSlugs = [],
  focusedInstitutionLabel = null,
  fellowships = [],
  totalMatchingCount,
  onJumpToResults,
  directActionHref = null,
  directActionLabel = null,
  className = '',
}: NigeriaFellowshipMapProps) {
  const [hoveredSlug, setHoveredSlug] = useState<string | null>(null);
  const [selectedZone, setSelectedZone] = useState<MapZone | ''>('');
  const [zoomDismissedKey, setZoomDismissedKey] = useState<string | null>(null);
  const [overlayDismissedKey, setOverlayDismissedKey] = useState<string | null>(null);
  const [inspectedChapterId, setInspectedChapterId] = useState<string | null>(null);
  const pathRefs = useRef<Record<string, SVGPathElement | null>>({});

  const hasInstitutionFilter = Boolean(searchQuery.trim());
  const matchedSet = useMemo(() => new Set(matchedStateSlugs), [matchedStateSlugs]);

  const coverageBySlug = useMemo(() => {
    const map = new Map<string, PublicStateCoverageItem>();
    for (const st of coverage.states) {
      map.set(st.slug, st);
    }
    return map;
  }, [coverage.states]);

  const zoneCounts = useMemo(() => {
    const counts = new Map<MapZone, number>();
    for (const z of MAP_ZONES) counts.set(z, 0);
    for (const st of coverage.states) {
      if (st.zone && counts.has(st.zone as MapZone)) {
        counts.set(st.zone as MapZone, (counts.get(st.zone as MapZone) ?? 0) + st.fellowshipCount);
      }
    }
    return counts;
  }, [coverage.states]);

  // Determine single auto-focused state (explicit state selection OR single state matching an institution filter)
  const autoFocusSlug = useMemo(() => {
    if (selectedStateSlug) return selectedStateSlug;
    if (hasInstitutionFilter && matchedStateSlugs.length === 1) return matchedStateSlugs[0] ?? '';
    return '';
  }, [selectedStateSlug, hasInstitutionFilter, matchedStateSlugs]);

  const zoomKey = `${autoFocusSlug}|${selectedZone}|${searchQuery.trim().toLowerCase()}`;
  const isZoomed = Boolean(autoFocusSlug || selectedZone) && zoomDismissedKey !== zoomKey;

  const autoFocusShape: NigeriaStateShape | null = useMemo(
    () => NIGERIA_STATE_SHAPES.find((s) => s.slug === autoFocusSlug) ?? null,
    [autoFocusSlug],
  );

  // Chapters belonging to the focused state (or all matching chapters when filtered by institution)
  const overlayChapters = useMemo(() => {
    if (!autoFocusSlug) return [];
    const inState = fellowships.filter((f) => f.stateId?.slug === autoFocusSlug);
    return inState.length > 0 ? inState : hasInstitutionFilter ? fellowships : [];
  }, [autoFocusSlug, fellowships, hasInstitutionFilter]);

  const showFloatingCard =
    mode === 'directory' &&
    Boolean(autoFocusShape) &&
    isZoomed &&
    overlayDismissedKey !== zoomKey;

  // Dock card on opposite side of the state's natural X position so it never covers the state
  const cardOnRight = (autoFocusShape?.labelX ?? 400) < 430;

  // Resolve currently inspected chapter inside the overlay card:
  // auto-open details when an institution filter yields 1 match or user clicked a chapter in the list
  const inspectedChapter = useMemo(() => {
    if (inspectedChapterId) {
      const found = overlayChapters.find((c) => c._id === inspectedChapterId);
      if (found) return found;
    }
    if (hasInstitutionFilter && overlayChapters.length === 1) {
      return overlayChapters[0] ?? null;
    }
    return null;
  }, [inspectedChapterId, overlayChapters, hasInstitutionFilter]);

  const zoneFocusCenter = useMemo(() => {
    if (!selectedZone) return null;
    const shapes = NIGERIA_STATE_SHAPES.filter((s) => s.zone === selectedZone);
    if (shapes.length === 0) return null;
    const sumX = shapes.reduce((acc, s) => acc + s.labelX, 0);
    const sumY = shapes.reduce((acc, s) => acc + s.labelY, 0);
    return { x: sumX / shapes.length, y: sumY / shapes.length };
  }, [selectedZone]);

  const cameraTransform = useMemo(() => {
    if (!isZoomed) {
      return 'translate(0px, 0px) scale(1)';
    }
    if (autoFocusShape) {
      const scale = autoFocusShape.area < 2400 ? 1.95 : 1.55;
      const offset = LABEL_OFFSETS[autoFocusShape.slug] ?? { dx: 0, dy: 0 };
      const cx = autoFocusShape.labelX + offset.dx;
      const cy = autoFocusShape.labelY + offset.dy;
      // Nudge focused state into the open half beside the floating overlay card
      const targetScreenX = showFloatingCard
        ? cardOnRight
          ? MAP_WIDTH * 0.3
          : MAP_WIDTH * 0.7
        : MAP_WIDTH / 2;
      const tx = clamp(targetScreenX - cx * scale, MAP_WIDTH - MAP_WIDTH * scale, 0);
      const ty = clamp(MAP_HEIGHT / 2 - cy * scale, MAP_HEIGHT - MAP_HEIGHT * scale, 0);
      return `translate(${tx.toFixed(1)}px, ${ty.toFixed(1)}px) scale(${scale})`;
    }
    if (zoneFocusCenter) {
      const scale = 1.45;
      const tx = clamp(MAP_WIDTH / 2 - zoneFocusCenter.x * scale, MAP_WIDTH - MAP_WIDTH * scale, 0);
      const ty = clamp(MAP_HEIGHT / 2 - zoneFocusCenter.y * scale, MAP_HEIGHT - MAP_HEIGHT * scale, 0);
      return `translate(${tx.toFixed(1)}px, ${ty.toFixed(1)}px) scale(${scale})`;
    }
    return 'translate(0px, 0px) scale(1)';
  }, [isZoomed, autoFocusShape, showFloatingCard, cardOnRight, zoneFocusCenter]);

  const activeSlug = hoveredSlug ?? (autoFocusSlug || null);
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
    setInspectedChapterId(null);
    setOverlayDismissedKey(null);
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
  const totalCount = totalMatchingCount ?? fellowships.length;

  return (
    <div
      className={`overflow-hidden rounded-2xl border border-[var(--border-subtle)] bg-white shadow-[0_12px_36px_-22px_rgba(54,7,12,0.22)] ${className}`}
    >
      {/* Interactive Geopolitical Zone Explorer Bar (Directory Mode) */}
      {mode === 'directory' ? (
        <div className="flex flex-wrap items-center gap-1.5 border-b border-[var(--border-subtle)] bg-[#fbf8f3] px-3.5 py-2.5 sm:px-4">
          <span className="mr-1 inline-flex items-center gap-1 text-[11px] font-bold uppercase tracking-wider text-[var(--brand-navy)]">
            <Compass className="h-3.5 w-3.5 text-[var(--brand-amber)]" aria-hidden="true" />
            <span>Zone:</span>
          </span>
          <button
            type="button"
            onClick={() => {
              setSelectedZone('');
              setZoomDismissedKey(null);
            }}
            className={`rounded-full px-2.5 py-1 text-[11px] font-semibold transition-colors ${
              selectedZone === ''
                ? 'bg-[var(--brand-navy)] text-white'
                : 'border border-[var(--border-subtle)] bg-white text-[var(--text-secondary)] hover:border-[var(--brand-navy)]/35 hover:text-[var(--brand-navy)]'
            }`}
          >
            All
          </button>
          {MAP_ZONES.map((zone) => {
            const active = selectedZone === zone;
            const zCount = zoneCounts.get(zone) ?? 0;
            return (
              <button
                key={zone}
                type="button"
                onClick={() => {
                  setSelectedZone(active ? '' : zone);
                  setZoomDismissedKey(null);
                  if (!active && selectedStateSlug) {
                    const st = NIGERIA_STATE_SHAPES.find((s) => s.slug === selectedStateSlug);
                    if (st && st.zone !== zone) onSelectState('');
                  }
                }}
                className={`rounded-full px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                  active
                    ? 'bg-[var(--brand-navy)] text-[var(--brand-amber-light)]'
                    : 'border border-[var(--border-subtle)] bg-white text-[var(--text-secondary)] hover:border-[var(--brand-navy)]/35 hover:text-[var(--brand-navy)]'
                }`}
              >
                {zone}
                {zCount > 0 ? <span className="ml-1 opacity-80">({zCount})</span> : null}
              </button>
            );
          })}
        </div>
      ) : null}

      {/* SVG Canvas */}
      <div className="relative overflow-hidden bg-[radial-gradient(circle_at_50%_45%,#ffffff_0%,#fbf8f3_70%,#f4ece3_100%)] px-3 py-4 sm:px-6 sm:py-5">
        {/* Live Dynamic Filter / Zoom HUD */}
        {hasInstitutionFilter || isZoomed ? (
          <div className="pointer-events-none absolute inset-x-3 top-3 z-10 flex flex-wrap items-center justify-between gap-2 sm:inset-x-4">
            {hasInstitutionFilter ? (
              <span className="pointer-events-auto inline-flex max-w-[78%] items-center gap-1.5 rounded-full border border-[var(--brand-amber)]/35 bg-white/95 px-3 py-1 text-[11px] font-semibold text-[var(--brand-navy)] shadow-xs backdrop-blur-sm">
                <MapPin className="h-3 w-3 shrink-0 text-[var(--brand-amber)]" aria-hidden="true" />
                <span className="truncate">
                  {focusedInstitutionLabel
                    ? focusedInstitutionLabel
                    : matchedStateSlugs.length > 0
                      ? `Matching "${searchQuery.trim()}" in ${matchedStateSlugs.length} ${matchedStateSlugs.length === 1 ? 'state' : 'states'}`
                      : `No state match yet for "${searchQuery.trim()}"`}
                </span>
              </span>
            ) : (
              <span />
            )}

            {isZoomed ? (
              <button
                type="button"
                onClick={() => setZoomDismissedKey(zoomKey)}
                className="pointer-events-auto inline-flex items-center gap-1 rounded-full border border-[var(--border-subtle)] bg-white/95 px-3 py-1 text-[11px] font-semibold text-[var(--brand-navy)] shadow-xs backdrop-blur-sm transition-colors hover:bg-[var(--surface-muted)]"
              >
                <ZoomOut className="h-3 w-3 text-[var(--brand-amber)]" aria-hidden="true" />
                <span>Full Map</span>
              </button>
            ) : null}
          </div>
        ) : null}

        <svg
          viewBox={NIGERIA_MAP_VIEWBOX}
          role="group"
          aria-label="Interactive map of Nigeria's 36 states and Federal Capital Territory. Select a state or use arrow keys to navigate."
          className="mx-auto block h-auto w-full max-w-[560px] select-none overflow-hidden"
          onMouseLeave={() => setHoveredSlug(null)}
        >
          <g className="naffs-map-viewport" style={{ transform: cameraTransform }}>
            {/* State Polygons */}
            <g>
              {NIGERIA_STATE_SHAPES.map((state, index) => {
                const info = coverageBySlug.get(state.slug);
                const count = info?.fellowshipCount ?? 0;
                const isSelected = selectedStateSlug === state.slug;
                const isAutoFocused = autoFocusSlug === state.slug;
                const isMatchedByQuery = hasInstitutionFilter && matchedSet.has(state.slug);
                const isInSelectedZone = Boolean(selectedZone) && state.zone === selectedZone;
                const isDimmedByZone = Boolean(selectedZone) && !isInSelectedZone && !isSelected;
                const isDimmedByQuery =
                  hasInstitutionFilter &&
                  matchedStateSlugs.length > 0 &&
                  !isMatchedByQuery &&
                  !isSelected;
                const isDimmed = isDimmedByQuery || isDimmedByZone;
                const isHovered = hoveredSlug === state.slug;
                const hasChapters = count > 0;

                let fill = '#f2e8dc';
                let stroke = '#d7c3ae';
                let strokeWidth = 1.1;

                if (hasChapters) {
                  fill = '#ecd6b0';
                  stroke = '#c79b56';
                }
                if (isInSelectedZone && !isSelected && !hasChapters) {
                  fill = '#f5e7d0';
                  stroke = '#c3923e';
                  strokeWidth = 1.3;
                }
                if (isMatchedByQuery && !isSelected) {
                  fill = '#e0a938';
                  stroke = '#36070c';
                  strokeWidth = 1.7;
                }
                if (isHovered && !isSelected) {
                  fill = '#e0a938';
                  stroke = '#561018';
                  strokeWidth = 1.6;
                }
                if (isSelected || (isAutoFocused && isMatchedByQuery)) {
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
                    fillOpacity={isDimmed ? 0.34 : 1}
                    stroke={stroke}
                    strokeOpacity={isDimmed ? 0.42 : 1}
                    strokeWidth={strokeWidth}
                    strokeLinejoin="round"
                    role="button"
                    tabIndex={state.slug === focusTargetSlug ? 0 : -1}
                    aria-pressed={isSelected}
                    aria-label={`${state.name} (${state.zone}): ${formatStateStats(info)}`}
                    onMouseEnter={() => setHoveredSlug(state.slug)}
                    onFocus={() => setHoveredSlug(state.slug)}
                    onBlur={() => setHoveredSlug((prev) => (prev === state.slug ? null : prev))}
                    onClick={() => {
                      setZoomDismissedKey(null);
                      handleStateClick(state.slug);
                    }}
                    onKeyDown={(e) => handleStateKeyDown(e, index, state.slug)}
                    className="cursor-pointer outline-none transition-[fill,fill-opacity,stroke] duration-250 ease-out focus-visible:stroke-[#94600c] focus-visible:stroke-[3px]"
                  >
                    <title>{`${state.name} · ${state.zone}`}</title>
                  </path>
                );
              })}
            </g>

            {/* Subtle State Code Labels, Active Chapter Dots & Dynamic Match Beacons */}
            <g pointerEvents="none" aria-hidden="true">
              {NIGERIA_STATE_SHAPES.map((state) => {
                const info = coverageBySlug.get(state.slug);
                const count = info?.fellowshipCount ?? 0;
                const isSelected = selectedStateSlug === state.slug;
                const isAutoFocused = autoFocusSlug === state.slug;
                const isMatchedByQuery = hasInstitutionFilter && matchedSet.has(state.slug);
                const isInSelectedZone = Boolean(selectedZone) && state.zone === selectedZone;
                const isDimmedByZone = Boolean(selectedZone) && !isInSelectedZone && !isSelected;
                const isDimmedByQuery =
                  hasInstitutionFilter &&
                  matchedStateSlugs.length > 0 &&
                  !isMatchedByQuery &&
                  !isSelected;
                const isDimmed = isDimmedByQuery || isDimmedByZone;
                const isHovered = hoveredSlug === state.slug;
                const isTinyStrip = state.area < 1000;
                const isNarrow = state.area < 1600;
                const showCode =
                  !isTinyStrip &&
                  (state.area >= LABEL_AREA_THRESHOLD ||
                    isSelected ||
                    isAutoFocused ||
                    isMatchedByQuery ||
                    isInSelectedZone ||
                    isHovered);
                const offset = LABEL_OFFSETS[state.slug] ?? { dx: 0, dy: 0 };
                const lx = state.labelX + offset.dx;
                const ly = state.labelY + offset.dy;
                const isDarkFill = isSelected || (isAutoFocused && isMatchedByQuery);

                return (
                  <g key={`lbl-${state.slug}`} opacity={isDimmed ? 0.32 : 1}>
                    {isMatchedByQuery ? (
                      <g>
                        <circle
                          cx={lx}
                          cy={showCode ? ly - 12 : ly}
                          r={7}
                          fill="none"
                          stroke={isDarkFill ? '#f0c259' : '#36070c'}
                          strokeWidth={2}
                          className="naffs-map-beacon-ring"
                        />
                        <circle
                          cx={lx}
                          cy={showCode ? ly - 12 : ly}
                          r={4.2}
                          fill={isDarkFill ? '#f0c259' : '#36070c'}
                          stroke="#fbf8f3"
                          strokeWidth={1.5}
                        />
                      </g>
                    ) : null}

                    {isTinyStrip && (isSelected || isHovered) && !isMatchedByQuery ? (
                      <circle
                        cx={lx}
                        cy={ly}
                        r={3.5}
                        fill={isSelected ? '#f0c259' : '#36070c'}
                        stroke={isSelected ? '#36070c' : '#fbf8f3'}
                        strokeWidth={1.2}
                      />
                    ) : null}

                    {/* Readable Chapter Count Pill on Active States */}
                    {count > 0 && !isMatchedByQuery ? (
                      <g>
                        <circle
                          cx={lx}
                          cy={showCode ? ly - 12 : ly}
                          r={isSelected ? 7.5 : 6.8}
                          fill={isSelected ? '#f0c259' : '#36070c'}
                          stroke="#fbf8f3"
                          strokeWidth={1.3}
                        />
                        <text
                          x={lx}
                          y={(showCode ? ly - 12 : ly) + 2.8}
                          textAnchor="middle"
                          fontSize={8}
                          fontWeight={800}
                          fill={isSelected ? '#36070c' : '#f0c259'}
                        >
                          {count > 9 ? '9+' : count}
                        </text>
                      </g>
                    ) : null}

                    {showCode ? (
                      <text
                        x={lx}
                        y={ly + 3.5}
                        textAnchor="middle"
                        fontSize={
                          isNarrow ? 9.5 : isDarkFill || isMatchedByQuery || isHovered ? 12 : 10.5
                        }
                        fontWeight={isDarkFill || isMatchedByQuery || isHovered ? 700 : 600}
                        letterSpacing="0.04em"
                        paintOrder="stroke"
                        stroke={
                          isDarkFill ? '#36070c' : isHovered || isMatchedByQuery ? '#e0a938' : 'none'
                        }
                        strokeWidth={isDarkFill || isHovered || isMatchedByQuery ? 2.5 : 0}
                        strokeLinejoin="round"
                        fill={
                          isDarkFill ? '#f0c259' : isHovered || isMatchedByQuery ? '#220307' : '#523c40'
                        }
                      >
                        {state.code}
                      </text>
                    ) : null}
                  </g>
                );
              })}
            </g>
          </g>
        </svg>

        {/* Spatial Floating Overlay Card beside the zoomed state (Directory Mode) */}
        {showFloatingCard && autoFocusShape ? (
          <aside
            aria-label={`${autoFocusShape.name} fellowship details`}
            className={`z-20 mt-3 w-full overflow-hidden rounded-2xl border border-[var(--brand-navy)]/15 bg-white/95 shadow-[0_20px_48px_-16px_rgba(34,3,7,0.36)] backdrop-blur-md sm:absolute sm:top-13 sm:mt-0 sm:w-[276px] md:w-[300px] ${
              cardOnRight ? 'sm:right-3.5' : 'sm:left-3.5'
            }`}
          >
            {/* Card Header */}
            <div className="flex items-start justify-between gap-2 border-b border-[var(--border-subtle)] bg-[#fbf8f3]/95 px-3.5 py-2.5">
              <div className="min-w-0">
                {inspectedChapter && overlayChapters.length > 1 ? (
                  <button
                    type="button"
                    onClick={() => setInspectedChapterId(null)}
                    className="mb-1 inline-flex items-center gap-1 text-[11px] font-semibold text-[var(--brand-amber)] hover:text-[var(--brand-navy)]"
                  >
                    <ArrowLeft className="h-3 w-3" aria-hidden="true" />
                    <span>All in {autoFocusShape.name} ({overlayChapters.length})</span>
                  </button>
                ) : null}
                <p className="truncate font-serif text-base font-semibold leading-tight text-[var(--brand-navy)]">
                  {inspectedChapter
                    ? inspectedChapter.institutionId?.name ?? 'Campus Fellowship'
                    : `${autoFocusShape.name} Chapters`}
                </p>
                <p className="mt-0.5 text-[11px] text-[var(--text-secondary)]">
                  {inspectedChapter
                    ? [inspectedChapter.campusName, autoFocusShape.name].filter(Boolean).join(' · ')
                    : `${overlayChapters.length} ${overlayChapters.length === 1 ? 'institution' : 'institutions'} in ${autoFocusShape.zone}`}
                </p>
              </div>

              <button
                type="button"
                onClick={() => setOverlayDismissedKey(zoomKey)}
                aria-label="Hide map overlay card"
                className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-[var(--text-secondary)] transition-colors hover:bg-[var(--surface-muted)] hover:text-[var(--brand-navy)]"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>

            {/* Card Body: Single Institution Details OR Selectable Institutions List */}
            {inspectedChapter ? (
              <div className="space-y-3 p-3.5 text-xs">
                <div className="flex flex-wrap items-center gap-1.5">
                  {inspectedChapter.institutionId?.abbreviation ? (
                    <span className="rounded bg-[#f4ece3] px-1.5 py-0.5 font-mono text-[10px] font-bold uppercase text-[var(--brand-navy)]">
                      {inspectedChapter.institutionId.abbreviation}
                    </span>
                  ) : null}
                  {inspectedChapter.verified ? (
                    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-800">
                      <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                      Verified
                    </span>
                  ) : null}
                </div>

                {inspectedChapter.meetingInfo?.venue ? (
                  <div className="flex items-start gap-2 rounded-xl bg-[#fbf8f3] p-2.5">
                    <MapPin
                      className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--brand-amber)]"
                      aria-hidden="true"
                    />
                    <div className="min-w-0">
                      <p className="text-[10px] font-bold uppercase tracking-wider text-[var(--brand-amber)]">
                        Location
                      </p>
                      <p className="font-medium leading-snug text-[var(--brand-navy)]">
                        {inspectedChapter.meetingInfo.venue}
                      </p>
                    </div>
                  </div>
                ) : null}

                {inspectedChapter.meetingInfo?.schedules &&
                inspectedChapter.meetingInfo.schedules.length > 0 ? (
                  <ul className="space-y-1.5">
                    {inspectedChapter.meetingInfo.schedules.slice(0, 3).map((sc, sIdx) => (
                      <li
                        key={`${sc.day}-${sc.time}-${sIdx}`}
                        className="flex items-center justify-between gap-2 rounded-lg border border-[var(--border-subtle)] bg-white px-2.5 py-1.5"
                      >
                        <span className="flex items-center gap-1.5 truncate font-semibold text-[var(--brand-navy)]">
                          <CalendarClock
                            className="h-3 w-3 shrink-0 text-[var(--brand-amber)]"
                            aria-hidden="true"
                          />
                          <span className="truncate">
                            {sc.label ? `${sc.label}: ` : ''}
                            {sc.day}
                          </span>
                        </span>
                        <span className="shrink-0 font-bold text-[var(--brand-amber)]">
                          {sc.time}
                        </span>
                      </li>
                    ))}
                  </ul>
                ) : inspectedChapter.meetingInfo?.days || inspectedChapter.meetingInfo?.time ? (
                  <p className="flex items-center gap-1.5 font-semibold text-[var(--brand-navy)]">
                    <CalendarClock className="h-3.5 w-3.5 text-[var(--brand-amber)]" aria-hidden="true" />
                    <span>
                      {[inspectedChapter.meetingInfo.days, inspectedChapter.meetingInfo.time]
                        .filter(Boolean)
                        .join(' · ')}
                    </span>
                  </p>
                ) : null}

                <div className="flex flex-wrap items-center gap-1.5 pt-1">
                  <Link
                    href={`/fellowships/${inspectedChapter._id}`}
                    className="inline-flex min-h-9 flex-1 items-center justify-center gap-1.5 rounded-xl bg-[var(--brand-navy)] px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-[var(--brand-navy-soft)]"
                  >
                    <span>Open Chapter</span>
                    <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </Link>

                  {inspectedChapter.publicChannels?.whatsappUrl ? (
                    <a
                      href={inspectedChapter.publicChannels.whatsappUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label="Chat on WhatsApp"
                      className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-emerald-300 bg-emerald-50 text-emerald-900 hover:bg-emerald-100"
                    >
                      <MessageCircle className="h-4 w-4" aria-hidden="true" />
                    </a>
                  ) : null}

                  {inspectedChapter.publicChannels?.phone ? (
                    <a
                      href={`tel:${inspectedChapter.publicChannels.phone}`}
                      aria-label="Call fellowship"
                      className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-[#fbf8f3] text-[var(--brand-navy)] hover:bg-[var(--surface-muted)]"
                    >
                      <Phone className="h-4 w-4" aria-hidden="true" />
                    </a>
                  ) : null}
                </div>
              </div>
            ) : overlayChapters.length > 0 ? (
              <ul className="max-h-[225px] divide-y divide-[var(--border-subtle)] overflow-y-auto overscroll-contain">
                {overlayChapters.map((ch) => {
                  const instName = ch.institutionId?.name ?? 'Campus Fellowship';
                  const abbr = ch.institutionId?.abbreviation;
                  return (
                    <li key={ch._id}>
                      <button
                        type="button"
                        onClick={() => setInspectedChapterId(ch._id)}
                        className="flex w-full items-center justify-between gap-2 px-3.5 py-2.5 text-left transition-colors hover:bg-[#fbf8f3]"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5">
                            <Building2
                              className="h-3.5 w-3.5 shrink-0 text-[var(--brand-amber)]"
                              aria-hidden="true"
                            />
                            <span className="truncate text-xs font-bold text-[var(--brand-navy)]">
                              {instName}
                            </span>
                            {abbr ? (
                              <span className="shrink-0 rounded bg-[#f4ece3] px-1 py-0.5 font-mono text-[9px] font-bold text-[var(--brand-navy)]">
                                {abbr}
                              </span>
                            ) : null}
                          </div>
                          {ch.campusName || ch.meetingInfo?.venue ? (
                            <p className="mt-0.5 truncate pl-5 text-[11px] text-[var(--text-secondary)]">
                              {ch.campusName || ch.meetingInfo?.venue}
                            </p>
                          ) : null}
                        </div>
                        <ChevronRight
                          className="h-4 w-4 shrink-0 text-[var(--text-secondary)]"
                          aria-hidden="true"
                        />
                      </button>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <div className="p-3.5 text-xs text-[var(--text-secondary)]">
                No active chapters listed in {autoFocusShape.name} yet. Use &ldquo;Submit Your
                Campus&rdquo; below to add one.
              </div>
            )}

            {/* Compact Jump-to-Full-List Footer */}
            {overlayChapters.length > 0 && onJumpToResults ? (
              <div className="border-t border-[var(--border-subtle)] bg-[#fbf8f3]/90 px-3.5 py-2">
                <button
                  type="button"
                  onClick={onJumpToResults}
                  className="inline-flex w-full items-center justify-center gap-1.5 text-[11px] font-semibold text-[var(--brand-navy)] hover:text-[var(--brand-amber)]"
                >
                  <span>
                    Jump to full {totalCount === 1 ? 'card' : `list (${totalCount})`} below
                  </span>
                  <ArrowDown className="h-3 w-3" aria-hidden="true" />
                </button>
              </div>
            ) : null}
          </aside>
        ) : null}
      </div>

      {/* Sleek Bottom Readout Bar (redundant chapter list removed — handled by spatial overlay card) */}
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
          ) : selectedZone ? (
            <>
              <p className="font-serif text-base font-semibold text-[var(--brand-navy)]">
                {selectedZone} Geopolitical Zone
              </p>
              <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
                {(zoneCounts.get(selectedZone) ?? 0) > 0
                  ? `${zoneCounts.get(selectedZone)} active campus chapters · click any highlighted state to inspect`
                  : 'Click any highlighted state in this zone to explore chapters.'}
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
                  : 'Filter by geopolitical zone above or click any state to zoom in and view its institutions.'}
              </p>
            </>
          )}
        </div>

        {/* Action controls in readout bar */}
        <div className="flex shrink-0 flex-wrap items-center gap-2">
          {selectedShape ? (
            <button
              type="button"
              onClick={() => {
                setInspectedChapterId(null);
                onSelectState('');
              }}
              className="inline-flex min-h-9 items-center gap-1.5 rounded-full border border-[var(--border-subtle)] bg-white px-3 py-1.5 text-xs font-semibold text-[var(--text-secondary)] transition-colors hover:border-[var(--brand-navy)]/30 hover:text-[var(--brand-navy)]"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Clear</span>
            </button>
          ) : null}

          {mode === 'directory' &&
          Boolean(selectedStateSlug || hasInstitutionFilter) &&
          totalCount > 0 &&
          onJumpToResults ? (
            <button
              type="button"
              onClick={onJumpToResults}
              className="inline-flex min-h-9 items-center gap-1.5 rounded-full bg-[var(--brand-navy)] px-3.5 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-[var(--brand-navy-soft)]"
            >
              <span>{totalCount === 1 ? 'Jump to card' : `Jump to ${totalCount} results`}</span>
              <ArrowDown className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          ) : null}

          {mode === 'teaser' && selectedShape ? (
            <Link
              href={directActionHref || buildFellowshipsHref(selectedShape.slug, searchQuery)}
              className="inline-flex min-h-9 items-center gap-1.5 rounded-full bg-[var(--brand-navy)] px-4 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-[var(--brand-navy-soft)]"
            >
              <span>{directActionLabel || `View ${selectedShape.name}`}</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          ) : null}
        </div>
      </div>
    </div>
  );
}
