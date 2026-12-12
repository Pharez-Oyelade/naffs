'use client';

import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useMemo, useState } from 'react';
import { cn } from '@/lib/utils';

export interface IsoDateRange {
  from?: string;
  to?: string;
}

export interface PlainCalendarDate {
  year: number;
  month: number; // 1-12
  day: number; // 1-31
}

interface NativeTemporalPlainDate {
  year: number;
  month: number;
  day: number;
  daysInMonth: number;
  dayOfWeek: number; // 1 = Mon .. 7 = Sun
  add(duration: { days?: number; months?: number }): NativeTemporalPlainDate;
  toPlainDateTime(time: { hour: number; minute?: number }): {
    toZonedDateTime(timeZone: string): {
      toInstant(): { epochMilliseconds: number };
    };
  };
  toString(): string;
  toLocaleString(locale?: string, options?: Intl.DateTimeFormatOptions): string;
}

interface NativeTemporalNamespace {
  PlainDate: {
    from(value: string | PlainCalendarDate): NativeTemporalPlainDate;
    compare(a: NativeTemporalPlainDate, b: NativeTemporalPlainDate): number;
  };
  Now: {
    plainDateISO(): NativeTemporalPlainDate;
  };
}

function getNativeTemporal(): NativeTemporalNamespace | null {
  const t = (globalThis as { Temporal?: NativeTemporalNamespace }).Temporal;
  return t && typeof t.PlainDate?.from === 'function' ? t : null;
}

const ISO_DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

export function parsePlainDate(value: string | undefined): PlainCalendarDate | null {
  if (!value) return null;
  const match = ISO_DATE_RE.exec(value.trim());
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  const maxDay = getDaysInMonth(year, month);
  if (day > maxDay) return null;
  return { year, month, day };
}

export function formatPlainDateIso(d: PlainCalendarDate): string {
  return `${String(d.year).padStart(4, '0')}-${String(d.month).padStart(2, '0')}-${String(d.day).padStart(2, '0')}`;
}

export function getTodayPlainDateIso(): string {
  const temporal = getNativeTemporal();
  if (temporal) {
    return temporal.Now.plainDateISO().toString();
  }
  const now = new Date();
  return formatPlainDateIso({
    year: now.getFullYear(),
    month: now.getMonth() + 1,
    day: now.getDate(),
  });
}

export function addDaysToIso(iso: string, days: number): string {
  const temporal = getNativeTemporal();
  if (temporal) {
    return temporal.PlainDate.from(iso).add({ days }).toString();
  }
  const parsed = parsePlainDate(iso);
  if (!parsed) return iso;
  const utc = new Date(Date.UTC(parsed.year, parsed.month - 1, parsed.day + days));
  return formatPlainDateIso({
    year: utc.getUTCFullYear(),
    month: utc.getUTCMonth() + 1,
    day: utc.getUTCDate(),
  });
}

export function compareIsoDates(a: string, b: string): number {
  const temporal = getNativeTemporal();
  if (temporal) {
    return temporal.PlainDate.compare(
      temporal.PlainDate.from(a),
      temporal.PlainDate.from(b),
    );
  }
  return a < b ? -1 : a > b ? 1 : 0;
}

export function plainDateToUtcIso(iso: string, utcHour = 8): string {
  const temporal = getNativeTemporal();
  if (temporal) {
    const instant = temporal.PlainDate.from(iso)
      .toPlainDateTime({ hour: utcHour, minute: 0 })
      .toZonedDateTime('UTC')
      .toInstant();
    return new Date(instant.epochMilliseconds).toISOString();
  }
  const parsed = parsePlainDate(iso);
  if (!parsed) return new Date().toISOString();
  return new Date(Date.UTC(parsed.year, parsed.month - 1, parsed.day, utcHour, 0, 0)).toISOString();
}

export function formatPlainDateDisplay(iso: string | undefined): string {
  if (!iso) return '';
  const temporal = getNativeTemporal();
  if (temporal) {
    return temporal.PlainDate.from(iso).toLocaleString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    });
  }
  const parsed = parsePlainDate(iso);
  if (!parsed) return iso;
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(Date.UTC(parsed.year, parsed.month - 1, parsed.day)));
}

export function applyRangeSelection(
  current: IsoDateRange | undefined,
  clickedIso: string,
): IsoDateRange {
  // If no start date yet, or a full range is already selected, begin a new range
  if (!current?.from || (current.from && current.to)) {
    return { from: clickedIso, to: undefined };
  }

  // Second click completes the range (swapping if clicked earlier than start)
  if (compareIsoDates(clickedIso, current.from) < 0) {
    return { from: clickedIso, to: current.from };
  }
  return { from: current.from, to: clickedIso };
}

function getDaysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

function getFirstWeekdayOfMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month - 1, 1)).getUTCDay();
}

function addMonths(year: number, month: number, delta: number): { year: number; month: number } {
  const total = year * 12 + (month - 1) + delta;
  return {
    year: Math.floor(total / 12),
    month: (total % 12) + 1,
  };
}

function formatMonthHeading(year: number, month: number): string {
  return new Intl.DateTimeFormat('en-US', {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(Date.UTC(year, month - 1, 1)));
}

const WEEKDAYS = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'] as const;

export interface CalendarRangeProps {
  selected?: IsoDateRange;
  onSelect: (range: IsoDateRange) => void;
  numberOfMonths?: 1 | 2;
  className?: string;
}

export function CalendarRange({
  selected,
  onSelect,
  numberOfMonths = 2,
  className,
}: CalendarRangeProps) {
  const todayIso = useMemo(() => getTodayPlainDateIso(), []);
  const initialAnchor = useMemo(() => {
    const parsed = parsePlainDate(selected?.from) ?? parsePlainDate(todayIso)!;
    return { year: parsed.year, month: parsed.month };
  }, [selected?.from, todayIso]);

  const [viewMonth, setViewMonth] = useState<{ year: number; month: number }>(initialAnchor);
  const [hoveredIso, setHoveredIso] = useState<string | null>(null);

  const months = useMemo(() => {
    const list = [viewMonth];
    if (numberOfMonths === 2) {
      list.push(addMonths(viewMonth.year, viewMonth.month, 1));
    }
    return list;
  }, [viewMonth, numberOfMonths]);

  // Preview end date when user has picked a start date and is hovering another day
  const previewFrom = selected?.from;
  const previewTo =
    selected?.to ??
    (previewFrom && hoveredIso
      ? compareIsoDates(hoveredIso, previewFrom) >= 0
        ? hoveredIso
        : previewFrom
      : undefined);

  const effectiveRangeStart =
    previewFrom && hoveredIso && !selected?.to && compareIsoDates(hoveredIso, previewFrom) < 0
      ? hoveredIso
      : previewFrom;
  const effectiveRangeEnd = previewTo;

  function handleDayClick(iso: string) {
    onSelect(applyRangeSelection(selected, iso));
  }

  return (
    <div className={cn('select-none p-3', className)}>
      <div className="mb-3 flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => setViewMonth((m) => addMonths(m.year, m.month, -1))}
          aria-label="Previous month"
          className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-[var(--border-subtle)] bg-white text-[var(--brand-navy)] transition-colors hover:bg-[var(--surface-muted)]"
        >
          <ChevronLeft className="h-4 w-4" aria-hidden="true" />
        </button>

        <div className="flex flex-1 items-center justify-around gap-4 text-sm font-semibold text-[var(--brand-navy)]">
          {months.map((m) => (
            <span key={`${m.year}-${m.month}`}>{formatMonthHeading(m.year, m.month)}</span>
          ))}
        </div>

        <button
          type="button"
          onClick={() => setViewMonth((m) => addMonths(m.year, m.month, 1))}
          aria-label="Next month"
          className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-[var(--border-subtle)] bg-white text-[var(--brand-navy)] transition-colors hover:bg-[var(--surface-muted)]"
        >
          <ChevronRight className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>

      <div
        className={cn(
          'grid gap-6',
          numberOfMonths === 2 ? 'grid-cols-1 sm:grid-cols-2' : 'grid-cols-1',
        )}
      >
        {months.map((m) => {
          const daysCount = getDaysInMonth(m.year, m.month);
          const leadingBlanks = getFirstWeekdayOfMonth(m.year, m.month);
          const cells: Array<string | null> = [
            ...Array.from({ length: leadingBlanks }, () => null),
            ...Array.from({ length: daysCount }, (_, i) =>
              formatPlainDateIso({ year: m.year, month: m.month, day: i + 1 }),
            ),
          ];

          return (
            <div key={`${m.year}-${m.month}`} role="grid" aria-label={formatMonthHeading(m.year, m.month)}>
              <div role="row" className="mb-1 grid grid-cols-7 text-center">
                {WEEKDAYS.map((dayName) => (
                  <div
                    key={dayName}
                    role="columnheader"
                    className="py-1 text-[11px] font-semibold text-[var(--text-secondary)]"
                  >
                    {dayName}
                  </div>
                ))}
              </div>

              <div className="grid grid-cols-7 gap-y-1">
                {cells.map((iso, idx) => {
                  if (!iso) {
                    return <div key={`blank-${m.year}-${m.month}-${idx}`} className="h-9 w-9" />;
                  }

                  const dayNum = Number(iso.slice(8, 10));
                  const isToday = iso === todayIso;
                  const isStart = effectiveRangeStart === iso;
                  const isEnd = effectiveRangeEnd === iso;
                  const isSelectedEdge = isStart || isEnd;
                  const isInRange =
                    Boolean(effectiveRangeStart && effectiveRangeEnd) &&
                    compareIsoDates(iso, effectiveRangeStart!) > 0 &&
                    compareIsoDates(iso, effectiveRangeEnd!) < 0;

                  return (
                    <button
                      key={iso}
                      type="button"
                      onClick={() => handleDayClick(iso)}
                      onMouseEnter={() => setHoveredIso(iso)}
                      onMouseLeave={() => setHoveredIso(null)}
                      aria-label={formatPlainDateDisplay(iso)}
                      aria-pressed={isSelectedEdge || isInRange}
                      className={cn(
                        'relative flex h-9 w-9 items-center justify-center text-xs font-medium transition-colors',
                        isSelectedEdge
                          ? 'z-10 rounded-md bg-[var(--brand-navy)] font-bold text-white hover:bg-[var(--brand-navy-soft)]'
                          : isInRange
                            ? 'rounded-none bg-[var(--brand-navy)]/12 font-semibold text-[var(--brand-navy)] hover:bg-[var(--brand-navy)]/20'
                            : 'rounded-md text-[var(--text-primary)] hover:bg-[var(--surface-muted)]',
                        isToday && !isSelectedEdge
                          ? 'ring-1 ring-[var(--brand-amber)] ring-inset font-bold'
                          : '',
                      )}
                    >
                      {dayNum}
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
