'use client';

import {
  AlertCircle,
  CheckCircle2,
  Loader2,
  MessageSquareHeart,
  PlusCircle,
  X,
} from 'lucide-react';
import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { InstitutionTypes } from '@naffs/shared';
import { ApiClientError, apiFetch } from '@/lib/api';
import type { PublicStateCoverageItem } from '@/lib/publicApi';

function useLightDismissDialog(open: boolean, onClose: () => void) {
  const dialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (open && !dialog.open) {
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }

    const supportsClosedBy =
      typeof HTMLDialogElement !== 'undefined' && 'closedBy' in HTMLDialogElement.prototype;
    if (supportsClosedBy) return;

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
    dialog.addEventListener('click', handleBackdropClick);
    return () => dialog.removeEventListener('click', handleBackdropClick);
  }, [open, onClose]);

  return dialogRef;
}

export interface ConnectionTarget {
  fellowshipId: string;
  institutionName: string;
  campusName?: string | null;
  stateName?: string | null;
}

export function ConnectionRequestModal({
  target,
  onClose,
}: {
  target: ConnectionTarget | null;
  onClose: () => void;
}) {
  const titleId = useId();
  const dialogRef = useLightDismissDialog(Boolean(target), onClose);

  const [studentName, setStudentName] = useState('');
  const [contact, setContact] = useState('');
  const [message, setMessage] = useState('');
  const [website, setWebsite] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState(false);

  function resetAndClose() {
    setStudentName('');
    setContact('');
    setMessage('');
    setWebsite('');
    setError(null);
    setSubmitted(false);
    onClose();
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!target) return;
    setError(null);
    setSubmitting(true);
    try {
      await apiFetch('/orgs/connection-requests', {
        method: 'POST',
        body: JSON.stringify({
          fellowshipId: target.fellowshipId,
          studentName: studentName.trim(),
          contact: contact.trim(),
          message: message.trim() || undefined,
          website,
        }),
      });
      setSubmitted(true);
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : 'Could not send your connection request. Please try again.',
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      onClose={resetAndClose}
      {...({ closedby: 'any' } as Record<string, string>)}
      className="event-popup-dialog m-auto w-[min(92vw,30rem)] overflow-hidden rounded-2xl border border-[var(--border-subtle)] bg-white p-0 text-[var(--text-primary)] shadow-2xl"
    >
      {target ? (
        <div className="p-6">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-[var(--brand-amber)]">
                Connect With Campus Leaders
              </p>
              <h2
                id={titleId}
                className="mt-1 font-serif text-xl font-semibold text-[var(--brand-navy)]"
              >
                {target.institutionName}
              </h2>
              {target.campusName || target.stateName ? (
                <p className="text-xs text-[var(--text-secondary)]">
                  {[target.campusName, target.stateName].filter(Boolean).join(' · ')}
                </p>
              ) : null}
            </div>
            <button
              type="button"
              onClick={() => dialogRef.current?.close()}
              aria-label="Close connection request modal"
              className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:bg-[var(--surface-muted)]"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>

          {submitted ? (
            <div className="mt-5 space-y-4 rounded-xl border border-emerald-200 bg-emerald-50 p-5 text-emerald-950">
              <div className="flex items-center gap-2 font-bold">
                <CheckCircle2 className="h-5 w-5 text-emerald-800" aria-hidden="true" />
                <span>Connection request sent!</span>
              </div>
              <p className="text-xs leading-relaxed">
                A fellowship coordinator for <strong>{target.institutionName}</strong> will reach
                out to you via <strong>{contact}</strong>. For your privacy, this inquiry
                auto-deletes after 90 days.
              </p>
              <button
                type="button"
                onClick={() => dialogRef.current?.close()}
                className="inline-flex min-h-10 w-full items-center justify-center rounded-xl bg-[var(--brand-navy)] px-4 text-xs font-semibold text-white hover:bg-[var(--brand-navy-soft)]"
              >
                Done
              </button>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="mt-5 space-y-4">
              {error ? (
                <div
                  role="alert"
                  className="flex items-start gap-2 rounded-xl border border-red-300 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-900"
                >
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{error}</span>
                </div>
              ) : null}

              {/* Anti-spam honeypot */}
              <div className="visually-hidden" aria-hidden="true">
                <label htmlFor="cr-website">Leave empty</label>
                <input
                  id="cr-website"
                  tabIndex={-1}
                  autoComplete="off"
                  value={website}
                  onChange={(e) => setWebsite(e.target.value)}
                />
              </div>

              <div>
                <label
                  htmlFor="cr-name"
                  className="block text-sm font-semibold text-[var(--brand-navy)]"
                >
                  Your Full Name *
                </label>
                <input
                  id="cr-name"
                  type="text"
                  required
                  minLength={2}
                  maxLength={100}
                  autoComplete="name"
                  value={studentName}
                  onChange={(e) => setStudentName(e.target.value)}
                  placeholder="e.g. Tolu Adesina"
                  className="mt-1 min-h-11 w-full rounded-xl border border-[#cbb8a4] bg-[#fbf8f3] px-3.5 text-sm"
                />
              </div>

              <div>
                <label
                  htmlFor="cr-contact"
                  className="block text-sm font-semibold text-[var(--brand-navy)]"
                >
                  WhatsApp Number, Phone, or Email *
                </label>
                <input
                  id="cr-contact"
                  type="text"
                  required
                  minLength={5}
                  maxLength={120}
                  value={contact}
                  onChange={(e) => setContact(e.target.value)}
                  placeholder="e.g. 0803 123 4567"
                  className="mt-1 min-h-11 w-full rounded-xl border border-[#cbb8a4] bg-[#fbf8f3] px-3.5 text-sm"
                />
              </div>

              <div>
                <label
                  htmlFor="cr-msg"
                  className="block text-sm font-semibold text-[var(--brand-navy)]"
                >
                  Short Note (optional)
                </label>
                <textarea
                  id="cr-msg"
                  rows={3}
                  maxLength={600}
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  placeholder="e.g. I am a newly admitted 100L student and would love to attend Wednesday fellowship."
                  className="mt-1 w-full rounded-xl border border-[#cbb8a4] bg-[#fbf8f3] p-3 text-sm"
                />
              </div>

              {/* <p className="text-[11px] leading-relaxed text-[var(--text-secondary)]">
                Your contact details are shared only with verified fellowship leaders and
                automatically purged after 90 days (NDPA 2023).
              </p> */}

              <button
                type="submit"
                disabled={submitting}
                className="naffs-interactive-btn inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-[var(--brand-navy)] px-5 py-3 text-sm font-bold text-white hover:bg-[var(--brand-navy-soft)] disabled:opacity-50"
              >
                {submitting ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                    <span>Sending…</span>
                  </>
                ) : (
                  <>
                    <MessageSquareHeart className="h-4 w-4" aria-hidden="true" />
                    <span>Send Connection Request</span>
                  </>
                )}
              </button>
            </form>
          )}
        </div>
      ) : null}
    </dialog>
  );
}

export function MissingCampusModal({
  open,
  states,
  defaultStateSlug,
  defaultInstitutionName,
  onClose,
}: {
  open: boolean;
  states: readonly PublicStateCoverageItem[];
  defaultStateSlug?: string;
  defaultInstitutionName?: string;
  onClose: () => void;
}) {
  const titleId = useId();
  const dialogRef = useLightDismissDialog(open, onClose);

  const [stateKeyOverride, setStateKeyOverride] = useState<string | null>(null);
  const [institutionNameOverride, setInstitutionNameOverride] = useState<string | null>(null);
  const stateKey = stateKeyOverride ?? defaultStateSlug ?? '';
  const institutionName = institutionNameOverride ?? defaultInstitutionName ?? '';
  const [institutionType, setInstitutionType] = useState<string>('university');
  const [campusName, setCampusName] = useState('');
  const [meetingSummary, setMeetingSummary] = useState('');
  const [contactName, setContactName] = useState('');
  const [contactChannel, setContactChannel] = useState('');
  const [website, setWebsite] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState(false);

  function resetAndClose() {
    setError(null);
    setSubmitted(false);
    setStateKeyOverride(null);
    setInstitutionNameOverride(null);
    setCampusName('');
    setMeetingSummary('');
    setContactName('');
    setContactChannel('');
    setWebsite('');
    onClose();
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const matchedState = states.find((s) => s.slug === stateKey || s.id === stateKey);
      const stateIdToSend = matchedState?.id || matchedState?.slug || stateKey;

      await apiFetch('/orgs/submissions', {
        method: 'POST',
        body: JSON.stringify({
          stateId: stateIdToSend,
          institutionName: institutionName.trim(),
          institutionType,
          campusName: campusName.trim() || undefined,
          meetingSummary: meetingSummary.trim() || undefined,
          contactName: contactName.trim(),
          contactChannel: contactChannel.trim(),
          website,
        }),
      });
      setSubmitted(true);
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : 'Could not submit campus details. Please check all required fields.',
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      onClose={resetAndClose}
      {...({ closedby: 'any' } as Record<string, string>)}
      className="event-popup-dialog m-auto w-[min(92vw,34rem)] overflow-hidden rounded-2xl border border-[var(--border-subtle)] bg-white p-0 text-[var(--text-primary)] shadow-2xl"
    >
      <div className="max-h-[90vh] overflow-y-auto p-6">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-[var(--brand-amber)]">
              Grow the Nationwide Directory
            </p>
            <h2
              id={titleId}
              className="mt-1 font-serif text-xl font-semibold text-[var(--brand-navy)]"
            >
              Submit a Missing Campus Fellowship
            </h2>
            <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
              National or state coordinators will review and publish your chapter to Find a
              Fellowship.
            </p>
          </div>
          <button
            type="button"
            onClick={() => dialogRef.current?.close()}
            aria-label="Close missing campus form"
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:bg-[var(--surface-muted)]"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {submitted ? (
          <div className="mt-5 space-y-4 rounded-xl border border-emerald-200 bg-emerald-50 p-5 text-emerald-950">
            <div className="flex items-center gap-2 font-bold">
              <CheckCircle2 className="h-5 w-5 text-emerald-800" aria-hidden="true" />
              <span>Campus submission received!</span>
            </div>
            <p className="text-xs leading-relaxed">
              Thank you for helping students find a Foursquare fellowship on campus. Once approved
              by a NaFFS coordinator, <strong>{institutionName}</strong> will appear live in the
              directory.
            </p>
            <button
              type="button"
              onClick={() => dialogRef.current?.close()}
              className="inline-flex min-h-10 w-full items-center justify-center rounded-xl bg-[var(--brand-navy)] px-4 text-xs font-semibold text-white hover:bg-[var(--brand-navy-soft)]"
            >
              Done
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="mt-5 space-y-4">
            {error ? (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-xl border border-red-300 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-900"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{error}</span>
              </div>
            ) : null}

            {/* Anti-spam honeypot */}
            <div className="visually-hidden" aria-hidden="true">
              <label htmlFor="mc-website">Leave empty</label>
              <input
                id="mc-website"
                tabIndex={-1}
                autoComplete="off"
                value={website}
                onChange={(e) => setWebsite(e.target.value)}
              />
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="mc-state"
                  className="block text-sm font-semibold text-[var(--brand-navy)]"
                >
                  State *
                </label>
                <select
                  id="mc-state"
                  required
                  value={stateKey}
                  onChange={(e) => setStateKeyOverride(e.target.value)}
                  className="mt-1 min-h-11 w-full rounded-xl border border-[#cbb8a4] bg-[#fbf8f3] px-3 text-sm"
                >
                  <option value="">Select state…</option>
                  {states.map((st) => (
                    <option key={st.slug} value={st.slug}>
                      {st.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="mc-type"
                  className="block text-sm font-semibold text-[var(--brand-navy)]"
                >
                  Institution Type *
                </label>
                <select
                  id="mc-type"
                  value={institutionType}
                  onChange={(e) => setInstitutionType(e.target.value)}
                  className="mt-1 min-h-11 w-full rounded-xl border border-[#cbb8a4] bg-[#fbf8f3] px-3 text-sm"
                >
                  {InstitutionTypes.map((t) => (
                    <option key={t} value={t}>
                      {t.replace(/_/g, ' ')}
                    </option>
                  ))}
                </select>
              </div>

              <div className="sm:col-span-2">
                <label
                  htmlFor="mc-inst"
                  className="block text-sm font-semibold text-[var(--brand-navy)]"
                >
                  Institution Name *
                </label>
                <input
                  id="mc-inst"
                  type="text"
                  required
                  minLength={2}
                  maxLength={160}
                  value={institutionName}
                  onChange={(e) => setInstitutionNameOverride(e.target.value)}
                  placeholder="e.g. Ladoke Akintola University of Technology"
                  className="mt-1 min-h-11 w-full rounded-xl border border-[#cbb8a4] bg-[#fbf8f3] px-3.5 text-sm"
                />
              </div>

              <div className="sm:col-span-2">
                <label
                  htmlFor="mc-campus"
                  className="block text-sm font-semibold text-[var(--brand-navy)]"
                >
                  Campus Name (optional)
                </label>
                <input
                  id="mc-campus"
                  type="text"
                  maxLength={120}
                  value={campusName}
                  onChange={(e) => setCampusName(e.target.value)}
                  placeholder="e.g. Main Campus, Ogbomoso"
                  className="mt-1 min-h-11 w-full rounded-xl border border-[#cbb8a4] bg-[#fbf8f3] px-3.5 text-sm"
                />
              </div>

              <div className="sm:col-span-2">
                <label
                  htmlFor="mc-meeting"
                  className="block text-sm font-semibold text-[var(--brand-navy)]"
                >
                  Meeting Days, Time &amp; Venue (optional)
                </label>
                <textarea
                  id="mc-meeting"
                  rows={2}
                  maxLength={400}
                  value={meetingSummary}
                  onChange={(e) => setMeetingSummary(e.target.value)}
                  placeholder="e.g. Wednesdays 5:00 PM at Chapel Annex"
                  className="mt-1 w-full rounded-xl border border-[#cbb8a4] bg-[#fbf8f3] p-3 text-sm"
                />
              </div>

              <div>
                <label
                  htmlFor="mc-cname"
                  className="block text-sm font-semibold text-[var(--brand-navy)]"
                >
                  Your Name *
                </label>
                <input
                  id="mc-cname"
                  type="text"
                  required
                  minLength={2}
                  maxLength={100}
                  value={contactName}
                  onChange={(e) => setContactName(e.target.value)}
                  placeholder="President / Member Name"
                  className="mt-1 min-h-11 w-full rounded-xl border border-[#cbb8a4] bg-[#fbf8f3] px-3.5 text-sm"
                />
              </div>

              <div>
                <label
                  htmlFor="mc-cchan"
                  className="block text-sm font-semibold text-[var(--brand-navy)]"
                >
                  Phone, WhatsApp, or Email *
                </label>
                <input
                  id="mc-cchan"
                  type="text"
                  required
                  minLength={5}
                  maxLength={120}
                  value={contactChannel}
                  onChange={(e) => setContactChannel(e.target.value)}
                  placeholder="0803 123 4567 or wa.me link"
                  className="mt-1 min-h-11 w-full rounded-xl border border-[#cbb8a4] bg-[#fbf8f3] px-3.5 text-sm"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="naffs-interactive-btn inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-[var(--brand-navy)] px-5 py-3 text-sm font-bold text-white hover:bg-[var(--brand-navy-soft)] disabled:opacity-50"
            >
              {submitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  <span>Submitting…</span>
                </>
              ) : (
                <>
                  <PlusCircle className="h-4 w-4" aria-hidden="true" />
                  <span>Submit Campus for Review</span>
                </>
              )}
            </button>
          </form>
        )}
      </div>
    </dialog>
  );
}

export function ConnectChapterButton({
  target,
  className,
}: {
  target: ConnectionTarget;
  className?: string;
}) {
  const [open, setOpen] = useState(false);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className={
          className ??
          'naffs-interactive-btn inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-[var(--brand-navy)] px-5 py-3 text-sm font-bold text-white hover:bg-[var(--brand-navy-soft)]'
        }
      >
        <MessageSquareHeart className="h-4 w-4" aria-hidden="true" />
        <span>Request a Connection</span>
      </button>

      <ConnectionRequestModal target={open ? target : null} onClose={() => setOpen(false)} />
    </>
  );
}
