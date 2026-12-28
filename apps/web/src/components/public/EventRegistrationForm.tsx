'use client';

import {
  AlertCircle,
  ArrowRight,
  Building2,
  Check,
  CheckCircle2,
  Copy,
  CreditCard,
  Loader2,
  ShieldCheck,
  Ticket,
  X,
} from 'lucide-react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useId, useMemo, useRef, useState, type FormEvent } from 'react';
import {
  ATTENDEE_ROLE_LABELS,
  AttendeeRoles,
  NIGERIAN_STATES,
  type AttendeeRole,
} from '@naffs/shared';
import { InstitutionCombobox } from '@/components/public/InstitutionCombobox';
import { ApiClientError, apiFetch } from '@/lib/api';
import type { PublicEventItem, PublicInstitutionOption } from '@/lib/publicApi';

interface RegistrationSuccessResponse {
  status: 'confirmed' | 'awaiting_verification' | 'pending_payment';
  registrationCode: string;
  paymentReference: string;
  amountKobo?: number;
  paymentMode?: 'live' | 'test' | 'simulated';
  authorizationUrl?: string | null;
  simulatedCheckout?: boolean;
  message?: string;
  ticket?: {
    ticketNumber: string;
    qrToken: string;
    qrDataUrl: string;
    fullName: string;
    attendeeRole: AttendeeRole;
    categoryName: string;
    fellowshipName: string;
    stateName: string;
    email: string;
    issuedAt: string;
  };
}

interface VerifyPaymentResponse {
  status: 'confirmed' | 'failed' | 'pending';
  registrationCode?: string;
  ticketNumber?: string;
  email?: string;
  message?: string;
}

function formatNaira(kobo: number): string {
  if (!kobo) return 'Free';
  return `₦${(kobo / 100).toLocaleString('en-NG', { maximumFractionDigits: 0 })}`;
}

export function EventRegistrationForm({
  event,
  institutions,
}: {
  event: PublicEventItem;
  institutions: PublicInstitutionOption[];
}) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const verifyRefParam = searchParams.get('verifyRef');

  const formRef = useRef<HTMLFormElement>(null);
  const simDialogRef = useRef<HTMLDialogElement>(null);
  const simTitleId = useId();
  const [liveAnnouncement, setLiveAnnouncement] = useState('');

  // Attendee & Role State
  const [attendeeRole, setAttendeeRole] = useState<AttendeeRole>('student');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [stateSlug, setStateSlug] = useState('');
  const [fellowshipName, setFellowshipName] = useState('');
  const [institutionId, setInstitutionId] = useState<string | undefined>(undefined);
  const [consentAccepted, setConsentAccepted] = useState(false);

  // Payment State
  const [preferredPaidMethod, setPreferredPaidMethod] = useState<'paystack' | 'manual_transfer'>(
    'paystack',
  );
  const [manualBankName, setManualBankName] = useState('');
  const [manualSenderName, setManualSenderName] = useState('');
  const [manualTransferRef, setManualTransferRef] = useState('');
  const [copiedAccount, setCopiedAccount] = useState(false);

  // Submission / Checkout State
  const [submitting, setSubmitting] = useState(false);
  const [verifyingCallback, setVerifyingCallback] = useState(Boolean(verifyRefParam));
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [awaitingManualResult, setAwaitingManualResult] = useState<{
    registrationCode: string;
    paymentReference: string;
    message: string;
  } | null>(null);
  const [simulatedSession, setSimulatedSession] = useState<{
    reference: string;
    registrationCode: string;
    amountKobo: number;
    email: string;
  } | null>(null);
  const [simSubmitting, setSimSubmitting] = useState(false);

  // Eligible ticket categories for the currently selected role
  const eligibleCategories = useMemo(
    () =>
      event.ticketCategories.filter(
        (cat) => cat.allowedRoles.length === 0 || cat.allowedRoles.includes(attendeeRole),
      ),
    [event.ticketCategories, attendeeRole],
  );

  // Resolve the active registration category for the selected role (supports universal fee or legacy multi-tier events)
  const activeCategory = useMemo(() => {
    const categories = event.ticketCategories;
    const isAvailable = (c: (typeof categories)[number]) =>
      c.remaining === null || c.remaining > 0;
    const roleSpecific = categories.find(
      (c) => c.allowedRoles.includes(attendeeRole) && isAvailable(c),
    );
    if (roleSpecific) return roleSpecific;
    return (
      eligibleCategories.find(isAvailable) ??
      eligibleCategories[0] ??
      categories[0] ??
      null
    );
  }, [eligibleCategories, event.ticketCategories, attendeeRole]);

  const isSoldOut =
    activeCategory !== null && activeCategory.remaining !== null && activeCategory.remaining <= 0;

  const isFreeTier = (activeCategory?.priceKobo ?? 0) === 0;
  const effectivePaymentMethod: 'free' | 'paystack' | 'manual_transfer' = isFreeTier
    ? 'free'
    : !event.allowManualTransfer && preferredPaidMethod === 'manual_transfer'
      ? 'paystack'
      : preferredPaidMethod;

  const selectedStateName = useMemo(
    () => NIGERIAN_STATES.find((s) => s.slug === stateSlug)?.name ?? null,
    [stateSlug],
  );

  // Sync :user-invalid with aria-invalid + aria-describedby after interaction (not on initial load)
  useEffect(() => {
    const form = formRef.current;
    if (!form) return;

    const supportsUserInvalid =
      typeof CSS !== 'undefined' && typeof CSS.supports === 'function'
        ? CSS.supports('selector(:user-invalid)')
        : false;
    const dirtyState = new WeakMap<Element, { interacted: boolean; blurred: boolean }>();
    let announceTimer: number | undefined;

    const linkError = (el: HTMLElement, shown: boolean) => {
      const errorId = el.dataset.error;
      if (!errorId) return;
      const ids = (el.getAttribute('aria-describedby') || '')
        .split(/\s+/)
        .filter((id) => id && id !== errorId);
      if (shown) ids.push(errorId);
      if (ids.length > 0) el.setAttribute('aria-describedby', ids.join(' '));
      else el.removeAttribute('aria-describedby');
    };

    const syncControl = (target: EventTarget | null, announce = false, forceCheck = false) => {
      if (!(
        target instanceof HTMLInputElement ||
        target instanceof HTMLSelectElement ||
        target instanceof HTMLTextAreaElement
      )) {
        return;
      }
      if (!target.classList.contains('naffs-form-control')) return;

      let invalid = false;
      if (supportsUserInvalid) {
        invalid = target.matches(':user-invalid') || (forceCheck && !target.validity.valid);
      } else {
        const st = dirtyState.get(target);
        if (forceCheck || (st?.interacted && st?.blurred)) {
          invalid = !target.validity.valid;
          target.classList.toggle('user-invalid-fallback', invalid);
        }
      }

      target.setAttribute('aria-invalid', invalid ? 'true' : 'false');
      linkError(target, invalid);

      if (invalid && announce && target.dataset.error) {
        const errNode = document.getElementById(target.dataset.error);
        if (errNode?.textContent) {
          window.clearTimeout(announceTimer);
          const text = errNode.textContent.trim();
          announceTimer = window.setTimeout(() => setLiveAnnouncement(text), 450);
        }
      }
    };

    // Initialize controls at aria-invalid="false" so empty required fields are not announced invalid on page load
    form.querySelectorAll('.naffs-form-control').forEach((el) => {
      el.setAttribute('aria-invalid', 'false');
    });

    const onBlur = (e: Event) => {
      if (e.target instanceof Element) {
        const st = dirtyState.get(e.target) ?? { interacted: false, blurred: false };
        st.blurred = true;
        dirtyState.set(e.target, st);
      }
      syncControl(e.target, true);
    };

    const onInput = (e: Event) => {
      if (e.target instanceof Element) {
        const st = dirtyState.get(e.target) ?? { interacted: false, blurred: false };
        st.interacted = true;
        dirtyState.set(e.target, st);
      }
      syncControl(e.target, false);
    };

    const onChange = (e: Event) => {
      if (e.target instanceof Element) {
        const st = dirtyState.get(e.target) ?? { interacted: false, blurred: false };
        st.interacted = true;
        st.blurred = true;
        dirtyState.set(e.target, st);
      }
      syncControl(e.target, true);
    };

    const onInvalid = (e: Event) => {
      if (e.target instanceof Element) {
        dirtyState.set(e.target, { interacted: true, blurred: true });
      }
      syncControl(e.target, false, true);
    };

    form.addEventListener('blur', onBlur, true);
    form.addEventListener('input', onInput);
    form.addEventListener('change', onChange, true);
    form.addEventListener('invalid', onInvalid, true);

    return () => {
      window.clearTimeout(announceTimer);
      form.removeEventListener('blur', onBlur, true);
      form.removeEventListener('input', onInput);
      form.removeEventListener('change', onChange, true);
      form.removeEventListener('invalid', onInvalid, true);
    };
  }, []);

  // Auto-verify when returning from live/test Paystack redirect callback (?verifyRef=...)
  useEffect(() => {
    if (!verifyRefParam) return;
    let cancelled = false;

    async function verifyReturn() {
      setVerifyingCallback(true);
      setErrorMessage(null);
      try {
        const res = await apiFetch<VerifyPaymentResponse>('/public/events/payments/verify', {
          method: 'POST',
          body: JSON.stringify({ reference: verifyRefParam }),
        });
        if (cancelled) return;

        if (res.status === 'confirmed' && res.ticketNumber && res.registrationCode) {
          router.replace(
            `/events/ticket/${encodeURIComponent(res.ticketNumber)}?code=${encodeURIComponent(res.registrationCode)}`,
          );
          return;
        }

        setErrorMessage(
          res.message ||
            'Payment has not been confirmed yet. If you were debited, try refreshing in a moment or contact secretariat.',
        );
      } catch (err) {
        if (!cancelled) {
          setErrorMessage(
            err instanceof ApiClientError
              ? err.message
              : 'Could not verify payment reference. Please try again.',
          );
        }
      } finally {
        if (!cancelled) setVerifyingCallback(false);
      }
    }

    void verifyReturn();
    return () => {
      cancelled = true;
    };
  }, [verifyRefParam, router]);

  // Open/close native <dialog> for simulated Paystack test checkout
  useEffect(() => {
    const dialog = simDialogRef.current;
    if (!dialog) return;

    if (simulatedSession && !dialog.open) {
      dialog.showModal();
    } else if (!simulatedSession && dialog.open) {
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
  }, [simulatedSession]);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setErrorMessage(null);

    if (!activeCategory) {
      setErrorMessage('Registration is not currently configured for this event.');
      return;
    }
    if (isSoldOut) {
      setErrorMessage('Registration for this event has reached capacity.');
      return;
    }
    if (!stateSlug) {
      setErrorMessage('Please select your State of institution or residence.');
      return;
    }
    if (!fellowshipName.trim() || fellowshipName.trim().length < 2) {
      setErrorMessage('Please enter your Fellowship or Campus name (e.g. FSF UNILAG).');
      return;
    }
    if (!consentAccepted) {
      setErrorMessage('Please accept the NDPA 2023 data consent notice to complete registration.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await apiFetch<RegistrationSuccessResponse>(
        `/public/events/${encodeURIComponent(event.slug)}/register`,
        {
          method: 'POST',
          body: JSON.stringify({
            categoryId: activeCategory.id,
            attendeeRole,
            fullName: fullName.trim(),
            email: email.trim().toLowerCase(),
            phone: phone.trim(),
            stateSlug,
            fellowshipName: fellowshipName.trim(),
            institutionId,
            paymentMethod: effectivePaymentMethod,
            manualPayment:
              effectivePaymentMethod === 'manual_transfer'
                ? {
                    bankName: manualBankName.trim(),
                    senderName: manualSenderName.trim(),
                    transferReference: manualTransferRef.trim(),
                  }
                : undefined,
            consentAccepted: true,
          }),
        },
      );

      // Path 1: Free -> Instant ticket pass redirect
      if (res.status === 'confirmed' && res.ticket?.ticketNumber) {
        router.push(
          `/events/ticket/${encodeURIComponent(res.ticket.ticketNumber)}?code=${encodeURIComponent(res.registrationCode)}`,
        );
        return;
      }

      // Path 2: Manual Bank Transfer -> Pending admin verification screen
      if (res.status === 'awaiting_verification') {
        setAwaitingManualResult({
          registrationCode: res.registrationCode,
          paymentReference: res.paymentReference,
          message:
            res.message ||
            'Your seat is reserved and your bank transfer details have been submitted for verification.',
        });
        return;
      }

      // Path 3a: Live / Test Paystack redirect URL
      if (res.authorizationUrl) {
        window.location.assign(res.authorizationUrl);
        return;
      }

      // Path 3b: Safe local dev/test Simulated Paystack Checkout
      if (res.simulatedCheckout) {
        setSimulatedSession({
          reference: res.paymentReference,
          registrationCode: res.registrationCode,
          amountKobo: res.amountKobo ?? activeCategory.priceKobo,
          email: email.trim().toLowerCase(),
        });
        return;
      }

      setErrorMessage('Unexpected checkout response. Please try again.');
    } catch (err) {
      setErrorMessage(
        err instanceof ApiClientError
          ? err.message
          : 'Could not complete registration. Please check your details and try again.',
      );
    } finally {
      setSubmitting(false);
    }
  }

  async function completeSimulatedCheckout(outcome: 'success' | 'failed') {
    if (!simulatedSession) return;
    setSimSubmitting(true);
    setErrorMessage(null);
    try {
      const res = await apiFetch<VerifyPaymentResponse>('/public/events/payments/verify', {
        method: 'POST',
        body: JSON.stringify({
          reference: simulatedSession.reference,
          simulatedOutcome: outcome,
        }),
      });

      setSimulatedSession(null);

      if (res.status === 'confirmed' && res.ticketNumber && res.registrationCode) {
        router.push(
          `/events/ticket/${encodeURIComponent(res.ticketNumber)}?code=${encodeURIComponent(res.registrationCode)}`,
        );
        return;
      }

      setErrorMessage(
        'Test payment was marked as failed and the seat hold was released. You can try registering again.',
      );
    } catch (err) {
      setSimulatedSession(null);
      setErrorMessage(
        err instanceof ApiClientError ? err.message : 'Test payment verification failed.',
      );
    } finally {
      setSimSubmitting(false);
    }
  }

  // Verifying callback loader
  if (verifyingCallback) {
    return (
      <div className="rounded-2xl border border-[var(--border-subtle)] bg-white p-10 text-center shadow-sm">
        <Loader2
          className="mx-auto h-8 w-8 animate-spin text-[var(--brand-navy)]"
          aria-hidden="true"
        />
        <h2 className="mt-4 font-serif text-2xl font-semibold text-[var(--brand-navy)]">
          Verifying your payment…
        </h2>
        <p className="mt-2 text-sm text-[var(--text-secondary)]">
          Confirming reference <strong className="font-mono">{verifyRefParam}</strong> and issuing
          your event identification pass.
        </p>
      </div>
    );
  }

  // Manual bank transfer submitted state
  if (awaitingManualResult) {
    return (
      <div className="space-y-6 rounded-2xl border border-emerald-300 bg-white p-7 shadow-sm sm:p-9">
        <div className="inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-100 text-emerald-900">
          <CheckCircle2 className="h-6 w-6" aria-hidden="true" />
        </div>
        <div className="space-y-2">
          <p className="text-xs font-bold uppercase tracking-[0.16em] text-emerald-800">
            Seat Reserved · Awaiting Verification
          </p>
          <h2 className="font-serif text-2xl font-semibold text-[var(--brand-navy)] sm:text-3xl">
            Bank transfer details submitted!
          </h2>
          <p className="text-sm leading-relaxed text-[var(--text-secondary)]">
            {awaitingManualResult.message}
          </p>
        </div>

        <dl className="grid gap-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-ivory)] p-4 sm:grid-cols-2">
          <div>
            <dt className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-secondary)]">
              Your Registration Code (Save This)
            </dt>
            <dd className="mt-1 font-mono text-lg font-extrabold text-[var(--brand-navy)]">
              {awaitingManualResult.registrationCode}
            </dd>
          </div>
          <div>
            <dt className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-secondary)]">
              Payment Tracking Reference
            </dt>
            <dd className="mt-1 font-mono text-sm font-semibold text-[var(--text-primary)]">
              {awaitingManualResult.paymentReference}
            </dd>
          </div>
        </dl>

        <div className="flex flex-wrap gap-3">
          <Link
            href={`/events/ticket?email=${encodeURIComponent(email.trim())}&code=${encodeURIComponent(awaitingManualResult.registrationCode)}`}
            className="inline-flex min-h-12 items-center gap-2 rounded-xl bg-[var(--brand-navy)] px-5 py-3 text-sm font-semibold text-white hover:bg-[var(--brand-navy-soft)]"
          >
            <Ticket className="h-4 w-4" aria-hidden="true" />
            <span>Check Ticket Status</span>
          </Link>
          <Link
            href={`/events/${event.slug}`}
            className="inline-flex min-h-12 items-center rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-ivory)] px-5 py-3 text-sm font-semibold text-[var(--brand-navy)] hover:bg-[var(--surface-muted)]"
          >
            Back to Event Page
          </Link>
        </div>
      </div>
    );
  }

  return (
    <>
      <div aria-live="polite" className="visually-hidden">
        {liveAnnouncement}
      </div>

      <form
        ref={formRef}
        onSubmit={handleSubmit}
        className="space-y-8 rounded-[1.5rem] border border-[var(--border-subtle)] bg-white p-6 shadow-[0_18px_48px_-26px_rgba(54,7,12,0.28)] sm:p-8"
      >
        {/* Registration Fee Summary */}
        {activeCategory ? (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-ivory)] px-4 py-3.5">
            <div>
              <p className="text-xs font-bold uppercase tracking-[0.12em] text-[var(--brand-amber)]">
                Registration Fee
              </p>
              <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
                {isFreeTier
                  ? 'Free admission for all registered participants.'
                  : 'Standard registration fee for all participants.'}
              </p>
            </div>
            <p className="text-xl font-extrabold text-[var(--brand-navy)]">
              {formatNaira(activeCategory.priceKobo)}
            </p>
          </div>
        ) : null}

        {/* STEP 1: Role Selection */}
        <fieldset className="space-y-3">
          <legend className="text-sm font-bold uppercase tracking-[0.12em] text-[var(--brand-amber)]">
            1. Attendee Role
          </legend>
          <p className="text-xs text-[var(--text-secondary)]">
            Your role determines your pass badge and ID prefix (e.g. STUD, ALUM, or VOL).
          </p>

          <div className="grid gap-3 sm:grid-cols-3">
            {AttendeeRoles.map((role) => {
              const selected = attendeeRole === role;
              return (
                <label
                  key={role}
                  className={`flex cursor-pointer items-center gap-3 rounded-xl border p-3.5 transition-colors ${
                    selected
                      ? 'border-[var(--brand-navy)] bg-[var(--brand-navy)] text-white shadow-sm'
                      : 'border-[var(--border-subtle)] bg-[var(--surface-ivory)] text-[var(--text-primary)] hover:border-[var(--brand-navy)]/50'
                  }`}
                >
                  <input
                    type="radio"
                    name="attendeeRole"
                    value={role}
                    checked={selected}
                    onChange={() => setAttendeeRole(role)}
                    className="h-4 w-4 accent-[var(--brand-amber-bright)]"
                  />
                  <span className="text-sm font-semibold">{ATTENDEE_ROLE_LABELS[role]}</span>
                </label>
              );
            })}
          </div>
        </fieldset>

        {/* STEP 2: Attendee Information */}
        <fieldset className="space-y-4 border-t border-[var(--border-subtle)] pt-6">
          <legend className="text-sm font-bold uppercase tracking-[0.12em] text-[var(--brand-amber)]">
            2. Attendee Details
          </legend>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label
                htmlFor="reg-fullname"
                className="block text-sm font-semibold text-[var(--brand-navy)]"
              >
                Full Name <span aria-hidden="true">*</span>
              </label>
              <span
                id="reg-fullname-hint"
                className="mt-0.5 block text-xs text-[var(--text-secondary)]"
              >
                Printed directly on your official identification pass (e.g. Oyelade, Pharez).
              </span>
              <input
                id="reg-fullname"
                name="fullName"
                type="text"
                required
                minLength={2}
                maxLength={120}
                autoComplete="name"
                aria-describedby="reg-fullname-hint"
                data-error="reg-fullname-err"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Surname, First Name"
                className="naffs-form-control mt-1.5 min-h-12 w-full rounded-xl border border-[#cbb8a4] bg-[#fbf8f3] px-3.5 py-2.5 text-base text-[var(--text-primary)] focus-visible:bg-white"
              />
              <p
                id="reg-fullname-err"
                className="naffs-field-error mt-1 text-xs font-medium text-red-700"
              >
                Error: Please enter your full name (at least 2 characters).
              </p>
            </div>

            <div>
              <label
                htmlFor="reg-email"
                className="block text-sm font-semibold text-[var(--brand-navy)]"
              >
                Email Address <span aria-hidden="true">*</span>
              </label>
              <span
                id="reg-email-hint"
                className="mt-0.5 block text-xs text-[var(--text-secondary)]"
              >
                Used to retrieve your pass anytime (format: you@example.com).
              </span>
              <input
                id="reg-email"
                name="email"
                type="email"
                required
                autoComplete="email"
                aria-describedby="reg-email-hint"
                data-error="reg-email-err"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="naffs-form-control mt-1.5 min-h-12 w-full rounded-xl border border-[#cbb8a4] bg-[#fbf8f3] px-3.5 py-2.5 text-base text-[var(--text-primary)] focus-visible:bg-white"
              />
              <p
                id="reg-email-err"
                className="naffs-field-error mt-1 text-xs font-medium text-red-700"
              >
                Error: Enter a valid email address in the format you@example.com.
              </p>
            </div>

            <div>
              <label
                htmlFor="reg-phone"
                className="block text-sm font-semibold text-[var(--brand-navy)]"
              >
                Phone / WhatsApp Number <span aria-hidden="true">*</span>
              </label>
              <span
                id="reg-phone-hint"
                className="mt-0.5 block text-xs text-[var(--text-secondary)]"
              >
                Include active Nigerian mobile number (e.g. 0803 123 4567).
              </span>
              <input
                id="reg-phone"
                name="phone"
                type="tel"
                required
                minLength={7}
                maxLength={30}
                autoComplete="tel"
                aria-describedby="reg-phone-hint"
                data-error="reg-phone-err"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="0803 123 4567"
                className="naffs-form-control mt-1.5 min-h-12 w-full rounded-xl border border-[#cbb8a4] bg-[#fbf8f3] px-3.5 py-2.5 text-base text-[var(--text-primary)] focus-visible:bg-white"
              />
              <p
                id="reg-phone-err"
                className="naffs-field-error mt-1 text-xs font-medium text-red-700"
              >
                Error: Enter a valid phone number (at least 7 digits).
              </p>
            </div>

            <div>
              <label
                htmlFor="reg-state"
                className="block text-sm font-semibold text-[var(--brand-navy)]"
              >
                State / Region <span aria-hidden="true">*</span>
              </label>
              <span
                id="reg-state-hint"
                className="mt-0.5 block text-xs text-[var(--text-secondary)]"
              >
                Select your state to filter campuses automatically.
              </span>
              <select
                id="reg-state"
                name="stateSlug"
                required
                aria-describedby="reg-state-hint"
                data-error="reg-state-err"
                value={stateSlug}
                onChange={(e) => setStateSlug(e.target.value)}
                className="naffs-form-control mt-1.5 min-h-12 w-full rounded-xl border border-[#cbb8a4] bg-[#fbf8f3] px-3.5 py-2.5 text-base text-[var(--text-primary)] focus-visible:bg-white"
              >
                <option value="">Select state…</option>
                {NIGERIAN_STATES.map((st) => (
                  <option key={st.slug} value={st.slug}>
                    {st.name}
                  </option>
                ))}
              </select>
              <p
                id="reg-state-err"
                className="naffs-field-error mt-1 text-xs font-medium text-red-700"
              >
                Error: Please select a state or FCT.
              </p>
            </div>

            <div>
              <InstitutionCombobox
                id="reg-fellowship"
                name="fellowshipName"
                label="Fellowship / Campus *"
                institutions={institutions}
                selectedStateSlug={stateSlug}
                selectedStateName={selectedStateName}
                value={fellowshipName}
                onChange={(val) => {
                  setFellowshipName(val);
                  setInstitutionId(undefined);
                }}
                onSelectInstitution={(inst) => {
                  const abbr = inst.abbreviation?.trim();
                  setFellowshipName(`FSF ${abbr || inst.name}`);
                  setInstitutionId(inst.id);
                  if (inst.stateSlug) setStateSlug(inst.stateSlug);
                }}
                onAutoFillState={(inst) => {
                  if (!stateSlug && inst.stateSlug) setStateSlug(inst.stateSlug);
                  setInstitutionId(inst.id);
                }}
                placeholder="Select campus or type (e.g. FSF LAUTECH)"
              />
            </div>
          </div>
        </fieldset>

        {/* STEP 3: Payment */}
        <fieldset className="space-y-4 border-t border-[var(--border-subtle)] pt-6">
          <legend className="text-sm font-bold uppercase tracking-[0.12em] text-[var(--brand-amber)]">
            3. Payment &amp; Pass Issuance
          </legend>

          {isFreeTier ? (
            <div className="flex items-start gap-3 rounded-xl border border-emerald-200 bg-emerald-50/70 p-4 text-sm text-emerald-950">
              <ShieldCheck
                className="mt-0.5 h-5 w-5 shrink-0 text-emerald-800"
                aria-hidden="true"
              />
              <div>
                <p className="font-bold">Free Registration — Instant Pass</p>
                <p className="mt-0.5 text-xs">
                  No payment is required. Submitting this form will immediately generate your
                  official NaFFS Identification Pass.
                </p>
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="grid gap-3 sm:grid-cols-2">
                <label
                  className={`flex cursor-pointer items-start gap-3 rounded-xl border p-4 transition-colors ${
                    effectivePaymentMethod === 'paystack'
                      ? 'border-[var(--brand-navy)] bg-[#fdf9f2] ring-1 ring-[var(--brand-navy)]'
                      : 'border-[var(--border-subtle)] bg-white hover:border-[var(--brand-navy)]/40'
                  }`}
                >
                  <input
                    type="radio"
                    name="paymentMethod"
                    value="paystack"
                    checked={effectivePaymentMethod === 'paystack'}
                    onChange={() => setPreferredPaidMethod('paystack')}
                    className="mt-1 h-4 w-4 accent-[var(--brand-navy)]"
                  />
                  <div>
                    <p className="flex items-center gap-1.5 text-sm font-bold text-[var(--brand-navy)]">
                      <CreditCard
                        className="h-4 w-4 text-[var(--brand-amber)]"
                        aria-hidden="true"
                      />
                      <span>Paystack Online (Test Mode)</span>
                    </p>
                    <p className="mt-1 text-xs text-[var(--text-secondary)]">
                      Card, USSD, or Transfer. Instant automated QR ticket upon confirmation.
                    </p>
                  </div>
                </label>

                {event.allowManualTransfer ? (
                  <label
                    className={`flex cursor-pointer items-start gap-3 rounded-xl border p-4 transition-colors ${
                      effectivePaymentMethod === 'manual_transfer'
                        ? 'border-[var(--brand-navy)] bg-[#fdf9f2] ring-1 ring-[var(--brand-navy)]'
                        : 'border-[var(--border-subtle)] bg-white hover:border-[var(--brand-navy)]/40'
                    }`}
                  >
                    <input
                      type="radio"
                      name="paymentMethod"
                      value="manual_transfer"
                      checked={effectivePaymentMethod === 'manual_transfer'}
                      onChange={() => setPreferredPaidMethod('manual_transfer')}
                      className="mt-1 h-4 w-4 accent-[var(--brand-navy)]"
                    />
                    <div>
                      <p className="flex items-center gap-1.5 text-sm font-bold text-[var(--brand-navy)]">
                        <Building2
                          className="h-4 w-4 text-[var(--brand-amber)]"
                          aria-hidden="true"
                        />
                        <span>Manual Bank Transfer</span>
                      </p>
                      <p className="mt-1 text-xs text-[var(--text-secondary)]">
                        Transfer to the NaFFS account and enter your reference for admin approval.
                      </p>
                    </div>
                  </label>
                ) : null}
              </div>

              {effectivePaymentMethod === 'manual_transfer' ? (
                <div className="space-y-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-ivory)] p-4 sm:p-5">
                  {event.bankDetails ? (
                    <div className="rounded-xl border border-[var(--brand-navy)]/15 bg-white p-4">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="text-xs font-bold uppercase tracking-wider text-[var(--brand-amber)]">
                          Transfer {formatNaira(activeCategory?.priceKobo ?? 0)} To
                        </p>
                        <button
                          type="button"
                          onClick={() => {
                            void navigator.clipboard
                              ?.writeText(event.bankDetails?.accountNumber ?? '')
                              .then(() => {
                                setCopiedAccount(true);
                                window.setTimeout(() => setCopiedAccount(false), 2000);
                              });
                          }}
                          className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-ivory)] px-2.5 py-1 text-xs font-semibold text-[var(--brand-navy)] hover:bg-[var(--surface-muted)]"
                        >
                          {copiedAccount ? (
                            <>
                              <Check className="h-3.5 w-3.5 text-emerald-700" aria-hidden="true" />
                              Copied
                            </>
                          ) : (
                            <>
                              <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                              Copy Account No.
                            </>
                          )}
                        </button>
                      </div>
                      <dl className="mt-3 grid gap-2 text-sm sm:grid-cols-3">
                        <div>
                          <dt className="text-[11px] font-semibold text-[var(--text-secondary)]">
                            Bank
                          </dt>
                          <dd className="font-bold text-[var(--brand-navy)]">
                            {event.bankDetails.bankName}
                          </dd>
                        </div>
                        <div>
                          <dt className="text-[11px] font-semibold text-[var(--text-secondary)]">
                            Account Number
                          </dt>
                          <dd className="font-mono text-base font-extrabold text-[var(--brand-navy)]">
                            {event.bankDetails.accountNumber}
                          </dd>
                        </div>
                        <div>
                          <dt className="text-[11px] font-semibold text-[var(--text-secondary)]">
                            Account Name
                          </dt>
                          <dd className="font-semibold text-[var(--text-primary)]">
                            {event.bankDetails.accountName}
                          </dd>
                        </div>
                      </dl>
                      {event.bankDetails.instructions ? (
                        <p className="mt-2.5 text-xs text-[var(--text-secondary)]">
                          {event.bankDetails.instructions}
                        </p>
                      ) : null}
                    </div>
                  ) : null}

                  <div className="grid gap-3 sm:grid-cols-3">
                    <div>
                      <label
                        htmlFor="manual-bank"
                        className="block text-xs font-semibold text-[var(--brand-navy)]"
                      >
                        Your Bank Name *
                      </label>
                      <input
                        id="manual-bank"
                        type="text"
                        required
                        minLength={2}
                        data-error="manual-bank-err"
                        value={manualBankName}
                        onChange={(e) => setManualBankName(e.target.value)}
                        placeholder="e.g. GTBank, OPay, Kuda"
                        className="naffs-form-control mt-1 min-h-11 w-full rounded-lg border border-[#cbb8a4] bg-white px-3 text-sm"
                      />
                      <p
                        id="manual-bank-err"
                        className="naffs-field-error mt-1 text-xs text-red-700"
                      >
                        Error: Enter the bank you transferred from.
                      </p>
                    </div>
                    <div>
                      <label
                        htmlFor="manual-sender"
                        className="block text-xs font-semibold text-[var(--brand-navy)]"
                      >
                        Sender Account Name *
                      </label>
                      <input
                        id="manual-sender"
                        type="text"
                        required
                        minLength={2}
                        data-error="manual-sender-err"
                        value={manualSenderName}
                        onChange={(e) => setManualSenderName(e.target.value)}
                        placeholder="Name on bank receipt"
                        className="naffs-form-control mt-1 min-h-11 w-full rounded-lg border border-[#cbb8a4] bg-white px-3 text-sm"
                      />
                      <p
                        id="manual-sender-err"
                        className="naffs-field-error mt-1 text-xs text-red-700"
                      >
                        Error: Enter the sender name shown on the transfer.
                      </p>
                    </div>
                    <div>
                      <label
                        htmlFor="manual-ref"
                        className="block text-xs font-semibold text-[var(--brand-navy)]"
                      >
                        Transfer Reference / Session ID *
                      </label>
                      <input
                        id="manual-ref"
                        type="text"
                        required
                        minLength={4}
                        data-error="manual-ref-err"
                        value={manualTransferRef}
                        onChange={(e) => setManualTransferRef(e.target.value)}
                        placeholder="NIP / Transaction Ref"
                        className="naffs-form-control mt-1 min-h-11 w-full rounded-lg border border-[#cbb8a4] bg-white px-3 font-mono text-sm"
                      />
                      <p
                        id="manual-ref-err"
                        className="naffs-field-error mt-1 text-xs text-red-700"
                      >
                        Error: Enter at least 4 characters of your transfer reference.
                      </p>
                    </div>
                  </div>
                </div>
              ) : null}
            </div>
          )}
        </fieldset>

        {/* STEP 5: NDPA Consent & Submit */}
        <div className="space-y-4 border-t border-[var(--border-subtle)] pt-6">
          <label className="flex cursor-pointer items-start gap-3 text-xs leading-relaxed text-[var(--text-secondary)]">
            <input
              type="checkbox"
              required
              checked={consentAccepted}
              onChange={(e) => setConsentAccepted(e.target.checked)}
              className="mt-0.5 h-4 w-4 shrink-0 accent-[var(--brand-navy)]"
            />
            <span>
              I consent to the National Fellowship of Foursquare Students (NaFFS) collecting my
              registration details solely for event accreditation, camp coordination, and pass
              verification.
            </span>
          </label>

          <button
            type="submit"
            disabled={submitting || !activeCategory || isSoldOut}
            className="naffs-interactive-btn inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-[var(--brand-navy)] px-6 py-3.5 text-sm font-bold text-white hover:bg-[var(--brand-navy-soft)] disabled:cursor-not-allowed disabled:opacity-50"
          >
            {submitting ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                <span>Processing Registration…</span>
              </>
            ) : isFreeTier ? (
              <>
                <span>Complete Free Registration &amp; Get Event Pass</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </>
            ) : effectivePaymentMethod === 'manual_transfer' ? (
              <>
                <span>Submit Bank Transfer &amp; Complete Registration</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </>
            ) : (
              <>
                <span>Pay {formatNaira(activeCategory?.priceKobo ?? 0)} via Paystack</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </>
            )}
          </button>

          {errorMessage ? (
            <div
              role="alert"
              className="flex items-start gap-3 rounded-xl border border-red-300 bg-red-50 px-4 py-3.5 text-sm font-medium text-red-900"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{errorMessage}</span>
            </div>
          ) : null}
        </div>
      </form>

      {/* Safe Local Paystack Test Mode Simulator Dialog */}
      <dialog
        ref={simDialogRef}
        aria-labelledby={simTitleId}
        onClose={() => setSimulatedSession(null)}
        {...({ closedby: 'any' } as Record<string, string>)}
        className="event-popup-dialog m-auto w-[min(92vw,28rem)] overflow-hidden rounded-2xl border border-[var(--border-subtle)] bg-white p-0 text-[var(--text-primary)] shadow-2xl"
      >
        {simulatedSession ? (
          <div className="p-6">
            <div className="flex items-start justify-between gap-3">
              <div>
                <span className="inline-flex rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider text-amber-900">
                  Paystack Test Mode Simulator
                </span>
                <h2 id={simTitleId} className="mt-2 text-lg font-bold text-[var(--brand-navy)]">
                  Complete Test Payment
                </h2>
              </div>
              <button
                type="button"
                onClick={() => simDialogRef.current?.close()}
                aria-label="Close test payment simulator"
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:bg-[var(--surface-muted)]"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <p className="mt-2 text-xs leading-relaxed text-[var(--text-secondary)]">
              No live <code>PAYSTACK_SECRET_KEY</code> is configured in this environment, so you can
              simulate a test checkout outcome below to verify ticket generation end-to-end.
            </p>

            <dl className="mt-4 space-y-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-ivory)] p-3.5 text-xs">
              <div className="flex justify-between gap-2">
                <dt className="text-[var(--text-secondary)]">Amount</dt>
                <dd className="text-sm font-extrabold text-[var(--brand-navy)]">
                  {formatNaira(simulatedSession.amountKobo)}
                </dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-[var(--text-secondary)]">Attendee Email</dt>
                <dd className="font-medium">{simulatedSession.email}</dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-[var(--text-secondary)]">Reference</dt>
                <dd className="font-mono font-semibold">{simulatedSession.reference}</dd>
              </div>
            </dl>

            <div className="mt-5 flex flex-col gap-2.5">
              <button
                type="button"
                disabled={simSubmitting}
                onClick={() => completeSimulatedCheckout('success')}
                className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-emerald-800 px-4 py-2.5 text-sm font-bold text-white hover:bg-emerald-900 disabled:opacity-50"
              >
                {simSubmitting ? (
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                ) : (
                  <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                )}
                <span>Simulate Successful Payment</span>
              </button>

              <button
                type="button"
                disabled={simSubmitting}
                onClick={() => completeSimulatedCheckout('failed')}
                className="inline-flex min-h-11 w-full items-center justify-center rounded-xl border border-red-300 bg-red-50 px-4 py-2.5 text-sm font-semibold text-red-900 hover:bg-red-100 disabled:opacity-50"
              >
                Simulate Failed Payment (Release Seat)
              </button>
            </div>
          </div>
        ) : null}
      </dialog>
    </>
  );
}
