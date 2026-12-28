'use client';

import { X } from 'lucide-react';
import { useEffect, useId, useRef, type ReactNode } from 'react';
import { cn } from '@/lib/utils';

interface ModalDialogProps {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  size?: 'md' | 'lg' | 'xl';
  children: ReactNode;
}

const SIZE_CLASSES = {
  md: 'w-[min(92vw,36rem)]',
  lg: 'w-[min(94vw,46rem)]',
  xl: 'w-[min(95vw,56rem)]',
} as const;

/**
 * Native modal <dialog> wrapper following modern top-layer accessibility rules:
 * relies on showModal() for focus containment, inert background, and Esc handling.
 */
export function ModalDialog({
  open,
  onClose,
  title,
  description,
  size = 'md',
  children,
}: ModalDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const descId = useId();

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (open && !dialog.open) {
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      aria-describedby={description ? descId : undefined}
      onClose={() => {
        if (dialogRef.current) {
          dialogRef.current.returnValue = '';
        }
        onClose();
      }}
      className={cn(
        'm-auto max-h-[90vh] overflow-y-auto rounded-2xl border border-[var(--border-subtle)] bg-white p-6 text-[var(--text-primary)] shadow-2xl backdrop:bg-[#190306]/65',
        SIZE_CLASSES[size],
      )}
    >
      <div className="flex items-start justify-between gap-4 border-b border-[var(--border-subtle)] pb-4">
        <div className="min-w-0">
          <h1 id={titleId} className="font-serif text-xl font-bold text-[var(--brand-navy)]">
            {title}
          </h1>
          {description ? (
            <p id={descId} className="mt-1 text-sm text-[var(--text-secondary)]">
              {description}
            </p>
          ) : null}
        </div>
        <button
          type="button"
          onClick={() => dialogRef.current?.close()}
          aria-label={`Close ${title}`}
          className="inline-flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-xl border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:bg-[var(--surface-muted)] hover:text-[var(--brand-navy)]"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>
      <div className="mt-5">{children}</div>
    </dialog>
  );
}
