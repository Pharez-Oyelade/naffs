'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  Bell,
  BellOff,
  CalendarDays,
  CheckCircle2,
  Download,
  ExternalLink,
  Pencil,
  Play,
  Plus,
  QrCode,
  RefreshCw,
  Search,
  Square,
  Ticket,
  Undo2,
  Users,
  XCircle,
} from 'lucide-react';
import Link from 'next/link';
import { useEffect, useId, useMemo, useRef, useState, type FormEvent } from 'react';
import {
  ATTENDEE_ROLE_LABELS,
  AttendeeRoles,
  EVENT_TYPE_LABELS,
  EventStatuses,
  EventTypes,
  hasPermission,
  type AttendeeRole,
  type CheckInAttendanceReport,
  type CloudinaryAsset,
  type EventStatus,
  type EventType,
} from '@naffs/shared';
import type { AuthMeUser } from '@/components/admin/AdminShell';
import { CloudinaryImageField } from '@/components/admin/CloudinaryImageField';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  addDaysToIso,
  compareIsoDates,
  getTodayPlainDateIso,
  plainDateToUtcIso,
} from '@/components/ui/calendar';
import { Card, CardDescription, CardTitle } from '@/components/ui/card';
import { DateRangePicker } from '@/components/ui/date-range-picker';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { ApiClientError, apiFetch } from '@/lib/api';

interface AdminTicketCategory {
  id: string;
  name: string;
  description?: string | null;
  priceKobo: number;
  capacity: number | null;
  sold: number;
  remaining: number | null;
  allowedRoles: AttendeeRole[];
}

interface AdminEventBankDetails {
  bankName: string;
  accountName: string;
  accountNumber: string;
  instructions?: string;
}

interface AdminEventItem {
  id: string;
  slug: string;
  shortCode: string;
  title: string;
  theme?: string | null;
  type: EventType;
  startDate: string;
  endDate: string;
  validDateRange: string;
  venue: string;
  overview?: string | null;
  accommodationInfo?: string | null;
  travelInfo?: string | null;
  coverImage?: CloudinaryAsset | null;
  ticketCategories: AdminTicketCategory[];
  status: EventStatus;
  registrationOpen: boolean;
  popupEnabled: boolean;
  popupDelaySeconds: number;
  allowManualTransfer: boolean;
  bankDetails?: AdminEventBankDetails | null;
  stats: {
    confirmed: number;
    awaitingVerification: number;
    totalActive: number;
  };
}

interface AdminRegistrationRow {
  _id: string;
  registrationCode: string;
  attendeeRole: AttendeeRole;
  categoryId: string;
  categoryName: string;
  fullName: string;
  email: string;
  phone: string;
  stateName: string;
  fellowshipName: string;
  amountKobo: number;
  paymentMethod: 'free' | 'paystack' | 'manual_transfer';
  status: 'confirmed' | 'awaiting_verification' | 'pending_payment' | 'cancelled' | 'expired';
  createdAt: string;
  paymentId?: {
    _id: string;
    provider: string;
    mode: string;
    reference: string;
    amountKobo: number;
    status: string;
    manualProof?: {
      bankName?: string;
      senderName?: string;
      transferReference?: string;
      submittedAt?: string;
    } | null;
    verifiedBy?: string | null;
    verifiedAt?: string | null;
  } | null;
  ticketId?: {
    _id: string;
    ticketNumber: string;
    status: string;
    issuedAt: string;
  } | null;
}

function formatNaira(kobo: number): string {
  if (!kobo) return 'Free';
  return `₦${(kobo / 100).toLocaleString('en-NG', { maximumFractionDigits: 0 })}`;
}

function toDateInputValue(iso: string | undefined): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toISOString().slice(0, 10);
}

function slugify(value: string): string {
  return value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .slice(0, 90);
}

async function revalidateEventsCache(slug?: string) {
  const paths = ['/', '/events'];
  if (slug) paths.push(`/events/${slug}`);
  await fetch('/api/revalidate', {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ tags: ['public-events'], paths }),
  }).catch(() => {});
}

function statusBadgeTone(status: string): 'success' | 'warning' | 'danger' | 'neutral' | 'navy' {
  switch (status) {
    case 'published':
    case 'confirmed':
    case 'succeeded':
      return 'success';
    case 'awaiting_verification':
    case 'pending_payment':
    case 'pending':
    case 'draft':
      return 'warning';
    case 'cancelled':
    case 'rejected':
    case 'failed':
    case 'closed':
      return 'danger';
    default:
      return 'neutral';
  }
}

function EventEditorModal({
  editing,
  onClose,
  onSaved,
}: {
  editing: AdminEventItem | null;
  onClose: () => void;
  onSaved: (message: string, slug: string) => void;
}) {
  const isEdit = Boolean(editing);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const headingId = useId();

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (!dialog.open) {
      dialog.showModal();
    }
  }, []);

  const [title, setTitle] = useState(editing?.title ?? '');
  const [slug, setSlug] = useState(editing?.slug ?? '');
  const [slugTouched, setSlugTouched] = useState(isEdit);
  const [shortCode, setShortCode] = useState(editing?.shortCode ?? '');
  const [theme, setTheme] = useState(editing?.theme ?? '');
  const [type, setType] = useState<EventType>(editing?.type ?? 'leadership_summit');
  const [startDate, setStartDate] = useState(
    () =>
      toDateInputValue(editing?.startDate) || addDaysToIso(getTodayPlainDateIso(), 14),
  );
  const [endDate, setEndDate] = useState(
    () =>
      toDateInputValue(editing?.endDate) || addDaysToIso(getTodayPlainDateIso(), 17),
  );
  const [venue, setVenue] = useState(editing?.venue ?? 'Foursquare Camp, Ajebo, Ogun State');
  const [overview, setOverview] = useState(editing?.overview ?? '');
  const [accommodationInfo, setAccommodationInfo] = useState(editing?.accommodationInfo ?? '');
  const [travelInfo, setTravelInfo] = useState(editing?.travelInfo ?? '');
  const [coverImage, setCoverImage] = useState<CloudinaryAsset | undefined>(
    editing?.coverImage ?? undefined,
  );
  const [status, setStatus] = useState<EventStatus>(editing?.status ?? 'published');
  const [registrationOpen, setRegistrationOpen] = useState<boolean>(
    editing?.registrationOpen ?? true,
  );
  const [popupEnabled, setPopupEnabled] = useState<boolean>(editing?.popupEnabled ?? false);
  const [popupDelaySeconds, setPopupDelaySeconds] = useState<string>(
    String(editing?.popupDelaySeconds ?? 5),
  );
  const [allowManualTransfer, setAllowManualTransfer] = useState<boolean>(
    editing?.allowManualTransfer ?? true,
  );
  const [bankName, setBankName] = useState(editing?.bankDetails?.bankName ?? '');
  const [accountName, setAccountName] = useState(editing?.bankDetails?.accountName ?? '');
  const [accountNumber, setAccountNumber] = useState(editing?.bankDetails?.accountNumber ?? '');
  const [bankInstructions, setBankInstructions] = useState(
    editing?.bankDetails?.instructions ?? 'Use your Full Name or Email as narration.',
  );

  const initialFeeNaira =
    editing && editing.ticketCategories.length > 0
      ? Math.round((editing.ticketCategories[0]!.priceKobo ?? 0) / 100)
      : 0;
  const [isFree, setIsFree] = useState<boolean>(initialFeeNaira === 0);
  const [feeNaira, setFeeNaira] = useState<string>(
    initialFeeNaira > 0 ? String(initialFeeNaira) : '',
  );

  const [formError, setFormError] = useState<string | null>(null);

  const saveMutation = useMutation({
    mutationFn: async () => {
      const priceKobo = isFree ? 0 : Math.max(0, Math.round((Number(feeNaira) || 0) * 100));
      const primaryCategory = editing?.ticketCategories[0];
      const parsedCategories = [
        {
          id: primaryCategory?.id || 'general-registration',
          name: 'General Registration',
          description: undefined,
          priceKobo,
          capacity: null,
          allowedRoles: [],
          allowsDelegation: false,
        },
      ];

      const hasBankInfo =
        !isFree &&
        allowManualTransfer &&
        bankName.trim().length >= 2 &&
        accountName.trim().length >= 2 &&
        accountNumber.trim().length >= 6;

      const payload = {
        title: title.trim(),
        slug: slug.trim().toLowerCase(),
        shortCode: shortCode.trim().toUpperCase(),
        theme: theme.trim() || undefined,
        type,
        startDate: plainDateToUtcIso(startDate, 8),
        endDate: plainDateToUtcIso(endDate, 18),
        venue: venue.trim(),
        overview: overview.trim() || undefined,
        accommodationInfo: accommodationInfo.trim() || undefined,
        travelInfo: travelInfo.trim() || undefined,
        coverImage: coverImage?.publicId ? coverImage : isEdit ? null : undefined,
        ticketCategories: parsedCategories,
        status,
        registrationOpen,
        popupEnabled: registrationOpen ? popupEnabled : false,
        popupDelaySeconds: Math.min(30, Math.max(2, Number(popupDelaySeconds) || 5)),
        allowManualTransfer: isFree ? false : allowManualTransfer,
        bankDetails: hasBankInfo
          ? {
              bankName: bankName.trim(),
              accountName: accountName.trim(),
              accountNumber: accountNumber.trim(),
              instructions: bankInstructions.trim() || undefined,
            }
          : isEdit
            ? null
            : undefined,
      };

      if (isEdit && editing) {
        return apiFetch<{ event: AdminEventItem }>(`/admin/events/${editing.id}`, {
          method: 'PATCH',
          body: JSON.stringify(payload),
        });
      }

      return apiFetch<{ event: AdminEventItem }>('/admin/events', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
    },
    onSuccess: async (res) => {
      await revalidateEventsCache(res.event.slug);
      onSaved(
        isEdit ? `Updated "${res.event.title}".` : `Created "${res.event.title}".`,
        res.event.slug,
      );
    },
    onError: (err) => {
      setFormError(
        err instanceof ApiClientError ? err.message : 'Could not save event. Check all fields.',
      );
    },
  });

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setFormError(null);
    if (!startDate || !endDate) {
      setFormError('Please select an event date range.');
      return;
    }
    if (compareIsoDates(endDate, startDate) < 0) {
      setFormError('End date must be on or after the start date.');
      return;
    }
    if (!isFree && (!feeNaira || Number(feeNaira) <= 0)) {
      setFormError('Enter a registration fee above ₦0, or select Free Event.');
      return;
    }
    saveMutation.mutate();
  }

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={headingId}
      onClose={() => {
        if (dialogRef.current) {
          dialogRef.current.returnValue = '';
        }
        onClose();
      }}
      className="m-auto max-h-[92vh] w-[min(94vw,56rem)] overflow-hidden rounded-2xl border border-[var(--border-subtle)] bg-white p-0 text-[var(--text-primary)] shadow-2xl [&[open]]:flex [&[open]]:flex-col backdrop:bg-[#220307]/65 backdrop:backdrop-blur-xs"
    >
      <header className="flex shrink-0 items-center justify-between border-b border-[var(--border-subtle)] bg-[var(--surface-ivory)] px-6 py-4">
        <div>
          <h1 id={headingId} className="text-lg font-bold text-[var(--brand-navy)]">
            {isEdit ? `Edit Event — ${editing?.title}` : 'Create New Event'}
          </h1>
          <p className="text-xs text-[var(--text-secondary)]">
            Configure event dates, registration fee, registration status, homepage popup, and cover
            artwork.
          </p>
        </div>
        <button
          type="button"
          onClick={() => dialogRef.current?.close()}
          className="rounded-lg border border-[var(--border-subtle)] bg-white px-3 py-1.5 text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--surface-muted)]"
        >
          Close
        </button>
      </header>

      <form
        onSubmit={handleSubmit}
        className="flex-1 space-y-6 overflow-y-auto overscroll-contain px-6 py-5"
      >
          {formError ? (
            <div
              role="alert"
              className="rounded-xl border border-red-300 bg-red-50 px-4 py-3 text-sm font-medium text-red-900"
            >
              {formError}
            </div>
          ) : null}

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <Label htmlFor="ev-title">Event Title</Label>
              <Input
                id="ev-title"
                required
                value={title}
                onChange={(e) => {
                  const val = e.target.value;
                  setTitle(val);
                  if (!slugTouched) setSlug(slugify(val));
                }}
                placeholder="e.g. NaFFS National Leadership Summit 2026"
                className="mt-1"
              />
            </div>

            <div>
              <Label htmlFor="ev-slug">URL Slug</Label>
              <Input
                id="ev-slug"
                required
                value={slug}
                onChange={(e) => {
                  setSlugTouched(true);
                  setSlug(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ''));
                }}
                placeholder="leadership-summit-2026"
                className="mt-1 font-mono text-sm"
              />
            </div>

            <div>
              <Label htmlFor="ev-shortcode">Pass Short Code (shown on ID Ticket)</Label>
              <Input
                id="ev-shortcode"
                required
                maxLength={16}
                value={shortCode}
                onChange={(e) => setShortCode(e.target.value.toUpperCase())}
                placeholder="e.g. LS 2026 or GSC 2026"
                className="mt-1 font-mono text-sm uppercase"
              />
            </div>

            <div>
              <Label htmlFor="ev-type">Event Type</Label>
              <select
                id="ev-type"
                value={type}
                onChange={(e) => setType(e.target.value as EventType)}
                className="mt-1 min-h-12 w-full rounded-lg border border-slate-500 bg-white px-3 text-base text-[var(--text-primary)]"
              >
                {EventTypes.map((t) => (
                  <option key={t} value={t}>
                    {EVENT_TYPE_LABELS[t]}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <Label htmlFor="ev-theme">Theme (optional)</Label>
              <Input
                id="ev-theme"
                value={theme}
                onChange={(e) => setTheme(e.target.value)}
                placeholder="e.g. Equipped for Every Good Work"
                className="mt-1"
              />
            </div>

            <div className="sm:col-span-2">
              <Label htmlFor="ev-date-range">Event Date Range</Label>
              <DateRangePicker
                id="ev-date-range"
                startDate={startDate}
                endDate={endDate}
                onChange={({ startDate: nextStart, endDate: nextEnd }) => {
                  setStartDate(nextStart);
                  setEndDate(nextEnd);
                }}
                placeholder="Select event start and end dates"
                className="mt-1"
              />
            </div>

            <div className="sm:col-span-2">
              <Label htmlFor="ev-venue">Venue</Label>
              <Input
                id="ev-venue"
                required
                value={venue}
                onChange={(e) => setVenue(e.target.value)}
                placeholder="Foursquare Camp, Ajebo, Ogun State"
                className="mt-1"
              />
            </div>

            <div className="sm:col-span-2">
              <Label htmlFor="ev-overview">Event Overview</Label>
              <textarea
                id="ev-overview"
                rows={3}
                value={overview}
                onChange={(e) => setOverview(e.target.value)}
                placeholder="Describe what delegates should expect, who should attend, and key highlights."
                className="mt-1 w-full rounded-lg border border-slate-500 bg-white p-3 text-sm text-[var(--text-primary)]"
              />
            </div>

            <div>
              <Label htmlFor="ev-accom">Accommodation Notes (optional)</Label>
              <textarea
                id="ev-accom"
                rows={2}
                value={accommodationInfo}
                onChange={(e) => setAccommodationInfo(e.target.value)}
                placeholder="Hostel & camp lodging info"
                className="mt-1 w-full rounded-lg border border-slate-500 bg-white p-2.5 text-sm text-[var(--text-primary)]"
              />
            </div>

            <div>
              <Label htmlFor="ev-travel">Travel / Arrival Notes (optional)</Label>
              <textarea
                id="ev-travel"
                rows={2}
                value={travelInfo}
                onChange={(e) => setTravelInfo(e.target.value)}
                placeholder="Check-in time, shuttle pickup, directions"
                className="mt-1 w-full rounded-lg border border-slate-500 bg-white p-2.5 text-sm text-[var(--text-primary)]"
              />
            </div>
          </div>

          {/* Publishing, Registration & Homepage Popup */}
          <fieldset className="space-y-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-ivory)] p-4">
            <legend className="px-1 text-sm font-bold text-[var(--brand-navy)]">
              Visibility, Registration &amp; Homepage Popup
            </legend>

            <div className="grid gap-4 sm:grid-cols-3">
              <div>
                <Label htmlFor="ev-status">Event Status</Label>
                <select
                  id="ev-status"
                  value={status}
                  onChange={(e) => setStatus(e.target.value as EventStatus)}
                  className="mt-1 min-h-11 w-full rounded-lg border border-slate-500 bg-white px-3 text-sm text-[var(--text-primary)]"
                >
                  {EventStatuses.map((st) => (
                    <option key={st} value={st}>
                      {st.charAt(0).toUpperCase() + st.slice(1)}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <Label htmlFor="ev-delay">Popup Delay (seconds)</Label>
                <Input
                  id="ev-delay"
                  type="number"
                  min={2}
                  max={30}
                  value={popupDelaySeconds}
                  onChange={(e) => setPopupDelaySeconds(e.target.value)}
                  className="mt-1"
                />
              </div>

              <div className="flex flex-col justify-center gap-2 pt-4">
                <label className="inline-flex cursor-pointer items-center gap-2 text-sm font-semibold text-[var(--brand-navy)]">
                  <input
                    type="checkbox"
                    checked={registrationOpen}
                    onChange={(e) => setRegistrationOpen(e.target.checked)}
                    className="h-4 w-4 accent-[var(--brand-navy)]"
                  />
                  <span>Registration Open</span>
                </label>

                <label className="inline-flex cursor-pointer items-center gap-2 text-sm font-semibold text-[var(--brand-navy)]">
                  <input
                    type="checkbox"
                    checked={popupEnabled}
                    disabled={!registrationOpen}
                    onChange={(e) => setPopupEnabled(e.target.checked)}
                    className="h-4 w-4 accent-[var(--brand-navy)] disabled:opacity-40"
                  />
                  <span>Show Timed Homepage Popup</span>
                </label>
              </div>
            </div>
          </fieldset>

          {/* Registration Fee */}
          <fieldset className="space-y-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-ivory)] p-4">
            <legend className="px-1 text-sm font-bold text-[var(--brand-navy)]">
              Registration Fee
            </legend>

            <div className="grid gap-3 sm:grid-cols-2">
              <label
                className={`flex cursor-pointer items-center gap-3 rounded-xl border p-3.5 transition-colors ${
                  isFree
                    ? 'border-[var(--brand-navy)] bg-white ring-1 ring-[var(--brand-navy)]'
                    : 'border-[var(--border-subtle)] bg-white/60 hover:border-[var(--brand-navy)]/40'
                }`}
              >
                <input
                  type="radio"
                  name="registrationFeeMode"
                  checked={isFree}
                  onChange={() => setIsFree(true)}
                  className="h-4 w-4 accent-[var(--brand-navy)]"
                />
                <div>
                  <p className="text-sm font-bold text-[var(--brand-navy)]">Free Event</p>
                  <p className="text-xs text-[var(--text-secondary)]">
                    No registration fee required (₦0).
                  </p>
                </div>
              </label>

              <label
                className={`flex cursor-pointer items-center gap-3 rounded-xl border p-3.5 transition-colors ${
                  !isFree
                    ? 'border-[var(--brand-navy)] bg-white ring-1 ring-[var(--brand-navy)]'
                    : 'border-[var(--border-subtle)] bg-white/60 hover:border-[var(--brand-navy)]/40'
                }`}
              >
                <input
                  type="radio"
                  name="registrationFeeMode"
                  checked={!isFree}
                  onChange={() => setIsFree(false)}
                  className="h-4 w-4 accent-[var(--brand-navy)]"
                />
                <div>
                  <p className="text-sm font-bold text-[var(--brand-navy)]">Paid Registration</p>
                  <p className="text-xs text-[var(--text-secondary)]">
                    Universal registration amount for all attendees.
                  </p>
                </div>
              </label>
            </div>

            {!isFree ? (
              <div className="max-w-xs">
                <Label htmlFor="ev-fee-naira">Registration Amount (₦ Naira)</Label>
                <Input
                  id="ev-fee-naira"
                  type="number"
                  min={1}
                  required
                  value={feeNaira}
                  onChange={(e) => setFeeNaira(e.target.value)}
                  placeholder="e.g. 5000"
                  className="mt-1 bg-white"
                />
              </div>
            ) : null}
          </fieldset>

          {/* Manual Bank Transfer Settings (shown for paid events) */}
          {!isFree ? (
            <fieldset className="space-y-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-ivory)] p-4">
              <legend className="px-1 text-sm font-bold text-[var(--brand-navy)]">
                Manual Bank Transfer Details
              </legend>
              <label className="inline-flex cursor-pointer items-center gap-2 text-sm font-semibold text-[var(--brand-navy)]">
                <input
                  type="checkbox"
                  checked={allowManualTransfer}
                  onChange={(e) => setAllowManualTransfer(e.target.checked)}
                  className="h-4 w-4 accent-[var(--brand-navy)]"
                />
                <span>Allow attendees to pay via Bank Transfer (Admin approval queue)</span>
              </label>

              {allowManualTransfer ? (
                <div className="grid gap-3 pt-1 sm:grid-cols-3">
                  <div>
                    <Label htmlFor="ev-bank">Bank Name</Label>
                    <Input
                      id="ev-bank"
                      value={bankName}
                      onChange={(e) => setBankName(e.target.value)}
                      placeholder="e.g. First Bank"
                      className="mt-1"
                    />
                  </div>
                  <div>
                    <Label htmlFor="ev-acct-name">Account Name</Label>
                    <Input
                      id="ev-acct-name"
                      value={accountName}
                      onChange={(e) => setAccountName(e.target.value)}
                      placeholder="NaFFS National Secretariat"
                      className="mt-1"
                    />
                  </div>
                  <div>
                    <Label htmlFor="ev-acct-num">Account Number</Label>
                    <Input
                      id="ev-acct-num"
                      value={accountNumber}
                      onChange={(e) => setAccountNumber(e.target.value)}
                      placeholder="2034567890"
                      className="mt-1 font-mono"
                    />
                  </div>
                  <div className="sm:col-span-3">
                    <Label htmlFor="ev-bank-notes">Transfer Instructions</Label>
                    <Input
                      id="ev-bank-notes"
                      value={bankInstructions}
                      onChange={(e) => setBankInstructions(e.target.value)}
                      className="mt-1"
                    />
                  </div>
                </div>
              ) : null}
            </fieldset>
          ) : null}

          <CloudinaryImageField
            label="Event Cover Artwork (optional)"
            folder="events"
            value={coverImage}
            onChange={setCoverImage}
            aspectHint="Recommended 16:9 landscape artwork (min 1200×675px)."
          />

          <div className="flex flex-wrap items-center justify-end gap-3 border-t border-[var(--border-subtle)] pt-4">
            <Button variant="secondary" onClick={() => dialogRef.current?.close()}>
              Cancel
            </Button>
            <Button type="submit" disabled={saveMutation.isPending}>
              {saveMutation.isPending
                ? 'Saving…'
                : isEdit
                  ? 'Save Event Changes'
                  : 'Create Event'}
            </Button>
          </div>
        </form>
    </dialog>
  );
}

export default function AdminEventsPage() {
  const queryClient = useQueryClient();
  const [activeTab, setActiveTab] = useState<'events' | 'registrations' | 'checkin'>('events');
  const [editorOpen, setEditorOpen] = useState(false);
  const [editingEvent, setEditingEvent] = useState<AdminEventItem | null>(null);
  const [feedback, setFeedback] = useState<{ tone: 'success' | 'error'; text: string } | null>(
    null,
  );

  // Registrations tab filters
  const [selectedEventId, setSelectedEventId] = useState<string>('');
  const [statusFilter, setStatusFilter] = useState<string>('');
  const [roleFilter, setRoleFilter] = useState<string>('');
  const [searchTerm, setSearchTerm] = useState<string>('');
  const [rejectingPaymentId, setRejectingPaymentId] = useState<string | null>(null);
  const [rejectReason, setRejectReason] = useState<string>('');

  const { data: meData } = useQuery({
    queryKey: ['auth', 'me'],
    queryFn: () => apiFetch<{ user: AuthMeUser }>('/auth/me'),
  });

  const roles = meData?.user.roles ?? [];
  const canWrite = hasPermission(roles, 'events:write');
  const canPublish = hasPermission(roles, 'events:publish');
  const canVerifyPayments = hasPermission(roles, 'payments:verify_manual');
  const canExport = hasPermission(roles, 'registrations:export');
  const canScanCheckIn = hasPermission(roles, 'checkin:scan');
  const canOverrideCheckIn = hasPermission(roles, 'checkin:override');

  const eventsQuery = useQuery({
    queryKey: ['admin', 'events'],
    queryFn: () => apiFetch<{ items: AdminEventItem[] }>('/admin/events'),
  });

  const events = useMemo(() => eventsQuery.data?.items ?? [], [eventsQuery.data]);
  const effectiveEventId = selectedEventId || events[0]?.id || '';

  const attendanceQuery = useQuery({
    queryKey: ['admin', 'checkin', effectiveEventId, 'report'],
    enabled: activeTab === 'checkin' && canScanCheckIn && Boolean(effectiveEventId),
    queryFn: () =>
      apiFetch<CheckInAttendanceReport>(
        `/checkin/events/${encodeURIComponent(effectiveEventId)}/report`,
      ),
  });

  const resolveConflictMutation = useMutation({
    mutationFn: (vars: { checkInId: string; action: 'dismiss_flag' | 'revoke_checkin' }) =>
      apiFetch(`/checkin/${vars.checkInId}/resolve`, {
        method: 'PATCH',
        body: JSON.stringify({ action: vars.action }),
      }),
    onSuccess: (_res, vars) => {
      void queryClient.invalidateQueries({ queryKey: ['admin', 'checkin'] });
      setFeedback({
        tone: 'success',
        text:
          vars.action === 'revoke_checkin'
            ? 'Check-in undone and ticket restored to active.'
            : 'Conflict flag reviewed and cleared.',
      });
    },
    onError: (err) => {
      setFeedback({
        tone: 'error',
        text: err instanceof ApiClientError ? err.message : 'Could not update check-in record.',
      });
    },
  });

  const registrationsQuery = useQuery({
    queryKey: ['admin', 'events', effectiveEventId, 'registrations', statusFilter, roleFilter, searchTerm],
    enabled: activeTab === 'registrations' && Boolean(effectiveEventId),
    queryFn: () => {
      const qs = new URLSearchParams();
      if (statusFilter) qs.set('status', statusFilter);
      if (roleFilter) qs.set('role', roleFilter);
      if (searchTerm.trim()) qs.set('q', searchTerm.trim());
      const suffix = qs.toString() ? `?${qs.toString()}` : '';
      return apiFetch<{ items: AdminRegistrationRow[] }>(
        `/admin/events/${effectiveEventId}/registrations${suffix}`,
      );
    },
  });

  const toggleMutation = useMutation({
    mutationFn: (vars: {
      eventId: string;
      slug: string;
      registrationOpen: boolean;
      popupEnabled?: boolean;
    }) =>
      apiFetch<{ event: AdminEventItem }>(`/admin/events/${vars.eventId}/registration`, {
        method: 'PATCH',
        body: JSON.stringify({
          registrationOpen: vars.registrationOpen,
          popupEnabled: vars.popupEnabled,
        }),
      }),
    onSuccess: async (res, vars) => {
      await revalidateEventsCache(vars.slug);
      void queryClient.invalidateQueries({ queryKey: ['admin', 'events'] });
      setFeedback({
        tone: 'success',
        text: res.event.registrationOpen
          ? `Registration is now OPEN for "${res.event.title}"${res.event.popupEnabled ? ' (Homepage popup active)' : ''}.`
          : `Registration has been PAUSED for "${res.event.title}".`,
      });
    },
    onError: (err) => {
      setFeedback({
        tone: 'error',
        text: err instanceof ApiClientError ? err.message : 'Could not update registration status.',
      });
    },
  });

  const approveMutation = useMutation({
    mutationFn: (paymentId: string) =>
      apiFetch<{ ticket: { ticketNumber: string } }>(`/admin/events/payments/${paymentId}/approve`, {
        method: 'POST',
        body: JSON.stringify({}),
      }),
    onSuccess: (res) => {
      void queryClient.invalidateQueries({ queryKey: ['admin', 'events'] });
      setFeedback({
        tone: 'success',
        text: `Bank transfer approved! Ticket ${res.ticket.ticketNumber} has been issued.`,
      });
    },
    onError: (err) => {
      setFeedback({
        tone: 'error',
        text: err instanceof ApiClientError ? err.message : 'Approval failed.',
      });
    },
  });

  const rejectMutation = useMutation({
    mutationFn: (vars: { paymentId: string; reason: string }) =>
      apiFetch(`/admin/events/payments/${vars.paymentId}/reject`, {
        method: 'POST',
        body: JSON.stringify({ reason: vars.reason || undefined }),
      }),
    onSuccess: () => {
      setRejectingPaymentId(null);
      setRejectReason('');
      void queryClient.invalidateQueries({ queryKey: ['admin', 'events'] });
      setFeedback({
        tone: 'success',
        text: 'Manual bank transfer rejected and seat returned to pool.',
      });
    },
    onError: (err) => {
      setFeedback({
        tone: 'error',
        text: err instanceof ApiClientError ? err.message : 'Rejection failed.',
      });
    },
  });

  const reverifyMutation = useMutation({
    mutationFn: (reference: string) =>
      apiFetch<{ status: string; ticketNumber?: string }>(
        `/admin/events/payments/${encodeURIComponent(reference)}/reverify`,
        {
          method: 'POST',
          body: JSON.stringify({}),
        },
      ),
    onSuccess: (res) => {
      void queryClient.invalidateQueries({ queryKey: ['admin', 'events'] });
      setFeedback({
        tone: 'success',
        text:
          res.status === 'confirmed'
            ? `Payment verified! Ticket ${res.ticketNumber ?? ''} is active.`
            : `Re-verification status: ${res.status}`,
      });
    },
    onError: (err) => {
      setFeedback({
        tone: 'error',
        text: err instanceof ApiClientError ? err.message : 'Could not re-verify payment.',
      });
    },
  });

  async function handleExportCsv() {
    if (!effectiveEventId) return;
    try {
      const apiBase = (process.env.NEXT_PUBLIC_API_URL ?? '/api/v1').replace(/\/$/, '');
      const res = await fetch(`${apiBase}/admin/events/${effectiveEventId}/registrations/export.csv`, {
        credentials: 'include',
      });
      if (!res.ok) throw new Error('Export failed');
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `naffs-event-${effectiveEventId}-registrations.csv`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch {
      setFeedback({ tone: 'error', text: 'Failed to export registrations CSV.' });
    }
  }

  const registrations = registrationsQuery.data?.items ?? [];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[var(--brand-navy)]">Events &amp; Ticketing</h1>
          <p className="mt-1 text-sm text-[var(--text-secondary)]">
            Create national gatherings, open or pause registration in real time, toggle the homepage
            registration popup, and verify attendee payments.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {canScanCheckIn ? (
            <Link
              href="/admin/check-in"
              className="inline-flex min-h-12 items-center gap-2 rounded-lg border border-[var(--border-subtle)] bg-white px-4 py-2.5 text-sm font-semibold text-[var(--brand-navy)] transition-colors hover:bg-[var(--surface-muted)]"
            >
              <QrCode className="h-4 w-4 text-[var(--brand-amber)]" aria-hidden="true" />
              <span>Open Gate Scanner PWA</span>
            </Link>
          ) : null}

          {canWrite ? (
            <Button
              onClick={() => {
                setEditingEvent(null);
                setEditorOpen(true);
              }}
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              Create Event
            </Button>
          ) : null}
        </div>
      </div>

      {feedback ? (
        <div
          role={feedback.tone === 'error' ? 'alert' : 'status'}
          className={`flex items-center justify-between gap-4 rounded-xl border px-4 py-3 text-sm font-medium ${
            feedback.tone === 'success'
              ? 'border-emerald-300 bg-emerald-50 text-emerald-950'
              : 'border-red-300 bg-red-50 text-red-900'
          }`}
        >
          <span>{feedback.text}</span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="text-xs font-bold underline"
          >
            Dismiss
          </button>
        </div>
      ) : null}

      {/* Section Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-[var(--border-subtle)] pb-3">
        <button
          type="button"
          onClick={() => setActiveTab('events')}
          className={`inline-flex min-h-10 items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold transition-colors ${
            activeTab === 'events'
              ? 'bg-[var(--brand-navy)] text-white'
              : 'border border-[var(--border-subtle)] bg-white text-[var(--text-secondary)] hover:bg-[var(--surface-muted)]'
          }`}
        >
          <CalendarDays className="h-4 w-4" aria-hidden="true" />
          Events &amp; Registration Controls ({events.length})
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('registrations')}
          className={`inline-flex min-h-10 items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold transition-colors ${
            activeTab === 'registrations'
              ? 'bg-[var(--brand-navy)] text-white'
              : 'border border-[var(--border-subtle)] bg-white text-[var(--text-secondary)] hover:bg-[var(--surface-muted)]'
          }`}
        >
          <Ticket className="h-4 w-4" aria-hidden="true" />
          Registrations &amp; Payment Verification
        </button>

        {canScanCheckIn ? (
          <button
            type="button"
            onClick={() => setActiveTab('checkin')}
            className={`inline-flex min-h-10 items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold transition-colors ${
              activeTab === 'checkin'
                ? 'bg-[var(--brand-navy)] text-white'
                : 'border border-[var(--border-subtle)] bg-white text-[var(--text-secondary)] hover:bg-[var(--surface-muted)]'
            }`}
          >
            <QrCode className="h-4 w-4" aria-hidden="true" />
            Check-In Attendance &amp; Conflicts
          </button>
        ) : null}
      </div>

      {/* TAB 1: EVENTS */}
      {activeTab === 'events' ? (
        <div className="space-y-4">
          {eventsQuery.isLoading ? (
            <Card>
              <p className="text-sm text-[var(--text-secondary)]">Loading events…</p>
            </Card>
          ) : events.length === 0 ? (
            <Card className="space-y-3 py-10 text-center">
              <CalendarDays className="mx-auto h-8 w-8 text-[var(--brand-amber)]" aria-hidden="true" />
              <CardTitle>No events created yet</CardTitle>
              <CardDescription className="mx-auto max-w-md">
                Create your first gathering (e.g. Global Congress or Leadership Summit 2026) to open
                individual registration and issue digital event passes.
              </CardDescription>
              {canWrite ? (
                <div className="pt-2">
                  <Button
                    onClick={() => {
                      setEditingEvent(null);
                      setEditorOpen(true);
                    }}
                  >
                    <Plus className="h-4 w-4" aria-hidden="true" />
                    Create First Event
                  </Button>
                </div>
              ) : null}
            </Card>
          ) : (
            events.map((ev) => {
              const primaryPriceKobo = ev.ticketCategories[0]?.priceKobo ?? 0;

              return (
                <Card key={ev.id} className="space-y-4">
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge tone="navy" className="font-mono">
                          {ev.shortCode}
                        </Badge>
                        <Badge tone="neutral">{EVENT_TYPE_LABELS[ev.type] ?? ev.type}</Badge>
                        <Badge tone={statusBadgeTone(ev.status)}>{ev.status}</Badge>
                        <Badge tone={ev.registrationOpen ? 'success' : 'warning'}>
                          {ev.registrationOpen ? 'Registration Open' : 'Registration Paused'}
                        </Badge>
                        {ev.popupEnabled && ev.registrationOpen ? (
                          <Badge tone="navy">Homepage Popup Active</Badge>
                        ) : null}
                      </div>

                      <h2 className="pt-1 text-lg font-bold text-[var(--brand-navy)]">{ev.title}</h2>
                      <p className="text-xs text-[var(--text-secondary)]">
                        {ev.validDateRange} · {ev.venue}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {canPublish ? (
                        <Button
                          variant={ev.registrationOpen ? 'secondary' : 'primary'}
                          disabled={toggleMutation.isPending}
                          onClick={() =>
                            toggleMutation.mutate({
                              eventId: ev.id,
                              slug: ev.slug,
                              registrationOpen: !ev.registrationOpen,
                              popupEnabled: !ev.registrationOpen ? ev.popupEnabled : false,
                            })
                          }
                          className="min-h-10 px-3.5 text-xs"
                        >
                          {ev.registrationOpen ? (
                            <>
                              <Square className="h-3.5 w-3.5" aria-hidden="true" />
                              Pause Registration
                            </>
                          ) : (
                            <>
                              <Play className="h-3.5 w-3.5" aria-hidden="true" />
                              {ev.stats.totalActive > 0 ? 'Re-enable Registration' : 'Start Registration'}
                            </>
                          )}
                        </Button>
                      ) : null}

                      {canPublish && ev.registrationOpen ? (
                        <Button
                          variant="secondary"
                          disabled={toggleMutation.isPending}
                          onClick={() =>
                            toggleMutation.mutate({
                              eventId: ev.id,
                              slug: ev.slug,
                              registrationOpen: true,
                              popupEnabled: !ev.popupEnabled,
                            })
                          }
                          className="min-h-10 px-3.5 text-xs"
                        >
                          {ev.popupEnabled ? (
                            <>
                              <BellOff className="h-3.5 w-3.5" aria-hidden="true" />
                              Disable Popup
                            </>
                          ) : (
                            <>
                              <Bell className="h-3.5 w-3.5" aria-hidden="true" />
                              Show Popup
                            </>
                          )}
                        </Button>
                      ) : null}

                      {canWrite ? (
                        <Button
                          variant="secondary"
                          onClick={() => {
                            setEditingEvent(ev);
                            setEditorOpen(true);
                          }}
                          className="min-h-10 px-3 text-xs"
                        >
                          <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                          Edit
                        </Button>
                      ) : null}
                    </div>
                  </div>

                  {/* Registration Summary & Stats */}
                  <div className="grid gap-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-ivory)] p-3.5 sm:grid-cols-4">
                    <div className="flex flex-col justify-center">
                      <span className="text-[11px] font-semibold uppercase tracking-wide text-[var(--text-secondary)]">
                        Registration Fee
                      </span>
                      <span className="mt-0.5 text-xl font-bold text-[var(--brand-navy)]">
                        {formatNaira(primaryPriceKobo)}
                      </span>
                    </div>

                    <div className="flex flex-col justify-center">
                      <span className="text-[11px] font-semibold uppercase tracking-wide text-[var(--text-secondary)]">
                        Total Registered
                      </span>
                      <span className="mt-0.5 text-xl font-bold tabular-nums text-[var(--brand-navy)]">
                        {ev.stats.totalActive}
                      </span>
                    </div>

                    <div className="flex flex-col justify-center">
                      <span className="text-[11px] font-semibold uppercase tracking-wide text-[var(--text-secondary)]">
                        Confirmed Passes
                      </span>
                      <span className="mt-0.5 text-xl font-bold tabular-nums text-emerald-900">
                        {ev.stats.confirmed}
                      </span>
                    </div>

                    <div className="flex flex-col justify-center">
                      <span className="text-[11px] font-semibold uppercase tracking-wide text-[var(--text-secondary)]">
                        Pending Manual Transfer
                      </span>
                      <span className="mt-0.5 text-xl font-bold tabular-nums text-amber-900">
                        {ev.stats.awaitingVerification}
                      </span>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border-subtle)] pt-3 text-xs">
                    <div className="flex flex-wrap items-center gap-3">
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedEventId(ev.id);
                          setActiveTab('registrations');
                        }}
                        className="inline-flex items-center gap-1.5 font-semibold text-[var(--brand-navy)] underline"
                      >
                        <Users className="h-3.5 w-3.5" aria-hidden="true" />
                        Manage Registrations ({ev.stats.totalActive})
                      </button>

                      {ev.status === 'published' ? (
                        <Link
                          href={`/events/${ev.slug}`}
                          target="_blank"
                          className="inline-flex items-center gap-1 font-semibold text-[var(--brand-amber)] hover:underline"
                        >
                          Open Public Page
                          <ExternalLink className="h-3 w-3" aria-hidden="true" />
                        </Link>
                      ) : null}
                    </div>

                    <span className="font-mono text-[11px] text-[var(--text-secondary)]">
                      /events/{ev.slug}
                    </span>
                  </div>
                </Card>
              );
            })
          )}
        </div>
      ) : null}

      {/* TAB 2: REGISTRATIONS & PAYMENTS */}
      {activeTab === 'registrations' ? (
        <div className="space-y-4">
          <Card className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-12">
              <div className="sm:col-span-4">
                <Label htmlFor="reg-event">Event</Label>
                <select
                  id="reg-event"
                  value={effectiveEventId}
                  onChange={(e) => setSelectedEventId(e.target.value)}
                  className="mt-1 min-h-11 w-full rounded-lg border border-slate-500 bg-white px-3 text-sm text-[var(--text-primary)]"
                >
                  {events.map((ev) => (
                    <option key={ev.id} value={ev.id}>
                      {ev.shortCode} — {ev.title}
                    </option>
                  ))}
                </select>
              </div>

              <div className="sm:col-span-2">
                <Label htmlFor="reg-status">Status</Label>
                <select
                  id="reg-status"
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value)}
                  className="mt-1 min-h-11 w-full rounded-lg border border-slate-500 bg-white px-3 text-sm text-[var(--text-primary)]"
                >
                  <option value="">All Statuses</option>
                  <option value="awaiting_verification">Awaiting Verification</option>
                  <option value="confirmed">Confirmed</option>
                  <option value="pending_payment">Pending Payment</option>
                  <option value="cancelled">Cancelled</option>
                  <option value="expired">Expired</option>
                </select>
              </div>

              <div className="sm:col-span-2">
                <Label htmlFor="reg-role">Role</Label>
                <select
                  id="reg-role"
                  value={roleFilter}
                  onChange={(e) => setRoleFilter(e.target.value)}
                  className="mt-1 min-h-11 w-full rounded-lg border border-slate-500 bg-white px-3 text-sm text-[var(--text-primary)]"
                >
                  <option value="">All Roles</option>
                  {AttendeeRoles.map((r) => (
                    <option key={r} value={r}>
                      {ATTENDEE_ROLE_LABELS[r]}
                    </option>
                  ))}
                </select>
              </div>

              <div className="sm:col-span-4">
                <Label htmlFor="reg-search">Search Attendee</Label>
                <div className="relative mt-1">
                  <Search
                    className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-secondary)]"
                    aria-hidden="true"
                  />
                  <Input
                    id="reg-search"
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    placeholder="Name, email, fellowship, or code"
                    className="min-h-11 pl-9"
                  />
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-subtle)] pt-3">
              <p className="text-xs font-medium text-[var(--text-secondary)]">
                Showing {registrations.length} registration{registrations.length === 1 ? '' : 's'}
              </p>

              {canExport && effectiveEventId ? (
                <Button variant="secondary" onClick={handleExportCsv} className="min-h-9 px-3 text-xs">
                  <Download className="h-3.5 w-3.5" aria-hidden="true" />
                  Export CSV
                </Button>
              ) : null}
            </div>
          </Card>

          {registrationsQuery.isLoading ? (
            <Card>
              <p className="text-sm text-[var(--text-secondary)]">Loading registrations…</p>
            </Card>
          ) : registrations.length === 0 ? (
            <Card className="py-10 text-center">
              <p className="text-sm font-medium text-[var(--text-secondary)]">
                No registrations match the current filters.
              </p>
            </Card>
          ) : (
            <div className="space-y-3">
              {registrations.map((row) => {
                const payment = row.paymentId;
                const ticket = row.ticketId;
                const isAwaitingManual =
                  row.paymentMethod === 'manual_transfer' &&
                  payment &&
                  payment.status === 'awaiting_verification';
                const isPendingPaystack =
                  row.paymentMethod === 'paystack' &&
                  payment &&
                  payment.status !== 'succeeded';

                return (
                  <Card key={row._id} className="space-y-3">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-xs font-bold text-[var(--brand-navy)]">
                            {row.registrationCode}
                          </span>
                          {ticket?.ticketNumber ? (
                            <Badge tone="navy" className="font-mono">
                              {ticket.ticketNumber}
                            </Badge>
                          ) : null}
                          <Badge tone={statusBadgeTone(row.status)}>
                            {row.status.replace(/_/g, ' ')}
                          </Badge>
                          <Badge tone="neutral">{ATTENDEE_ROLE_LABELS[row.attendeeRole]}</Badge>
                        </div>

                        <h3 className="text-base font-bold text-[var(--text-primary)]">
                          {row.fullName}
                        </h3>
                        <p className="text-xs text-[var(--text-secondary)]">
                          {row.fellowshipName} · {row.stateName} · {row.email} · {row.phone}
                        </p>
                      </div>

                      <div className="text-right">
                        <p className="text-sm font-bold text-[var(--brand-navy)]">
                          {formatNaira(row.amountKobo)}
                        </p>
                        <p className="text-xs capitalize text-[var(--text-secondary)]">
                          {row.paymentMethod.replace(/_/g, ' ')}
                        </p>
                      </div>
                    </div>

                    {payment?.manualProof ? (
                      <div className="rounded-xl border border-amber-200 bg-amber-50/70 px-3.5 py-2.5 text-xs text-amber-950">
                        <p className="font-bold">Manual Bank Transfer Proof</p>
                        <p className="mt-0.5">
                          Bank: <strong>{payment.manualProof.bankName}</strong> · Sender:{' '}
                          <strong>{payment.manualProof.senderName}</strong> · Ref:{' '}
                          <strong className="font-mono">{payment.manualProof.transferReference}</strong>
                        </p>
                      </div>
                    ) : null}

                    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border-subtle)] pt-3">
                      <span className="font-mono text-[11px] text-[var(--text-secondary)]">
                        Payment Ref: {payment?.reference ?? '—'}
                        {payment?.mode === 'simulated' ? ' (Test Simulator)' : ''}
                      </span>

                      <div className="flex flex-wrap items-center gap-2">
                        {ticket?.ticketNumber ? (
                          <Link
                            href={`/events/ticket/${encodeURIComponent(ticket.ticketNumber)}?code=${encodeURIComponent(row.registrationCode)}`}
                            target="_blank"
                            className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-ivory)] px-3 py-1.5 text-xs font-semibold text-[var(--brand-navy)] hover:bg-[var(--surface-muted)]"
                          >
                            View Ticket Pass
                            <ExternalLink className="h-3 w-3" aria-hidden="true" />
                          </Link>
                        ) : null}

                        {canVerifyPayments && isAwaitingManual && payment ? (
                          <>
                            <Button
                              disabled={approveMutation.isPending}
                              onClick={() => approveMutation.mutate(payment._id)}
                              className="min-h-9 px-3 py-1.5 text-xs"
                            >
                              <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                              Approve &amp; Issue Ticket
                            </Button>
                            <Button
                              variant="secondary"
                              onClick={() => {
                                setRejectingPaymentId(payment._id);
                                setRejectReason('');
                              }}
                              className="min-h-9 px-3 py-1.5 text-xs text-red-800"
                            >
                              <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
                              Reject
                            </Button>
                          </>
                        ) : null}

                        {canVerifyPayments && isPendingPaystack && payment ? (
                          <Button
                            variant="secondary"
                            disabled={reverifyMutation.isPending}
                            onClick={() => reverifyMutation.mutate(payment.reference)}
                            className="min-h-9 px-3 py-1.5 text-xs"
                          >
                            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                            Re-verify Paystack
                          </Button>
                        ) : null}
                      </div>
                    </div>

                    {rejectingPaymentId === payment?._id && payment ? (
                      <div className="flex flex-wrap items-end gap-2 rounded-xl border border-red-200 bg-red-50/70 p-3">
                        <div className="min-w-[220px] flex-1">
                          <Label htmlFor={`reject-${payment._id}`}>Rejection Note</Label>
                          <Input
                            id={`reject-${payment._id}`}
                            value={rejectReason}
                            onChange={(e) => setRejectReason(e.target.value)}
                            placeholder="e.g. No credit alert matching reference"
                            className="mt-1 min-h-10 bg-white text-sm"
                          />
                        </div>
                        <Button
                          disabled={rejectMutation.isPending}
                          onClick={() =>
                            rejectMutation.mutate({ paymentId: payment._id, reason: rejectReason })
                          }
                          className="min-h-10 bg-red-800 px-3.5 text-xs hover:bg-red-900"
                        >
                          Confirm Reject
                        </Button>
                        <Button
                          variant="secondary"
                          onClick={() => setRejectingPaymentId(null)}
                          className="min-h-10 px-3 text-xs"
                        >
                          Cancel
                        </Button>
                      </div>
                    ) : null}
                  </Card>
                );
              })}
            </div>
          )}
        </div>
      ) : null}

      {/* TAB 3: CHECK-IN ATTENDANCE & CONFLICTS */}
      {activeTab === 'checkin' && canScanCheckIn ? (
        <div className="space-y-5">
          <Card className="flex flex-wrap items-end justify-between gap-4">
            <div className="min-w-[240px] flex-1">
              <Label htmlFor="ci-event">Event</Label>
              <select
                id="ci-event"
                value={effectiveEventId}
                onChange={(e) => setSelectedEventId(e.target.value)}
                className="mt-1 min-h-11 w-full rounded-lg border border-slate-500 bg-white px-3 text-sm text-[var(--text-primary)]"
              >
                {events.map((ev) => (
                  <option key={ev.id} value={ev.id}>
                    {ev.shortCode} — {ev.title}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Button
                variant="secondary"
                onClick={() => void attendanceQuery.refetch()}
                className="min-h-11 px-3.5 text-xs"
              >
                <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                Refresh Stats
              </Button>
              <Link
                href="/admin/check-in"
                className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-[var(--brand-navy)] px-4 text-xs font-semibold text-white hover:bg-[var(--brand-navy-soft)]"
              >
                <QrCode className="h-3.5 w-3.5" aria-hidden="true" />
                Launch Gate Scanner
              </Link>
            </div>
          </Card>

          {attendanceQuery.isLoading ? (
            <Card>
              <p className="text-sm text-[var(--text-secondary)]">Loading attendance report…</p>
            </Card>
          ) : attendanceQuery.data ? (
            <>
              {/* Arrival Progress & Totals */}
              <Card className="space-y-4">
                <div className="grid gap-4 sm:grid-cols-4">
                  <div className="rounded-xl bg-[var(--surface-ivory)] p-4">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-secondary)]">
                      Checked In (Used)
                    </p>
                    <p className="mt-1 text-2xl font-extrabold tabular-nums text-emerald-900">
                      {attendanceQuery.data.summary.checkedInCount}
                    </p>
                  </div>
                  <div className="rounded-xl bg-[var(--surface-ivory)] p-4">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-secondary)]">
                      Total Active Passes
                    </p>
                    <p className="mt-1 text-2xl font-extrabold tabular-nums text-[var(--brand-navy)]">
                      {attendanceQuery.data.summary.totalTickets}
                    </p>
                  </div>
                  <div className="rounded-xl bg-[var(--surface-ivory)] p-4">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-secondary)]">
                      Not Yet Arrived
                    </p>
                    <p className="mt-1 text-2xl font-extrabold tabular-nums text-[var(--text-primary)]">
                      {attendanceQuery.data.summary.remainingCount}
                    </p>
                  </div>
                  <div className="rounded-xl bg-[var(--surface-ivory)] p-4">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-secondary)]">
                      Unresolved Conflicts
                    </p>
                    <p className="mt-1 text-2xl font-extrabold tabular-nums text-amber-900">
                      {attendanceQuery.data.summary.unresolvedConflictsCount}
                    </p>
                  </div>
                </div>

                {/* Role Breakdown */}
                <div className="grid gap-3 border-t border-[var(--border-subtle)] pt-4 sm:grid-cols-3">
                  {attendanceQuery.data.byRole.map((item) => {
                    const pct =
                      item.total > 0 ? Math.round((item.checkedIn / item.total) * 100) : 0;
                    return (
                      <div
                        key={item.role}
                        className="rounded-xl border border-[var(--border-subtle)] bg-white p-3.5"
                      >
                        <div className="flex items-center justify-between text-xs font-bold text-[var(--brand-navy)]">
                          <span>{ATTENDEE_ROLE_LABELS[item.role]}</span>
                          <span className="tabular-nums">
                            {item.checkedIn} / {item.total} ({pct}%)
                          </span>
                        </div>
                        <div className="mt-2 h-2 overflow-hidden rounded-full bg-[#efe4d7]">
                          <div
                            className="h-full rounded-full bg-[var(--brand-navy)]"
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </Card>

              {/* Multi-Device Offline Conflicts Queue */}
              {attendanceQuery.data.conflicts.length > 0 ? (
                <Card className="space-y-3 border-amber-300 bg-amber-50/40">
                  <div className="flex items-center gap-2 text-amber-950">
                    <AlertTriangle className="h-5 w-5 text-amber-700" aria-hidden="true" />
                    <CardTitle>
                      Duplicate / Multi-Device Offline Conflicts (
                      {attendanceQuery.data.conflicts.length})
                    </CardTitle>
                  </div>
                  <CardDescription>
                    Earliest scan won automatically. Review duplicate scans from separate gate
                    phones and dismiss or undo if accidental.
                  </CardDescription>

                  <div className="space-y-3">
                    {attendanceQuery.data.conflicts.map((c) => (
                      <div
                        key={c.checkInId}
                        className="rounded-xl border border-amber-200 bg-white p-4 text-xs"
                      >
                        <div className="flex flex-wrap items-start justify-between gap-3">
                          <div className="space-y-1">
                            <p className="text-sm font-bold text-[var(--brand-navy)]">
                              <span className="font-mono">{c.ticketNumber}</span> · {c.fullName}
                            </p>
                            <p className="text-[var(--text-secondary)]">
                              Canonical (earliest):{' '}
                              <strong>{new Date(c.canonicalScannedAt).toLocaleString()}</strong> via{' '}
                              <code>{c.canonicalDeviceId}</code> ({c.canonicalScannedBy})
                            </p>
                            {c.duplicateScans.map((d) => (
                              <p key={d.clientScanId} className="text-amber-900">
                                Duplicate attempt: {new Date(d.scannedAt).toLocaleString()} via{' '}
                                <code>{d.deviceId}</code> ({d.method})
                              </p>
                            ))}
                          </div>

                          {canOverrideCheckIn ? (
                            <div className="flex flex-wrap gap-2">
                              <Button
                                variant="secondary"
                                disabled={resolveConflictMutation.isPending}
                                onClick={() =>
                                  resolveConflictMutation.mutate({
                                    checkInId: c.checkInId,
                                    action: 'dismiss_flag',
                                  })
                                }
                                className="min-h-9 px-3 py-1 text-xs"
                              >
                                Dismiss Flag
                              </Button>
                              <Button
                                variant="secondary"
                                disabled={resolveConflictMutation.isPending}
                                onClick={() =>
                                  resolveConflictMutation.mutate({
                                    checkInId: c.checkInId,
                                    action: 'revoke_checkin',
                                  })
                                }
                                className="min-h-9 px-3 py-1 text-xs text-red-800"
                              >
                                <Undo2 className="h-3.5 w-3.5" aria-hidden="true" />
                                Undo Check-In
                              </Button>
                            </div>
                          ) : null}
                        </div>
                      </div>
                    ))}
                  </div>
                </Card>
              ) : null}

              {/* Recent Arrivals */}
              <Card className="space-y-3">
                <CardTitle>Recent Gate Check-Ins</CardTitle>
                {attendanceQuery.data.recentCheckIns.length === 0 ? (
                  <p className="py-6 text-center text-sm text-[var(--text-secondary)]">
                    No delegates checked in yet for this event. Open the Gate Scanner PWA to start
                    scanning QR passes.
                  </p>
                ) : (
                  <div className="divide-y divide-[var(--border-subtle)]">
                    {attendanceQuery.data.recentCheckIns.map((row) => (
                      <div
                        key={row.checkInId}
                        className="flex flex-wrap items-center justify-between gap-3 py-3 text-xs"
                      >
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-mono font-bold text-[var(--brand-navy)]">
                              {row.ticketNumber}
                            </span>
                            <Badge tone="neutral">{ATTENDEE_ROLE_LABELS[row.attendeeRole]}</Badge>
                            {row.conflictFlag ? <Badge tone="warning">Conflict</Badge> : null}
                          </div>
                          <p className="mt-0.5 text-sm font-semibold text-[var(--text-primary)]">
                            {row.fullName}
                          </p>
                          <p className="text-[var(--text-secondary)]">
                            {row.fellowshipName} · {row.stateName}
                          </p>
                        </div>

                        <div className="flex items-center gap-3">
                          <div className="text-right text-[var(--text-secondary)]">
                            <p className="font-semibold text-[var(--text-primary)]">
                              {new Date(row.scannedAt).toLocaleString()}
                            </p>
                            <p>
                              {row.method} · <code>{row.deviceId}</code>
                            </p>
                          </div>

                          {canOverrideCheckIn ? (
                            <Button
                              variant="secondary"
                              disabled={resolveConflictMutation.isPending}
                              onClick={() => {
                                if (
                                  window.confirm(
                                    `Undo check-in for ${row.fullName} (${row.ticketNumber}) and mark pass active again?`,
                                  )
                                ) {
                                  resolveConflictMutation.mutate({
                                    checkInId: row.checkInId,
                                    action: 'revoke_checkin',
                                  });
                                }
                              }}
                              className="min-h-9 px-2.5 py-1 text-xs text-red-800"
                            >
                              <Undo2 className="h-3.5 w-3.5" aria-hidden="true" />
                              Undo
                            </Button>
                          ) : null}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </Card>
            </>
          ) : null}
        </div>
      ) : null}

      {editorOpen ? (
        <EventEditorModal
          editing={editingEvent}
          onClose={() => setEditorOpen(false)}
          onSaved={(msg) => {
            setEditorOpen(false);
            setEditingEvent(null);
            setFeedback({ tone: 'success', text: msg });
            void queryClient.invalidateQueries({ queryKey: ['admin', 'events'] });
          }}
        />
      ) : null}
    </div>
  );
}
