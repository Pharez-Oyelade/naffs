'use client';

import { Check, Copy, Download, Printer, Share2 } from 'lucide-react';
import Image from 'next/image';
import { useState } from 'react';
import { ATTENDEE_ROLE_LABELS, type AttendeeRole } from '@naffs/shared';

export interface TicketPassDto {
  ticketNumber: string;
  registrationCode: string;
  qrToken: string;
  qrDataUrl: string;
  fullName: string;
  attendeeRole: AttendeeRole;
  categoryName: string;
  fellowshipName: string;
  stateName: string;
  status: string;
  usedAt?: string | null;
  issuedAt: string;
  event: {
    slug: string;
    shortCode: string;
    title: string;
    venue: string;
    startDate: string;
    endDate: string;
    validDateRange: string;
  };
}

export function EventTicketPass({
  ticket,
  guardQuery,
}: {
  ticket: TicketPassDto;
  guardQuery: { code?: string; email?: string };
}) {
  const [copiedCode, setCopiedCode] = useState(false);

  const apiBase = (process.env.NEXT_PUBLIC_API_URL ?? '/api/v1').replace(/\/$/, '');
  const qs = new URLSearchParams();
  if (guardQuery.code) qs.set('code', guardQuery.code);
  else if (guardQuery.email) qs.set('email', guardQuery.email);
  else qs.set('code', ticket.registrationCode);

  const pdfHref = `${apiBase}/public/tickets/${encodeURIComponent(ticket.ticketNumber)}/pdf?${qs.toString()}`;

  const whatsappText = encodeURIComponent(
    `NaFFS Official Event Pass — ${ticket.event.title}\nName: ${ticket.fullName}\nRole: ${ATTENDEE_ROLE_LABELS[ticket.attendeeRole]}\nFellowship: ${ticket.fellowshipName} (${ticket.stateName})\nTicket ID: ${ticket.ticketNumber}\nRegistration Code: ${ticket.registrationCode}\nDates: ${ticket.event.validDateRange}`,
  );
  const whatsappHref = `https://wa.me/?text=${whatsappText}`;

  return (
    <div className="space-y-6">
      {/* Horizontal Dashed-Border NaFFS Event Identification Pass */}
      <article
        aria-label={`${ticket.event.title} Identification Pass for ${ticket.fullName}`}
        className="naffs-ticket-pass mx-auto w-full max-w-[760px] overflow-hidden rounded-2xl border-[3px] border-dashed border-[#561018] bg-[#fbf8f3] p-5 text-[#1c0b0e] shadow-[0_24px_56px_-26px_rgba(54,7,12,0.34)] sm:p-7"
      >
        <div className="grid gap-6 sm:grid-cols-[225px_1fr] sm:gap-7">
          {/* Left Column: NaFFS Crest + Ed25519 QR + Valid Dates */}
          <div className="flex flex-col items-center justify-between gap-5 border-b border-[#dfd1c6] pb-6 text-center sm:border-r sm:border-b-0 sm:pr-7 sm:pb-0">
            <div className="flex flex-col items-center gap-2">
              <Image
                src="/naffs-logo.png"
                alt="NaFFS Crest"
                width={162}
                height={193}
                className="h-14 w-auto object-contain"
              />
              <div>
                <p className="text-sm font-extrabold tracking-tight text-[var(--brand-navy)]">
                  NaFFS
                </p>
                <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-[var(--brand-amber)]">
                  Official Event Pass
                </p>
              </div>
            </div>

            <div className="rounded-xl border border-[#dfd1c6] bg-white p-2.5 shadow-xs">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={ticket.qrDataUrl}
                alt={`Scannable offline verification QR code for ${ticket.ticketNumber}`}
                width={156}
                height={156}
                className="h-[144px] w-[144px] object-contain"
              />
            </div>

            <div className="space-y-1">
              <p className="text-xs font-extrabold tracking-wide text-[var(--brand-navy-deep)]">
                VALID {ticket.event.validDateRange}
              </p>
              <p className="text-[10px] font-medium uppercase tracking-wider text-[var(--text-secondary)]">
                Scan QR Code at Check-In
              </p>
            </div>
          </div>

          {/* Right Column: Event Short Code, Role Badge, Structured Identification Fields */}
          <div className="flex flex-col justify-between gap-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="font-sans text-3xl font-black leading-none tracking-tight text-[var(--brand-navy)] sm:text-[2.15rem]">
                  {ticket.event.shortCode}
                </p>
                <p className="mt-1.5 text-xs font-extrabold uppercase tracking-[0.1em] text-[var(--brand-amber)]">
                  {ticket.event.title}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <span className="inline-flex items-center rounded-full bg-[var(--brand-navy)] px-3.5 py-1.5 text-[11px] font-bold uppercase tracking-[0.12em] text-[var(--brand-amber-light)]">
                  {ATTENDEE_ROLE_LABELS[ticket.attendeeRole]}
                </span>
                {ticket.status === 'used' ? (
                  <span className="inline-flex items-center rounded-full border border-amber-400 bg-amber-100 px-3 py-1 text-[11px] font-extrabold uppercase tracking-[0.1em] text-amber-950">
                    Checked In · Used
                  </span>
                ) : ticket.status === 'revoked' ? (
                  <span className="inline-flex items-center rounded-full border border-red-400 bg-red-100 px-3 py-1 text-[11px] font-extrabold uppercase tracking-[0.1em] text-red-900">
                    Revoked
                  </span>
                ) : null}
              </div>
            </div>

            <dl className="space-y-4">
              <div className="border-b border-[#dfd1c6] pb-2">
                <dt className="text-[10px] font-bold uppercase tracking-[0.12em] text-[#7c676a]">
                  Full Name
                </dt>
                <dd className="mt-0.5 text-xl font-extrabold text-[#1c0b0e] sm:text-2xl">
                  {ticket.fullName}
                </dd>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div className="border-b border-[#dfd1c6] pb-2">
                  <dt className="text-[10px] font-bold uppercase tracking-[0.12em] text-[#7c676a]">
                    Fellowship / Campus
                  </dt>
                  <dd className="mt-0.5 text-base font-bold text-[#1c0b0e]">
                    {ticket.fellowshipName}
                  </dd>
                </div>

                <div className="border-b border-[#dfd1c6] pb-2">
                  <dt className="text-[10px] font-bold uppercase tracking-[0.12em] text-[#7c676a]">
                    State / Region
                  </dt>
                  <dd className="mt-0.5 text-base font-bold uppercase text-[#1c0b0e]">
                    {ticket.stateName}
                  </dd>
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div className="border-b border-[#dfd1c6] pb-2">
                  <dt className="text-[10px] font-bold uppercase tracking-[0.12em] text-[#7c676a]">
                    Personnel / Ticket ID
                  </dt>
                  <dd className="mt-0.5 font-mono text-lg font-extrabold tracking-wide text-[var(--brand-navy)]">
                    {ticket.ticketNumber}
                  </dd>
                </div>

                <div className="border-b border-[#dfd1c6] pb-2">
                  <dt className="text-[10px] font-bold uppercase tracking-[0.12em] text-[#7c676a]">
                    Pass Status
                  </dt>
                  <dd className="mt-0.5 text-base font-bold text-[#1c0b0e]">
                    {ticket.status === 'revoked' ? 'Revoked' : 'Confirmed'}
                  </dd>
                </div>
              </div>
            </dl>

            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[var(--text-secondary)]">
              <span>Venue: {ticket.event.venue}</span>
              <span className="font-mono font-semibold">Ref: {ticket.registrationCode}</span>
            </div>
          </div>
        </div>
      </article>

      {/* Action Bar (hidden when printing) */}
      <div className="no-print mx-auto flex max-w-[760px] flex-wrap items-center justify-center gap-3">
        <a
          href={pdfHref}
          download={`${ticket.ticketNumber}.pdf`}
          className="naffs-interactive-btn inline-flex min-h-12 items-center gap-2 rounded-xl bg-[var(--brand-navy)] px-5 py-3 text-sm font-bold text-white hover:bg-[var(--brand-navy-soft)]"
        >
          <Download className="h-4 w-4" aria-hidden="true" />
          <span>Download PDF Pass</span>
        </a>

        <a
          href={whatsappHref}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex min-h-12 items-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-white px-5 py-3 text-sm font-semibold text-[var(--brand-navy)] transition-colors hover:bg-[var(--surface-muted)]"
        >
          <Share2 className="h-4 w-4 text-[var(--brand-amber)]" aria-hidden="true" />
          <span>Share via WhatsApp</span>
        </a>

        <button
          type="button"
          onClick={() => window.print()}
          className="inline-flex min-h-12 items-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-white px-5 py-3 text-sm font-semibold text-[var(--brand-navy)] transition-colors hover:bg-[var(--surface-muted)]"
        >
          <Printer className="h-4 w-4 text-[var(--brand-amber)]" aria-hidden="true" />
          <span>Print Pass</span>
        </button>

        <button
          type="button"
          onClick={() => {
            void navigator.clipboard?.writeText(ticket.registrationCode).then(() => {
              setCopiedCode(true);
              window.setTimeout(() => setCopiedCode(false), 2000);
            });
          }}
          className="inline-flex min-h-12 items-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-ivory)] px-4 py-3 text-xs font-semibold text-[var(--text-secondary)] hover:bg-[var(--surface-muted)]"
        >
          {copiedCode ? (
            <>
              <Check className="h-4 w-4 text-emerald-700" aria-hidden="true" />
              <span>Code Copied</span>
            </>
          ) : (
            <>
              <Copy className="h-4 w-4" aria-hidden="true" />
              <span>Copy Ref ({ticket.registrationCode})</span>
            </>
          )}
        </button>
      </div>
    </div>
  );
}
