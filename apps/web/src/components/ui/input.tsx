import * as React from 'react';
import { cn } from '@/lib/utils';

export type InputProps = React.InputHTMLAttributes<HTMLInputElement>;

export const Input = React.forwardRef<HTMLInputElement, InputProps>(
  ({ className, ...props }, ref) => (
    <input
      ref={ref}
      className={cn(
        'w-full min-h-11 rounded-xl border border-[#d4c7b8] bg-white px-3.5 py-2 text-sm text-[var(--text-primary)] placeholder:text-stone-400 transition-colors focus-visible:border-[var(--brand-navy)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand-navy)]/15 aria-[invalid=true]:border-red-700 aria-[invalid=true]:ring-1 aria-[invalid=true]:ring-red-700 disabled:cursor-not-allowed disabled:bg-stone-100',
        className,
      )}
      {...props}
    />
  ),
);
Input.displayName = 'Input';
