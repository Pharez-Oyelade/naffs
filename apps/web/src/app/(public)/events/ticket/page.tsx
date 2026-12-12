'use client';

import { AlertCircle, ArrowLeft, Clock, Loader2, Search, Ticket } from 'lucide-react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { Suspense, useEffect, useState, type FormEvent } from 'react';
import { EventTicketPass, type TicketPassDto } from '@/components/public/EventTicketPass';
import { ApiClientError, apiFetch } from '@/lib/api';

interface LookupResponse {
  ticket?: TicketPassDto;
  tickets?: TicketPassDto[];
  pendingStatus?: string;
  registrationCode?: string;
  message?: string;
}

function TicketLookupContent() {
  const searchParams = useSearchParams();
  const initialEmail = searchParams.get('email') ?? '';
  const initialCode = searchParams.get('code') ?? '';

  const [email, setEmail] = useState(initialEmail);
  const [code, setCode] = useState(initialCode);
  const [loading, setLoading] = useState(Boolean(initialEmail));
  const [error, setError] = useState<string | null>(null);
  const [tickets, setTickets] = useState<TicketPassDto[]>([]);
  const [pendingNotice, setPendingNotice] = useState<{
    status: string;
    registrationCode: string;
    message: string;
  } | null>(null);

  async function runLookup(targetEmail: string, targetCode: string) {
    setLoading(true);
    setError(null);
    setTickets([]);
    setPendingNotice(null);
    try {
      const trimmedCode = targetCode.trim();
      const res = await apiFetch<LookupResponse>('/public/tickets/lookup', {
        method: 'POST',
        body: JSON.stringify({
          email: targetEmail.trim().toLowerCase(),
          ...(trimmedCode ? { code: trimmedCode } : {}),
        }),
      });

      if (res.tickets && res.tickets.length > 0) {
        setTickets(res.tickets);
      } else if (res.ticket) {
        setTickets([res.ticket]);
      } else if (res.pendingStatus) {
        setPendingNotice({
          status: res.pendingStatus,
          registrationCode: res.registrationCode ?? trimmedCode,
          message:
            res.message ?? 'Your registration is still pending payment verification.',
        });
      }
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : 'No matching ticket or registration found for that email address.',
      );
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (!initialEmail) return;
    let cancelled = false;
    const trimmedCode = initialCode.trim();

    apiFetch<LookupResponse>('/public/tickets/lookup', {
      method: 'POST',
      body: JSON.stringify({
        email: initialEmail.trim().toLowerCase(),
        ...(trimmedCode ? { code: trimmedCode } : {}),
      }),
    })
      .then((res) => {
        if (cancelled) return;
        if (res.tickets && res.tickets.length > 0) {
          setTickets(res.tickets);
        } else if (res.ticket) {
          setTickets([res.ticket]);
        } else if (res.pendingStatus) {
          setPendingNotice({
            status: res.pendingStatus,
            registrationCode: res.registrationCode ?? trimmedCode,
            message:
              res.message ?? 'Your registration is still pending payment verification.',
          });
        }
        setError(null);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        setError(
          err instanceof ApiClientError
            ? err.message
            : 'No matching ticket or registration found for that email address.',
        );
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [initialEmail, initialCode]);

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    void runLookup(email, code);
  }

  return (
    <div className="space-y-8">
      <form
        onSubmit={handleSubmit}
        className="no-print mx-auto max-w-2xl space-y-5 rounded-2xl border border-[var(--border-subtle)] bg-white p-6 shadow-sm sm:p-8"
      >
        <div className="flex items-center gap-3">
          <span className="inline-flex h-11 w-11 items-center justify-center rounded-xl bg-[var(--brand-navy)] text-[var(--brand-amber-light)]">
            <Ticket className="h-5 w-5" aria-hidden="true" />
          </span>
          <div>
            <h1 className="font-serif text-2xl font-semibold text-[var(--brand-navy)]">
              Retrieve Your Event Pass
            </h1>
            <p className="text-xs text-[var(--text-secondary)]">
              Enter the email address you registered with to retrieve your event pass. Registration
              code or Ticket ID is optional.
            </p>
          </div>
        </div>

        {error ? (
          <div
            role="alert"
            className="flex items-start gap-2.5 rounded-xl border border-red-300 bg-red-50 px-4 py-3 text-sm font-medium text-red-900"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{error}</span>
          </div>
        ) : null}

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label
              htmlFor="lookup-email"
              className="block text-sm font-semibold text-[var(--brand-navy)]"
            >
              Registrant Email *
            </label>
            <input
              id="lookup-email"
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              className="mt-1.5 min-h-12 w-full rounded-xl border border-[#cbb8a4] bg-[#fbf8f3] px-3.5 text-base"
            />
          </div>

          <div>
            <label
              htmlFor="lookup-code"
              className="block text-sm font-semibold text-[var(--brand-navy)]"
            >
              Registration Code or Ticket ID{' '}
              <span className="font-normal text-[var(--text-secondary)]">(optional)</span>
            </label>
            <input
              id="lookup-code"
              type="text"
              value={code}
              onChange={(e) => setCode(e.target.value.toUpperCase())}
              placeholder="e.g. LS2026-123456 or STUD-4821"
              className="mt-1.5 min-h-12 w-full rounded-xl border border-[#cbb8a4] bg-[#fbf8f3] px-3.5 font-mono text-base uppercase"
            />
          </div>
        </div>

        <button
          type="submit"
          disabled={loading}
          className="naffs-interactive-btn inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-[var(--brand-navy)] px-5 py-3 text-sm font-bold text-white hover:bg-[var(--brand-navy-soft)] disabled:opacity-50"
        >
          {loading ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              <span>Searching…</span>
            </>
          ) : (
            <>
              <Search className="h-4 w-4" aria-hidden="true" />
              <span>Find My Pass</span>
            </>
          )}
        </button>
      </form>

      {pendingNotice ? (
        <div className="mx-auto max-w-2xl rounded-2xl border border-amber-300 bg-amber-50 p-6 text-amber-950">
          <div className="flex items-start gap-3">
            <Clock className="mt-0.5 h-5 w-5 shrink-0 text-amber-800" aria-hidden="true" />
            <div>
              <h2 className="text-base font-bold">
                Status: {pendingNotice.status.replace(/_/g, ' ')}
              </h2>
              <p className="mt-1 text-sm">{pendingNotice.message}</p>
              <p className="mt-2 font-mono text-xs font-semibold">
                Registration Code: {pendingNotice.registrationCode}
              </p>
            </div>
          </div>
        </div>
      ) : null}

      {tickets.length > 0 ? (
        <div className="space-y-8">
          {tickets.length > 1 ? (
            <p className="no-print mx-auto max-w-[760px] text-center text-xs font-semibold text-[var(--text-secondary)]">
              Showing {tickets.length} event passes registered with{' '}
              <strong className="text-[var(--brand-navy)]">{email.trim().toLowerCase()}</strong>.
            </p>
          ) : null}
          {tickets.map((item) => (
            <EventTicketPass
              key={item.ticketNumber}
              ticket={item}
              guardQuery={{ email: email.trim() }}
            />
          ))}
        </div>
      ) : null}
    </div>
  );
}

export default function TicketLookupPage() {
  return (
    <div className="bg-[var(--surface-ivory)] pt-28 pb-20 sm:pt-32 sm:pb-24">
      <div className="mx-auto max-w-5xl px-4 sm:px-5">
        <Link
          href="/events"
          className="no-print inline-flex items-center gap-1.5 text-sm font-semibold text-[var(--brand-navy)] hover:underline"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          <span>Back to Events</span>
        </Link>

        <div className="mt-6">
          <Suspense
            fallback={
              <div className="mx-auto max-w-2xl rounded-2xl border border-[var(--border-subtle)] bg-white p-8 text-sm text-[var(--text-secondary)]">
                Loading ticket lookup…
              </div>
            }
          >
            <TicketLookupContent />
          </Suspense>
        </div>
      </div>
    </div>
  );
}
