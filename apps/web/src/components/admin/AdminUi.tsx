'use client';

import type { LucideIcon } from 'lucide-react';
import { AlertCircle, CheckCircle2, X } from 'lucide-react';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

export function AdminPageHeader({
  eyebrow,
  title,
  description,
  actions,
}: {
  eyebrow?: string;
  title: string;
  description?: string;
  actions?: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-4 border-b border-[var(--border-subtle)] pb-5 sm:flex-row sm:items-end sm:justify-between">
      <div className="min-w-0">
        {eyebrow ? (
          <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-[var(--brand-amber)]">
            {eyebrow}
          </p>
        ) : null}
        <h1
          tabIndex={-1}
          className="mt-1 font-serif text-2xl font-bold tracking-tight text-[var(--brand-navy)] sm:text-[1.85rem] sm:leading-tight"
        >
          {title}
        </h1>
        {description ? (
          <p className="mt-1.5 max-w-2xl text-sm leading-relaxed text-[var(--text-secondary)]">
            {description}
          </p>
        ) : null}
      </div>
      {actions ? <div className="flex shrink-0 flex-wrap items-center gap-2.5">{actions}</div> : null}
    </div>
  );
}

export function AdminStatCard({
  label,
  value,
  sublabel,
  icon: Icon,
  tone = 'default',
  href,
}: {
  label: string;
  value: string | number;
  sublabel?: string;
  icon: LucideIcon;
  tone?: 'default' | 'warning' | 'success';
  href?: string;
}) {
  const iconWrapClass =
    tone === 'warning'
      ? 'bg-amber-100/80 text-amber-900'
      : tone === 'success'
        ? 'bg-emerald-100/80 text-emerald-900'
        : 'bg-[var(--surface-muted)] text-[var(--brand-navy)]';

  const inner = (
    <div
      className={cn(
        'flex h-full flex-col justify-between rounded-2xl border bg-white p-5 shadow-2xs transition-all',
        tone === 'warning'
          ? 'border-amber-300/80'
          : 'border-[var(--border-subtle)]',
        href && 'hover:-translate-y-0.5 hover:border-[var(--brand-navy)]/35 hover:shadow-sm',
      )}
    >
      <div className="flex items-start justify-between gap-3">
        <p className="text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)]">
          {label}
        </p>
        <span
          className={cn(
            'inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl',
            iconWrapClass,
          )}
        >
          <Icon className="h-4 w-4" aria-hidden="true" />
        </span>
      </div>
      <div className="mt-3">
        <p className="font-serif text-3xl font-bold tabular-nums tracking-tight text-[var(--brand-navy)]">
          {value}
        </p>
        {sublabel ? (
          <p className="mt-1 text-xs font-medium text-[var(--text-secondary)]">{sublabel}</p>
        ) : null}
      </div>
    </div>
  );

  if (href) {
    return (
      <Link href={href} className="block h-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand-navy)] rounded-2xl">
        {inner}
      </Link>
    );
  }
  return inner;
}

export interface AdminTabItem<T extends string> {
  id: T;
  label: string;
  count?: number;
  alertCount?: number;
  icon?: LucideIcon;
}

export function AdminSegmentedTabs<T extends string>({
  tabs,
  activeTab,
  onChange,
  ariaLabel,
}: {
  tabs: readonly AdminTabItem<T>[];
  activeTab: T;
  onChange: (id: T) => void;
  ariaLabel: string;
}) {
  return (
    <div
      role="tablist"
      aria-label={ariaLabel}
      className="inline-flex flex-wrap gap-1.5 rounded-2xl border border-[var(--border-subtle)] bg-white p-1.5 shadow-2xs"
    >
      {tabs.map((tab) => {
        const Icon = tab.icon;
        const active = activeTab === tab.id;
        return (
          <button
            key={tab.id}
            role="tab"
            type="button"
            aria-selected={active}
            onClick={() => onChange(tab.id)}
            className={cn(
              'inline-flex min-h-10 cursor-pointer items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold transition-all sm:text-sm',
              active
                ? 'bg-[var(--brand-navy)] text-white shadow-xs'
                : 'text-[var(--text-secondary)] hover:bg-[var(--surface-muted)] hover:text-[var(--brand-navy)]',
            )}
          >
            {Icon ? <Icon className="h-4 w-4 shrink-0" aria-hidden="true" /> : null}
            <span>{tab.label}</span>
            {typeof tab.count === 'number' ? (
              <span
                className={cn(
                  'rounded-full px-1.5 py-0.5 text-[11px] font-bold tabular-nums',
                  active
                    ? 'bg-white/15 text-white'
                    : 'bg-[var(--surface-muted)] text-[var(--text-secondary)]',
                )}
              >
                {tab.count}
              </span>
            ) : null}
            {typeof tab.alertCount === 'number' && tab.alertCount > 0 ? (
              <span className="rounded-full bg-[var(--brand-amber-bright)] px-1.5 py-0.5 text-[10px] font-bold tabular-nums text-[var(--brand-navy-deep)]">
                {tab.alertCount}
              </span>
            ) : null}
          </button>
        );
      })}
    </div>
  );
}

export function AdminAlertBanner({
  tone,
  text,
  onDismiss,
}: {
  tone: 'success' | 'error';
  text: string;
  onDismiss?: () => void;
}) {
  return (
    <div
      role={tone === 'error' ? 'alert' : 'status'}
      className={cn(
        'flex items-center justify-between gap-3 rounded-xl border px-4 py-3 text-sm font-medium',
        tone === 'error'
          ? 'border-red-200 bg-red-50 text-red-900'
          : 'border-emerald-200 bg-emerald-50 text-emerald-900',
      )}
    >
      <div className="flex items-center gap-2.5">
        {tone === 'error' ? (
          <AlertCircle className="h-4 w-4 shrink-0 text-red-700" aria-hidden="true" />
        ) : (
          <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-700" aria-hidden="true" />
        )}
        <span>{text}</span>
      </div>
      {onDismiss ? (
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Dismiss notification"
          className="rounded-lg p-1 opacity-75 hover:bg-black/5 hover:opacity-100"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      ) : null}
    </div>
  );
}
