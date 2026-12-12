'use client';

import { AlertCircle, ArrowLeft, CheckCircle2, Loader2, Lock } from 'lucide-react';
import Link from 'next/link';
import { useParams, useSearchParams } from 'next/navigation';
import { Suspense, useEffect, useState, type FormEvent } from 'react';
import { EventTicketPass, type TicketPassDto } from '@/components/public/EventTicketPass';
import { ApiClientError, apiFetch } from '@/lib/api';

function TicketPassPageContent() {
  const params = useParams<{ ticketNumber: string }>();
  const searchParams = useSearchParams();
  const ticketNumber = decodeURIComponent(params.ticketNumber ?? '').toUpperCase();
  const queryCode = searchParams.get('code') ?? '';
  const queryEmail = searchParams.get('email') ?? '';

  const [emailInput, setEmailInput] = useState(queryEmail);
  const [codeInput, setCodeInput] = useState(queryCode);
  const [loading, setLoading] = useState(Boolean(queryCode || queryEmail));
  const [error, setError] = useState<string | null>(null);
  const [ticket, setTicket] = useState<TicketPassDto | null>(null);
  const [verifiedGuard, setVerifiedGuard] = useState<{ code?: string; email?: string }>({
    code: queryCode || undefined,
    email: queryEmail || undefined,
  });

  async function fetchTicket(guard: { code?: string; email?: string }) {
    setLoading(true);
    setError(null);
    try {
      const qs = new URLSearchParams();
      if (guard.code) qs.set('code', guard.code);
      if (guard.email) qs.set('email', guard.email);

      const res = await apiFetch<{ ticket: TicketPassDto }>(
        `/public/tickets/${encodeURIComponent(ticketNumber)}?${qs.toString()}`,
      );
      setTicket(res.ticket);
      setVerifiedGuard(guard);
    } catch (err) {
      setTicket(null);
      setError(
        err instanceof ApiClientError
          ? err.message
          : 'Could not verify ticket pass. Check your email or registration code.',
      );
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (!queryCode && !queryEmail) return;
    let cancelled = false;
    const qs = new URLSearchParams();
    if (queryCode) qs.set('code', queryCode);
    if (queryEmail) qs.set('email', queryEmail);

    apiFetch<{ ticket: TicketPassDto }>(
      `/public/tickets/${encodeURIComponent(ticketNumber)}?${qs.toString()}`,
    )
      .then((res) => {
        if (cancelled) return;
        setTicket(res.ticket);
        setVerifiedGuard({
          code: queryCode || undefined,
          email: queryEmail || undefined,
        });
        setError(null);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        setTicket(null);
        setError(
          err instanceof ApiClientError
            ? err.message
            : 'Could not verify ticket pass. Check your email or registration code.',
        );
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [ticketNumber, queryCode, queryEmail]);

  function handleUnlock(e: FormEvent) {
    e.preventDefault();
    void fetchTicket({
      code: codeInput.trim() || undefined,
      email: emailInput.trim().toLowerCase() || undefined,
    });
  }

  if (loading) {
    return (
      <div className="mx-auto max-w-xl rounded-2xl border border-[var(--border-subtle)] bg-white p-10 text-center">
        <Loader2
          className="mx-auto h-8 w-8 animate-spin text-[var(--brand-navy)]"
          aria-hidden="true"
        />
        <p className="mt-3 text-sm font-medium text-[var(--text-secondary)]">
          Loading pass <strong className="font-mono">{ticketNumber}</strong>…
        </p>
      </div>
    );
  }

  if (ticket) {
    return (
      <div className="space-y-6">
        <div className="no-print mx-auto flex max-w-[760px] items-center gap-3 rounded-2xl border border-emerald-300 bg-emerald-50 px-5 py-4 text-emerald-950">
          <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-800" aria-hidden="true" />
          <div className="text-sm">
            <p className="font-bold">Your NaFFS Identification Pass is ready!</p>
            <p className="text-xs text-emerald-900/90">
              Download the PDF pass or save a screenshot before traveling to camp so check-in stays
              instant even offline.
            </p>
          </div>
        </div>

        <EventTicketPass ticket={ticket} guardQuery={verifiedGuard} />
      </div>
    );
  }

  return (
    <form
      onSubmit={handleUnlock}
      className="mx-auto max-w-lg space-y-5 rounded-2xl border border-[var(--border-subtle)] bg-white p-6 shadow-sm sm:p-8"
    >
      <div className="flex items-center gap-3">
        <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--brand-navy)] text-[var(--brand-amber-light)]">
          <Lock className="h-5 w-5" aria-hidden="true" />
        </span>
        <div>
          <h1 className="font-serif text-xl font-semibold text-[var(--brand-navy)]">
            Verify Ownership for {ticketNumber}
          </h1>
          <p className="text-xs text-[var(--text-secondary)]">
            To protect attendee privacy, enter your registrant email or registration code.
          </p>
        </div>
      </div>

      {error ? (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-xl border border-red-300 bg-red-50 px-3.5 py-3 text-xs font-medium text-red-900"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{error}</span>
        </div>
      ) : null}

      <div className="space-y-3">
        <div>
          <label
            htmlFor="unlock-email"
            className="block text-sm font-semibold text-[var(--brand-navy)]"
          >
            Registrant Email
          </label>
          <input
            id="unlock-email"
            type="email"
            value={emailInput}
            onChange={(e) => setEmailInput(e.target.value)}
            placeholder="you@example.com"
            className="mt-1 min-h-12 w-full rounded-xl border border-[#cbb8a4] bg-[#fbf8f3] px-3.5 text-base"
          />
        </div>

        <p className="text-center text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
          — or —
        </p>

        <div>
          <label
            htmlFor="unlock-code"
            className="block text-sm font-semibold text-[var(--brand-navy)]"
          >
            Registration Code
          </label>
          <input
            id="unlock-code"
            type="text"
            value={codeInput}
            onChange={(e) => setCodeInput(e.target.value.toUpperCase())}
            placeholder="e.g. LS2026-482910"
            className="mt-1 min-h-12 w-full rounded-xl border border-[#cbb8a4] bg-[#fbf8f3] px-3.5 font-mono text-base uppercase"
          />
        </div>
      </div>

      <button
        type="submit"
        disabled={!emailInput.trim() && !codeInput.trim()}
        className="naffs-interactive-btn inline-flex min-h-12 w-full items-center justify-center rounded-xl bg-[var(--brand-navy)] px-5 py-3 text-sm font-bold text-white hover:bg-[var(--brand-navy-soft)] disabled:opacity-50"
      >
        View My Ticket Pass
      </button>
    </form>
  );
}

export default function TicketPassPage() {
  return (
    <div className="bg-[var(--surface-ivory)] pt-28 pb-20 sm:pt-32 sm:pb-24">
      <div className="mx-auto max-w-5xl px-4 sm:px-5">
        <div className="no-print mb-6 flex items-center justify-between gap-4">
          <Link
            href="/events"
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-[var(--brand-navy)] hover:underline"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            <span>Back to Events</span>
          </Link>

          <Link
            href="/events/ticket"
            className="text-xs font-semibold text-[var(--brand-amber)] hover:underline"
          >
            Look up another pass
          </Link>
        </div>

        <Suspense
          fallback={
            <div className="mx-auto max-w-xl rounded-2xl border border-[var(--border-subtle)] bg-white p-8 text-center text-sm text-[var(--text-secondary)]">
              Loading ticket pass…
            </div>
          }
        >
          <TicketPassPageContent />
        </Suspense>
      </div>
    </div>
  );
}
