'use client';

import { CalendarDays, X } from 'lucide-react';
import { useEffect, useId, useRef, useState } from 'react';
import {
  CalendarRange,
  compareIsoDates,
  formatPlainDateDisplay,
  type IsoDateRange,
} from '@/components/ui/calendar';
import { cn } from '@/lib/utils';

interface DateRangePickerProps {
  id?: string;
  startDate: string;
  endDate: string;
  onChange: (range: { startDate: string; endDate: string }) => void;
  placeholder?: string;
  className?: string;
}

export function DateRangePicker({
  id,
  startDate,
  endDate,
  onChange,
  placeholder = 'Pick event date range',
  className,
}: DateRangePickerProps) {
  const popoverId = useId();
  const popoverRef = useRef<HTMLDivElement>(null);
  const [fallbackOpen, setFallbackOpen] = useState(false);

  // Track in-progress selection when user clicks the first date of a new range
  const [draftRange, setDraftRange] = useState<IsoDateRange>({
    from: startDate || undefined,
    to: endDate || undefined,
  });

  // Keep draftRange synced when parent values change externally (e.g. switching edited event)
  useEffect(() => {
    setDraftRange({
      from: startDate || undefined,
      to: endDate || undefined,
    });
  }, [startDate, endDate]);

  // Fallback Escape handler when Popover API is unsupported
  useEffect(() => {
    if (!fallbackOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setFallbackOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [fallbackOpen]);

  function supportsNativePopover(): boolean {
    return (
      typeof HTMLElement !== 'undefined' && Object.hasOwn(HTMLElement.prototype, 'popover')
    );
  }

  function closePopover() {
    if (supportsNativePopover()) {
      try {
        popoverRef.current?.hidePopover();
      } catch {
        // Ignore if already hidden
      }
    } else {
      setFallbackOpen(false);
    }
  }

  function handleTriggerClick() {
    if (!supportsNativePopover()) {
      setFallbackOpen((prev) => !prev);
    }
  }

  function handleCalendarSelect(next: IsoDateRange) {
    setDraftRange(next);

    if (next.from && next.to) {
      onChange({ startDate: next.from, endDate: next.to });
      closePopover();
    } else if (next.from && !next.to) {
      // Allow single-day event selection immediately while waiting for optional end date click
      onChange({ startDate: next.from, endDate: next.from });
    }
  }

  const hasRange = Boolean(startDate);
  const displayLabel = !startDate
    ? placeholder
    : endDate && compareIsoDates(endDate, startDate) > 0
      ? `${formatPlainDateDisplay(startDate)} – ${formatPlainDateDisplay(endDate)}`
      : formatPlainDateDisplay(startDate);

  const selectionHint =
    draftRange.from && !draftRange.to
      ? 'Select an end date (or click Done for a 1-day event)'
      : startDate && endDate && compareIsoDates(endDate, startDate) > 0
        ? `${formatPlainDateDisplay(startDate)} – ${formatPlainDateDisplay(endDate)}`
        : startDate
          ? `Single-day event: ${formatPlainDateDisplay(startDate)}`
          : 'Click a start date, then click an end date';

  return (
    <div className={cn('relative', className)}>
      <button
        id={id}
        type="button"
        popoverTarget={popoverId}
        onClick={handleTriggerClick}
        className={cn(
          'flex min-h-12 w-full items-center justify-between gap-2 rounded-lg border border-slate-500 bg-white px-3.5 py-2 text-left text-sm transition-colors hover:bg-[var(--surface-ivory)]',
          hasRange ? 'font-medium text-[var(--text-primary)]' : 'text-[var(--text-secondary)]',
        )}
      >
        <span className="flex items-center gap-2.5 truncate">
          <CalendarDays
            className="h-4 w-4 shrink-0 text-[var(--brand-amber)]"
            aria-hidden="true"
          />
          <span className="truncate">{displayLabel}</span>
        </span>
        <span className="shrink-0 text-[11px] font-semibold text-[var(--brand-navy)]">
          Change
        </span>
      </button>

      <div
        ref={popoverRef}
        id={popoverId}
        popover="auto"
        className={cn(
          'naffs-date-popover rounded-2xl border border-[var(--border-subtle)] bg-white p-1 text-[var(--text-primary)] shadow-2xl',
          fallbackOpen ? ':popover-open' : '',
        )}
      >
        <CalendarRange
          selected={draftRange}
          onSelect={handleCalendarSelect}
          numberOfMonths={2}
        />

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border-subtle)] bg-[var(--surface-ivory)] px-3.5 py-2.5 text-xs">
          <span className="font-medium text-[var(--text-secondary)]">{selectionHint}</span>

          <div className="flex items-center gap-2">
            {startDate ? (
              <button
                type="button"
                onClick={() => {
                  setDraftRange({});
                  onChange({ startDate: '', endDate: '' });
                }}
                className="inline-flex items-center gap-1 rounded-md border border-[var(--border-subtle)] bg-white px-2.5 py-1 font-semibold text-[var(--text-secondary)] hover:bg-[var(--surface-muted)]"
              >
                <X className="h-3 w-3" aria-hidden="true" />
                Clear
              </button>
            ) : null}

            <button
              type="button"
              onClick={closePopover}
              className="rounded-md bg-[var(--brand-navy)] px-3 py-1 font-semibold text-white hover:bg-[var(--brand-navy-soft)]"
            >
              Done
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
