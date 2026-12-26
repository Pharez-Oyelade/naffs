'use client';

import type { ReactNode } from 'react';

interface ControlTooltipProps {
  label: string;
  align?: 'center' | 'left' | 'right';
  children: ReactNode;
}

/**
 * Lightweight, zero-dependency tooltip for audio transport and utility controls.
 * Appears smoothly on pointer hover and keyboard focus-within without blocking clicks.
 */
export function ControlTooltip({ label, align = 'center', children }: ControlTooltipProps) {
  const alignClasses =
    align === 'left'
      ? 'left-0'
      : align === 'right'
        ? 'right-0'
        : 'left-1/2 -translate-x-1/2';

  return (
    <span className="group/tip relative inline-flex">
      {children}
      <span
        role="tooltip"
        aria-hidden="true"
        className={`pointer-events-none absolute bottom-full z-50 mb-2 whitespace-nowrap rounded-lg border border-[var(--brand-amber-bright)]/35 bg-[#190205] px-2.5 py-1 text-[11px] font-semibold tracking-wide text-[var(--surface-ivory)] opacity-0 shadow-lg transition-all duration-150 translate-y-1 group-hover/tip:translate-y-0 group-hover/tip:opacity-100 group-focus-within/tip:translate-y-0 group-focus-within/tip:opacity-100 ${alignClasses}`}
      >
        {label}
      </span>
    </span>
  );
}
