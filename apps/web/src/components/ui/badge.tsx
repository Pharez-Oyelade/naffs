import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

const TONE_CLASSES = {
  neutral: 'bg-slate-100 text-slate-800 border-slate-300',
  navy: 'bg-[var(--brand-navy)] text-white border-[var(--brand-navy)]',
  success: 'bg-emerald-50 text-emerald-900 border-emerald-300',
  warning: 'bg-amber-50 text-amber-900 border-amber-300',
  danger: 'bg-red-50 text-red-900 border-red-300',
} as const;

export function Badge({
  children,
  tone = 'neutral',
  className,
}: {
  children: ReactNode;
  tone?: keyof typeof TONE_CLASSES;
  className?: string;
}) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-semibold',
        TONE_CLASSES[tone],
        className,
      )}
    >
      {children}
    </span>
  );
}
