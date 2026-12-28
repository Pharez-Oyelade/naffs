'use client';

import { ChevronLeft, ChevronRight } from 'lucide-react';
import Link from 'next/link';
import type { PublicPaginationMeta } from '@/lib/publicApi';

interface PaginationNavProps {
  pagination: PublicPaginationMeta;
  itemLabel: string;
  buildHref: (page: number) => string;
}

function buildPageWindow(current: number, total: number): Array<number | 'ellipsis'> {
  if (total <= 7) {
    return Array.from({ length: total }, (_, idx) => idx + 1);
  }
  const pages: Array<number | 'ellipsis'> = [1];
  const start = Math.max(2, current - 1);
  const end = Math.min(total - 1, current + 1);

  if (start > 2) pages.push('ellipsis');
  for (let p = start; p <= end; p++) pages.push(p);
  if (end < total - 1) pages.push('ellipsis');
  pages.push(total);
  return pages;
}

export function PaginationNav({ pagination, itemLabel, buildHref }: PaginationNavProps) {
  if (pagination.pages <= 1) return null;

  const { page, pages, total } = pagination;
  const items = buildPageWindow(page, pages);

  return (
    <nav
      aria-label={`${itemLabel} pagination`}
      className="flex flex-col items-center justify-between gap-4 border-t border-[var(--border-subtle)] pt-8 sm:flex-row"
    >
      <p className="text-xs font-medium text-[var(--text-secondary)]">
        Page <strong className="text-[var(--brand-navy)]">{page}</strong> of{' '}
        <strong className="text-[var(--brand-navy)]">{pages}</strong> · {total} {itemLabel}
      </p>

      <div className="flex flex-wrap items-center justify-center gap-1.5">
        {page > 1 ? (
          <Link
            href={buildHref(page - 1)}
            className="inline-flex min-h-10 items-center gap-1 rounded-full border border-[var(--border-subtle)] bg-white px-3.5 text-xs font-semibold text-[var(--brand-navy)] transition-colors hover:bg-[var(--surface-muted)]"
          >
            <ChevronLeft className="h-4 w-4" aria-hidden="true" />
            <span>Previous</span>
          </Link>
        ) : (
          <span className="inline-flex min-h-10 items-center gap-1 rounded-full border border-[var(--border-subtle)] bg-white/60 px-3.5 text-xs font-semibold text-slate-400">
            <ChevronLeft className="h-4 w-4" aria-hidden="true" />
            <span>Previous</span>
          </span>
        )}

        {items.map((entry, idx) =>
          entry === 'ellipsis' ? (
            <span key={`e-${idx}`} className="px-2 text-xs text-[var(--text-secondary)]">
              …
            </span>
          ) : (
            <Link
              key={entry}
              href={buildHref(entry)}
              aria-current={entry === page ? 'page' : undefined}
              className={`inline-flex h-10 min-w-10 items-center justify-center rounded-full px-3 text-xs font-bold transition-colors ${
                entry === page
                  ? 'bg-[var(--brand-navy)] text-white shadow-xs'
                  : 'border border-[var(--border-subtle)] bg-white text-[var(--brand-navy)] hover:bg-[var(--surface-muted)]'
              }`}
            >
              {entry}
            </Link>
          ),
        )}

        {page < pages ? (
          <Link
            href={buildHref(page + 1)}
            className="inline-flex min-h-10 items-center gap-1 rounded-full border border-[var(--border-subtle)] bg-white px-3.5 text-xs font-semibold text-[var(--brand-navy)] transition-colors hover:bg-[var(--surface-muted)]"
          >
            <span>Next</span>
            <ChevronRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        ) : (
          <span className="inline-flex min-h-10 items-center gap-1 rounded-full border border-[var(--border-subtle)] bg-white/60 px-3.5 text-xs font-semibold text-slate-400">
            <span>Next</span>
            <ChevronRight className="h-4 w-4" aria-hidden="true" />
          </span>
        )}
      </div>
    </nav>
  );
}
