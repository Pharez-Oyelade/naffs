'use client';

import { ArrowRight, CalendarDays, MapPin, Sparkles, X } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useId, useRef } from 'react';
import type { PublicEventItem } from '@/lib/publicApi';

export function EventRegistrationPopup({ event }: { event: PublicEventItem | null }) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const descId = useId();

  useEffect(() => {
    if (!event || !event.registrationOpen || !event.popupEnabled) return;
    const dialog = dialogRef.current;
    if (!dialog) return;

    const storageKey = `naffs-popup-dismissed:${event.id}`;
    try {
      if (window.sessionStorage.getItem(storageKey) === '1') {
        return;
      }
    } catch {
      // Ignore storage access errors in private browsing
    }

    const delayMs = Math.min(30, Math.max(2, event.popupDelaySeconds || 5)) * 1000;
    const timer = window.setTimeout(() => {
      // Do not interrupt if another modal dialog (e.g. story reader or gallery lightbox) is currently open
      if (document.querySelector('dialog[open]')) return;
      if (dialog && !dialog.open) {
        try {
          dialog.showModal();
        } catch {
          // Ignore if detached
        }
      }
    }, delayMs);

    // Safari fallback for light-dismiss when <dialog closedby="any"> is unsupported
    const handleBackdropClick = (ev: MouseEvent) => {
      if (ev.target !== dialog) return;
      const rect = dialog.getBoundingClientRect();
      const inside =
        rect.top <= ev.clientY &&
        ev.clientY <= rect.top + rect.height &&
        rect.left <= ev.clientX &&
        ev.clientX <= rect.left + rect.width;
      if (!inside) {
        dialog.close();
      }
    };

    const supportsClosedBy =
      typeof HTMLDialogElement !== 'undefined' && 'closedBy' in HTMLDialogElement.prototype;
    if (!supportsClosedBy) {
      dialog.addEventListener('click', handleBackdropClick);
    }

    return () => {
      window.clearTimeout(timer);
      if (!supportsClosedBy) {
        dialog.removeEventListener('click', handleBackdropClick);
      }
    };
  }, [event]);

  if (!event || !event.registrationOpen || !event.popupEnabled) {
    return null;
  }

  function rememberDismissal() {
    if (!event) return;
    try {
      window.sessionStorage.setItem(`naffs-popup-dismissed:${event.id}`, '1');
    } catch {
      // Ignore storage errors
    }
  }

  const lowestPrice = event.ticketCategories.reduce(
    (min, c) => (c.priceKobo < min ? c.priceKobo : min),
    Number.POSITIVE_INFINITY,
  );
  const priceLabel =
    lowestPrice === Number.POSITIVE_INFINITY || lowestPrice === 0
      ? 'Free Registration'
      : `Registration Fee: ₦${(lowestPrice / 100).toLocaleString('en-NG', { maximumFractionDigits: 0 })}`;

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      aria-describedby={descId}
      onClose={rememberDismissal}
      {...({ closedby: 'any' } as Record<string, string>)}
      className="event-popup-dialog m-auto w-[min(92vw,31rem)] overflow-hidden rounded-[1.75rem] border border-[var(--brand-amber-bright)]/35 bg-[var(--brand-navy)] p-0 text-[var(--surface-ivory)] shadow-[0_32px_80px_-20px_rgba(34,3,7,0.72)]"
    >
      <div className="relative overflow-hidden p-6 sm:p-8">
        {/* Subtle warm radial gold glow */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-24 right-0 h-56 w-56 rounded-full bg-[radial-gradient(circle,rgba(224,169,56,0.28),transparent_68%)]"
        />

        <div className="relative z-10 flex items-start justify-between gap-4">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--brand-amber-bright)]/40 bg-[var(--brand-navy-deep)]/80 px-3 py-1 text-[11px] font-bold uppercase tracking-[0.14em] text-[var(--brand-amber-light)]">
            {/* <Sparkles className="h-3.5 w-3.5" aria-hidden="true" /> */}
            <span>Registration Open · {event.shortCode}</span>
          </span>

          <button
            type="button"
            onClick={() => dialogRef.current?.close()}
            aria-label="Dismiss event registration popup"
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-white/20 bg-white/10 text-white transition-colors hover:bg-white/20"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="relative z-10 mt-5 space-y-3">
          <h2
            id={titleId}
            className="font-serif text-2xl font-semibold leading-tight tracking-[-0.02em] text-white sm:text-[1.75rem]"
          >
            {event.title}
          </h2>
          {event.theme ? (
            <p className="text-sm font-medium italic text-[var(--brand-amber-light)]">
              “{event.theme}”
            </p>
          ) : null}
          <p id={descId} className="text-sm leading-relaxed text-stone-200/90">
            {event.overview
              ? event.overview.slice(0, 170) + (event.overview.length > 170 ? '…' : '')
              : 'Join students, alumni, and campus leaders from across Nigeria. Complete registration in under two minutes to receive your official event pass.'}
          </p>
        </div>

        <dl className="relative z-10 mt-5 space-y-2 rounded-2xl border border-white/15 bg-[var(--brand-navy-deep)]/65 p-4 text-xs text-stone-100">
          <div className="flex items-center gap-2.5">
            <CalendarDays
              className="h-4 w-4 shrink-0 text-[var(--brand-amber-light)]"
              aria-hidden="true"
            />
            <dt className="visually-hidden">Dates</dt>
            <dd className="font-semibold">{event.validDateRange}</dd>
          </div>
          <div className="flex items-center gap-2.5">
            <MapPin
              className="h-4 w-4 shrink-0 text-[var(--brand-amber-light)]"
              aria-hidden="true"
            />
            <dt className="visually-hidden">Venue</dt>
            <dd>{event.venue}</dd>
          </div>
          <p className="border-t border-white/10 pt-2 text-[11px] font-medium text-[var(--brand-amber-light)]">
            {priceLabel}
          </p>
        </dl>

        <div className="relative z-10 mt-6 flex flex-col gap-2.5 sm:flex-row">
          <Link
            href={`/events/${event.slug}/register`}
            onClick={() => {
              rememberDismissal();
              dialogRef.current?.close();
            }}
            className="naffs-interactive-btn inline-flex min-h-12 flex-1 items-center justify-center gap-2 rounded-xl bg-[var(--brand-amber-bright)] px-5 py-3 text-sm font-bold text-[var(--brand-navy)] hover:bg-[var(--brand-amber-light)]"
          >
            <span>Register Now</span>
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>

          <Link
            href={`/events/${event.slug}`}
            onClick={() => {
              rememberDismissal();
              dialogRef.current?.close();
            }}
            className="inline-flex min-h-12 items-center justify-center rounded-xl border border-white/25 bg-white/10 px-4 py-3 text-sm font-semibold text-white transition-colors hover:bg-white/20"
          >
            View Details
          </Link>
        </div>
      </div>
    </dialog>
  );
}
