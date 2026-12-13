'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { ColumnDef } from '@tanstack/react-table';
import {
  Building2,
  CheckCircle2,
  ExternalLink,
  Inbox,
  MessageSquareHeart,
  Pencil,
  Plus,
  Trash2,
  Upload,
  XCircle,
} from 'lucide-react';
import Link from 'next/link';
import { useState, type FormEvent } from 'react';
import { hasPermission, InstitutionTypes } from '@naffs/shared';
import type { AuthMeUser } from '@/components/admin/AdminShell';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardDescription, CardTitle } from '@/components/ui/card';
import { DataTable } from '@/components/ui/data-table';
import { ModalDialog } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { ApiClientError, apiFetch } from '@/lib/api';

interface StateItem {
  _id: string;
  name: string;
  slug: string;
  code: string;
}

interface InstitutionItem {
  _id: string;
  name: string;
  slug: string;
  stateId: string;
  type: string;
  verified: boolean;
}

interface ScheduleDraft {
  label: string;
  day: string;
  time: string;
  venue: string;
}

interface FellowshipItem {
  _id: string;
  slug: string;
  campusName: string | null;
  about?: string | null;
  verified: boolean;
  status: 'active' | 'pending_review' | 'inactive';
  stateId: { _id: string; name: string; slug: string } | string;
  institutionId: { _id: string; name: string; slug: string; abbreviation?: string | null; type: string } | string;
  meetingInfo?: {
    days?: string | null;
    time?: string | null;
    venue?: string | null;
    notes?: string | null;
    schedules?: Array<{
      label?: string | null;
      day: string;
      time: string;
      venue?: string | null;
    }> | null;
  } | null;
  publicChannels?: {
    whatsappUrl?: string | null;
    phone?: string | null;
    email?: string | null;
    instagram?: string | null;
    facebook?: string | null;
    telegram?: string | null;
  } | null;
}

interface SubmissionItem {
  _id: string;
  stateId?: { _id: string; name: string; slug: string; code: string } | null;
  institutionName: string;
  institutionType: string;
  campusName?: string | null;
  meetingSummary?: string | null;
  contactName: string;
  contactChannel: string;
  status: 'pending' | 'approved' | 'rejected';
  reviewNote?: string | null;
  createdAt: string;
}

interface ConnectionRequestItem {
  _id: string;
  fellowshipId?: {
    _id: string;
    campusName?: string | null;
    slug: string;
    institutionId?: { name: string; slug: string } | null;
  } | null;
  stateId?: { _id: string; name: string; slug: string } | null;
  studentName: string;
  contact: string;
  message?: string | null;
  status: 'new' | 'contacted' | 'resolved';
  createdAt: string;
}

function slugifyClient(val: string): string {
  return val
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

async function revalidateOrgsCache(fellowshipId?: string) {
  const paths = ['/', '/fellowships'];
  if (fellowshipId) paths.push(`/fellowships/${fellowshipId}`);
  await fetch('/api/revalidate', {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ tags: ['public-orgs'], paths }),
  }).catch(() => {});
}

function FellowshipEditorModal({
  editing,
  states,
  canVerify,
  onClose,
  onSaved,
}: {
  editing: FellowshipItem | null;
  states: StateItem[];
  canVerify: boolean;
  onClose: () => void;
  onSaved: (message: string) => void;
}) {
  const isEdit = Boolean(editing);
  const initialStateId = editing
    ? typeof editing.stateId === 'string'
      ? editing.stateId
      : editing.stateId?._id ?? ''
    : '';
  const initialInstId = editing
    ? typeof editing.institutionId === 'string'
      ? editing.institutionId
      : editing.institutionId?._id ?? ''
    : '';

  const [stateId, setStateId] = useState(initialStateId);
  const [institutionId, setInstitutionId] = useState(initialInstId);
  const [quickAddInst, setQuickAddInst] = useState(false);
  const [newInstName, setNewInstName] = useState('');
  const [newInstAbbr, setNewInstAbbr] = useState('');
  const [newInstType, setNewInstType] = useState<string>('university');

  const [campusName, setCampusName] = useState(editing?.campusName ?? '');
  const [slug, setSlug] = useState(editing?.slug ?? '');
  const [slugTouched, setSlugTouched] = useState(isEdit);
  const [about, setAbout] = useState(editing?.about ?? '');
  const [venue, setVenue] = useState(editing?.meetingInfo?.venue ?? '');
  const [notes, setNotes] = useState(editing?.meetingInfo?.notes ?? '');
  const [schedules, setSchedules] = useState<ScheduleDraft[]>(() => {
    const existing = editing?.meetingInfo?.schedules ?? [];
    if (existing.length > 0) {
      return existing.map((s) => ({
        label: s.label ?? '',
        day: s.day,
        time: s.time,
        venue: s.venue ?? '',
      }));
    }
    if (editing?.meetingInfo?.days || editing?.meetingInfo?.time) {
      return [
        {
          label: 'Weekly Fellowship',
          day: editing.meetingInfo.days ?? '',
          time: editing.meetingInfo.time ?? '',
          venue: '',
        },
      ];
    }
    return [{ label: 'Bible Study', day: '', time: '', venue: '' }];
  });
  const [whatsappUrl, setWhatsappUrl] = useState(editing?.publicChannels?.whatsappUrl ?? '');
  const [phone, setPhone] = useState(editing?.publicChannels?.phone ?? '');
  const [email, setEmail] = useState(editing?.publicChannels?.email ?? '');
  const [instagram, setInstagram] = useState(editing?.publicChannels?.instagram ?? '');
  const [facebook, setFacebook] = useState(editing?.publicChannels?.facebook ?? '');
  const [telegram, setTelegram] = useState(editing?.publicChannels?.telegram ?? '');
  const [status, setStatus] = useState<'active' | 'pending_review' | 'inactive'>(
    editing?.status ?? 'active',
  );
  const [verified, setVerified] = useState<boolean>(editing?.verified ?? canVerify);
  const [formError, setFormError] = useState<string | null>(null);

  const stateInstitutionsQuery = useQuery({
    queryKey: ['admin', 'institutions', 'modal', stateId],
    enabled: Boolean(stateId),
    queryFn: () =>
      apiFetch<{ items: InstitutionItem[] }>(
        `/admin/orgs/institutions?stateId=${encodeURIComponent(stateId)}&limit=100`,
      ),
  });

  const saveMutation = useMutation({
    mutationFn: async () => {
      let resolvedInstitutionId = institutionId;

      if (!isEdit && quickAddInst) {
        if (!stateId) throw new Error('Select a state before adding an institution.');
        if (newInstName.trim().length < 2) {
          throw new Error('Enter the full institution name (at least 2 characters).');
        }
        const createdInst = await apiFetch<{ institution: { _id: string } }>(
          '/admin/orgs/institutions',
          {
            method: 'POST',
            body: JSON.stringify({
              name: newInstName.trim(),
              slug: slugifyClient(newInstName),
              abbreviation: newInstAbbr.trim() ? newInstAbbr.trim().toUpperCase() : undefined,
              stateId,
              type: newInstType,
              verified: canVerify ? verified : false,
            }),
          },
        );
        resolvedInstitutionId = createdInst.institution._id;
      }

      const cleanUrl = (v: string) => {
        const trimmed = v.trim();
        return trimmed ? trimmed : undefined;
      };

      const validSchedules = schedules
        .filter((s) => s.day.trim().length >= 2 && s.time.trim().length >= 2)
        .map((s) => ({
          label: s.label.trim() || undefined,
          day: s.day.trim(),
          time: s.time.trim(),
          venue: s.venue.trim() || undefined,
        }));

      const primaryDays =
        validSchedules.length > 0
          ? validSchedules.map((s) => s.day).join(', ').slice(0, 118)
          : undefined;
      const primaryTime = validSchedules[0]?.time;

      const payload = {
        stateId,
        institutionId: resolvedInstitutionId,
        campusName: campusName.trim() || undefined,
        slug: slugifyClient(slug || campusName || 'main-campus') || 'main-campus',
        about: about.trim() || undefined,
        meetingInfo: {
          days: primaryDays,
          time: primaryTime,
          venue: venue.trim() || undefined,
          notes: notes.trim() || undefined,
          schedules: validSchedules,
        },
        publicChannels: {
          whatsappUrl: cleanUrl(whatsappUrl),
          phone: phone.trim() || undefined,
          email: email.trim() ? email.trim().toLowerCase() : undefined,
          instagram: cleanUrl(instagram),
          facebook: cleanUrl(facebook),
          telegram: cleanUrl(telegram),
        },
        status,
        ...(canVerify ? { verified } : {}),
      };

      if (isEdit && editing) {
        const res = await apiFetch<{ fellowship: { _id: string } }>(
          `/admin/orgs/fellowships/${editing._id}`,
          {
            method: 'PATCH',
            body: JSON.stringify(payload),
          },
        );
        await revalidateOrgsCache(res.fellowship._id);
        return 'Campus fellowship updated and live directory refreshed.';
      }

      const res = await apiFetch<{ fellowship: { _id: string } }>('/admin/orgs/fellowships', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      await revalidateOrgsCache(res.fellowship._id);
      return 'Campus fellowship created and published to Find a Fellowship.';
    },
    onSuccess: (msg) => onSaved(msg),
    onError: (err) => {
      setFormError(
        err instanceof ApiClientError
          ? err.message
          : err instanceof Error
            ? err.message
            : 'Could not save fellowship.',
      );
    },
  });

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setFormError(null);
    if (!stateId) {
      setFormError('Please select a state.');
      return;
    }
    if (!isEdit && !quickAddInst && !institutionId) {
      setFormError('Select an institution or switch to "+ Quick Add New Institution".');
      return;
    }
    saveMutation.mutate();
  }

  const stateInstitutions = stateInstitutionsQuery.data?.items ?? [];

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="fellowship-editor-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#220307]/65 p-4 backdrop-blur-xs"
    >
      <div className="flex max-h-[92vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-[var(--border-subtle)] bg-white shadow-2xl">
        <header className="flex items-center justify-between border-b border-[var(--border-subtle)] bg-[var(--surface-ivory)] px-6 py-4">
          <div>
            <h2
              id="fellowship-editor-title"
              className="text-lg font-bold text-[var(--brand-navy)]"
            >
              {isEdit ? 'Edit Campus Fellowship' : 'Add Campus Fellowship'}
            </h2>
            <p className="text-xs text-[var(--text-secondary)]">
              Changes appear immediately on the homepage map and the Find a Fellowship directory.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-[var(--border-subtle)] bg-white px-3 py-1.5 text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--surface-muted)]"
          >
            Close
          </button>
        </header>

        <form onSubmit={handleSubmit} className="flex-1 space-y-5 overflow-y-auto px-6 py-5">
          {formError ? (
            <div
              role="alert"
              className="rounded-xl border border-red-300 bg-red-50 px-4 py-3 text-sm font-medium text-red-900"
            >
              {formError}
            </div>
          ) : null}

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <Label htmlFor="fe-state">State *</Label>
              <select
                id="fe-state"
                required
                disabled={isEdit}
                value={stateId}
                onChange={(e) => {
                  setStateId(e.target.value);
                  setInstitutionId('');
                }}
                className="mt-1 min-h-12 w-full rounded-lg border border-slate-500 bg-white px-3 text-sm disabled:bg-slate-100"
              >
                <option value="">Select state…</option>
                {states.map((st) => (
                  <option key={st._id} value={st._id}>
                    {st.name}
                  </option>
                ))}
              </select>
            </div>

            {!isEdit ? (
              <div>
                <div className="flex items-center justify-between gap-2">
                  <Label htmlFor="fe-inst">Institution *</Label>
                  <button
                    type="button"
                    onClick={() => setQuickAddInst((v) => !v)}
                    className="text-xs font-semibold text-[var(--brand-amber)] hover:underline"
                  >
                    {quickAddInst ? 'Select existing instead' : '+ Quick add new school'}
                  </button>
                </div>

                {quickAddInst ? (
                  <div className="mt-1 space-y-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-ivory)] p-3">
                    <Input
                      value={newInstName}
                      onChange={(e) => setNewInstName(e.target.value)}
                      placeholder="e.g. University of Ibadan"
                      required
                    />
                    <div className="grid grid-cols-2 gap-2">
                      <Input
                        value={newInstAbbr}
                        onChange={(e) => setNewInstAbbr(e.target.value.toUpperCase())}
                        placeholder="Abbr (e.g. UI, OAU)"
                        maxLength={24}
                        className="min-h-10 font-mono text-xs uppercase"
                      />
                      <select
                        aria-label="Institution type"
                        value={newInstType}
                        onChange={(e) => setNewInstType(e.target.value)}
                        className="min-h-10 w-full rounded-lg border border-slate-400 bg-white px-2.5 text-xs"
                      >
                        {InstitutionTypes.map((t) => (
                          <option key={t} value={t}>
                            {t.replace(/_/g, ' ')}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                ) : (
                  <select
                    id="fe-inst"
                    required
                    value={institutionId}
                    onChange={(e) => setInstitutionId(e.target.value)}
                    disabled={!stateId}
                    className="mt-1 min-h-12 w-full rounded-lg border border-slate-500 bg-white px-3 text-sm disabled:bg-slate-100"
                  >
                    <option value="">
                      {!stateId
                        ? 'Select a state first…'
                        : stateInstitutions.length === 0
                          ? 'No schools in this state yet — click "+ Quick add"'
                          : 'Select institution…'}
                    </option>
                    {stateInstitutions.map((inst) => (
                      <option key={inst._id} value={inst._id}>
                        {inst.name}
                      </option>
                    ))}
                  </select>
                )}
              </div>
            ) : (
              <div>
                <Label>Institution</Label>
                <p className="mt-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-ivory)] px-3 py-2.5 text-sm font-semibold text-[var(--brand-navy)]">
                  {typeof editing?.institutionId === 'string'
                    ? editing.institutionId
                    : editing?.institutionId?.name ?? '—'}
                </p>
              </div>
            )}

            <div>
              <Label htmlFor="fe-campus">Campus / Chapter Name</Label>
              <Input
                id="fe-campus"
                value={campusName}
                onChange={(e) => {
                  const val = e.target.value;
                  setCampusName(val);
                  if (!slugTouched) setSlug(slugifyClient(val || 'main-campus'));
                }}
                placeholder="e.g. Main Campus, Idi-Araba, South Site"
                className="mt-1"
              />
            </div>

            <div>
              <Label htmlFor="fe-slug">Campus Slug *</Label>
              <Input
                id="fe-slug"
                required
                value={slug}
                onChange={(e) => {
                  setSlugTouched(true);
                  setSlug(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ''));
                }}
                placeholder="main-campus"
                className="mt-1 font-mono text-sm"
              />
            </div>

            <div className="sm:col-span-2">
              <Label htmlFor="fe-about">About This Fellowship</Label>
              <textarea
                id="fe-about"
                rows={3}
                value={about}
                onChange={(e) => setAbout(e.target.value)}
                placeholder="Warm welcome message for new students, fellowship history, or focus areas."
                className="mt-1 w-full rounded-lg border border-slate-500 bg-white p-3 text-sm"
              />
            </div>
          </div>

          <fieldset className="space-y-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-ivory)] p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <legend className="px-1 text-sm font-bold text-[var(--brand-navy)]">
                Fellowship Location &amp; Weekly Schedules
              </legend>
              <Button
                variant="secondary"
                className="min-h-9 px-3 py-1 text-xs"
                onClick={() =>
                  setSchedules((prev) => [
                    ...prev,
                    { label: '', day: '', time: '', venue: '' },
                  ])
                }
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                Add Schedule
              </Button>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <Label htmlFor="fe-venue">Primary Fellowship Location / Venue</Label>
                <Input
                  id="fe-venue"
                  value={venue}
                  onChange={(e) => setVenue(e.target.value)}
                  placeholder="e.g. Chapel Annex, Behind Faculty of Science"
                  className="mt-1 bg-white"
                />
              </div>
              <div>
                <Label htmlFor="fe-notes">Directions / Landmark Notes</Label>
                <Input
                  id="fe-notes"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="e.g. Opposite Main Gate shuttle stand"
                  className="mt-1 bg-white"
                />
              </div>
            </div>

            <div className="space-y-2.5">
              {schedules.map((row, idx) => (
                <div
                  key={`sched-${idx}`}
                  className="grid gap-2.5 rounded-xl border border-[var(--border-subtle)] bg-white p-3 sm:grid-cols-12"
                >
                  <div className="sm:col-span-3">
                    <Label htmlFor={`sc-label-${idx}`}>Activity / Service</Label>
                    <Input
                      id={`sc-label-${idx}`}
                      value={row.label}
                      onChange={(e) =>
                        setSchedules((prev) =>
                          prev.map((s, i) => (i === idx ? { ...s, label: e.target.value } : s)),
                        )
                      }
                      placeholder="Bible Study"
                      className="mt-1 min-h-10 text-sm"
                    />
                  </div>
                  <div className="sm:col-span-3">
                    <Label htmlFor={`sc-day-${idx}`}>Day(s)</Label>
                    <Input
                      id={`sc-day-${idx}`}
                      value={row.day}
                      onChange={(e) =>
                        setSchedules((prev) =>
                          prev.map((s, i) => (i === idx ? { ...s, day: e.target.value } : s)),
                        )
                      }
                      placeholder="Wednesdays"
                      className="mt-1 min-h-10 text-sm"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <Label htmlFor={`sc-time-${idx}`}>Time</Label>
                    <Input
                      id={`sc-time-${idx}`}
                      value={row.time}
                      onChange={(e) =>
                        setSchedules((prev) =>
                          prev.map((s, i) => (i === idx ? { ...s, time: e.target.value } : s)),
                        )
                      }
                      placeholder="5:00 PM"
                      className="mt-1 min-h-10 text-sm"
                    />
                  </div>
                  <div className="sm:col-span-3">
                    <Label htmlFor={`sc-venue-${idx}`}>Venue (if different)</Label>
                    <Input
                      id={`sc-venue-${idx}`}
                      value={row.venue}
                      onChange={(e) =>
                        setSchedules((prev) =>
                          prev.map((s, i) => (i === idx ? { ...s, venue: e.target.value } : s)),
                        )
                      }
                      placeholder="Optional"
                      className="mt-1 min-h-10 text-sm"
                    />
                  </div>
                  <div className="flex items-end justify-end sm:col-span-1">
                    <button
                      type="button"
                      disabled={schedules.length <= 1}
                      onClick={() => setSchedules((prev) => prev.filter((_, i) => i !== idx))}
                      aria-label={`Remove schedule ${idx + 1}`}
                      className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-red-200 text-red-700 hover:bg-red-50 disabled:opacity-35"
                    >
                      <Trash2 className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </fieldset>

          <fieldset className="space-y-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-ivory)] p-4">
            <legend className="px-1 text-sm font-bold text-[var(--brand-navy)]">
              Public Contact Channels (Shown to Students)
            </legend>
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <Label htmlFor="fe-wa">WhatsApp Link (https://wa.me/...)</Label>
                <Input
                  id="fe-wa"
                  type="url"
                  value={whatsappUrl}
                  onChange={(e) => setWhatsappUrl(e.target.value)}
                  placeholder="https://wa.me/2348012345678"
                  className="mt-1 bg-white"
                />
              </div>
              <div>
                <Label htmlFor="fe-phone">Phone Number</Label>
                <Input
                  id="fe-phone"
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="0803 123 4567"
                  className="mt-1 bg-white"
                />
              </div>
              <div>
                <Label htmlFor="fe-email">Fellowship Email</Label>
                <Input
                  id="fe-email"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="fsf.unilag@example.com"
                  className="mt-1 bg-white"
                />
              </div>
              <div>
                <Label htmlFor="fe-ig">Instagram URL</Label>
                <Input
                  id="fe-ig"
                  type="url"
                  value={instagram}
                  onChange={(e) => setInstagram(e.target.value)}
                  placeholder="https://instagram.com/..."
                  className="mt-1 bg-white"
                />
              </div>
              <div>
                <Label htmlFor="fe-fb">Facebook URL</Label>
                <Input
                  id="fe-fb"
                  type="url"
                  value={facebook}
                  onChange={(e) => setFacebook(e.target.value)}
                  placeholder="https://facebook.com/..."
                  className="mt-1 bg-white"
                />
              </div>
              <div>
                <Label htmlFor="fe-tg">Telegram URL</Label>
                <Input
                  id="fe-tg"
                  type="url"
                  value={telegram}
                  onChange={(e) => setTelegram(e.target.value)}
                  placeholder="https://t.me/..."
                  className="mt-1 bg-white"
                />
              </div>
            </div>
          </fieldset>

          <div className="grid gap-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-ivory)] p-4 sm:grid-cols-2">
            <div>
              <Label htmlFor="fe-status">Directory Visibility Status</Label>
              <select
                id="fe-status"
                value={status}
                onChange={(e) =>
                  setStatus(e.target.value as 'active' | 'pending_review' | 'inactive')
                }
                className="mt-1 min-h-11 w-full rounded-lg border border-slate-500 bg-white px-3 text-sm"
              >
                <option value="active">Active (Visible publicly)</option>
                <option value="pending_review">Pending Review (Hidden)</option>
                <option value="inactive">Inactive (Hidden)</option>
              </select>
            </div>

            {canVerify ? (
              <div className="flex items-end pb-2">
                <label className="inline-flex cursor-pointer items-center gap-2 text-sm font-semibold text-[var(--brand-navy)]">
                  <input
                    type="checkbox"
                    checked={verified}
                    onChange={(e) => setVerified(e.target.checked)}
                    className="h-4 w-4 accent-[var(--brand-navy)]"
                  />
                  <span>Mark as Verified NaFFS Chapter</span>
                </label>
              </div>
            ) : null}
          </div>

          <div className="flex flex-wrap justify-end gap-3 border-t border-[var(--border-subtle)] pt-4">
            <Button variant="secondary" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" disabled={saveMutation.isPending}>
              {saveMutation.isPending
                ? 'Saving…'
                : isEdit
                  ? 'Save Fellowship Changes'
                  : 'Create & Publish Fellowship'}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}

export default function AdminOrgsPage() {
  const queryClient = useQueryClient();
  const [activeTab, setActiveTab] = useState<'directory' | 'submissions' | 'requests'>('directory');
  const [selectedStateId, setSelectedStateId] = useState('');
  const [searchInput, setSearchInput] = useState('');
  const [appliedQuery, setAppliedQuery] = useState('');

  const [instModalOpen, setInstModalOpen] = useState(false);
  const [fellowModalOpen, setFellowModalOpen] = useState(false);
  const [editingFellowship, setEditingFellowship] = useState<FellowshipItem | null>(null);
  const [csvModalOpen, setCsvModalOpen] = useState(false);
  const [feedback, setFeedback] = useState<{ tone: 'success' | 'error'; text: string } | null>(
    null,
  );

  // Institution standalone modal state
  const [instName, setInstName] = useState('');
  const [instAbbr, setInstAbbr] = useState('');
  const [instStateId, setInstStateId] = useState('');
  const [instType, setInstType] = useState<string>('university');

  // CSV form state
  const [csvText, setCsvText] = useState(
    'stateSlug,institutionName,institutionSlug,institutionType,campusName,fellowshipSlug,days,time,venue,whatsappUrl,verified\nlagos,University of Lagos,unilag,university,Main Campus Akoka,akoka,Wednesdays,5:00 PM,Chapel Annex,https://wa.me/2348000000000,true',
  );

  const meQuery = useQuery({
    queryKey: ['auth', 'me'],
    queryFn: () => apiFetch<{ user: AuthMeUser }>('/auth/me'),
  });

  const statesQuery = useQuery({
    queryKey: ['admin', 'states'],
    queryFn: () => apiFetch<{ items: StateItem[] }>('/admin/orgs/states'),
  });

  const fellowshipsQuery = useQuery({
    queryKey: ['admin', 'fellowships', selectedStateId, appliedQuery],
    queryFn: () => {
      const params = new URLSearchParams({ limit: '60' });
      if (selectedStateId) params.set('stateId', selectedStateId);
      if (appliedQuery) params.set('q', appliedQuery);
      return apiFetch<{ items: FellowshipItem[] }>(`/admin/orgs/fellowships?${params.toString()}`);
    },
  });

  const submissionsQuery = useQuery({
    queryKey: ['admin', 'orgs', 'submissions'],
    queryFn: () => apiFetch<{ items: SubmissionItem[] }>('/admin/orgs/submissions'),
  });

  const requestsQuery = useQuery({
    queryKey: ['admin', 'orgs', 'connection-requests'],
    queryFn: () =>
      apiFetch<{ items: ConnectionRequestItem[] }>('/admin/orgs/connection-requests'),
  });

  const userRoles = meQuery.data?.user.roles ?? [];
  const canWriteNational = hasPermission(userRoles, 'orgs:write', 'national');
  const canWriteAny = hasPermission(userRoles, 'orgs:write');
  const canVerifyAny = hasPermission(userRoles, 'orgs:verify');

  const seedStatesMutation = useMutation({
    mutationFn: () =>
      apiFetch<{ total: number; upserted: number }>('/admin/orgs/states/seed', {
        method: 'POST',
        body: JSON.stringify({}),
      }),
    onSuccess: async (res) => {
      await revalidateOrgsCache();
      setFeedback({
        tone: 'success',
        text: `Seeded ${res.total} Nigerian states (${res.upserted} new).`,
      });
      void queryClient.invalidateQueries({ queryKey: ['admin', 'states'] });
    },
    onError: (err) => {
      setFeedback({
        tone: 'error',
        text: err instanceof ApiClientError ? err.message : 'Failed to seed states.',
      });
    },
  });

  const createInstitutionMutation = useMutation({
    mutationFn: () =>
      apiFetch('/admin/orgs/institutions', {
        method: 'POST',
        body: JSON.stringify({
          name: instName,
          slug: slugifyClient(instName),
          abbreviation: instAbbr.trim() ? instAbbr.trim().toUpperCase() : undefined,
          stateId: instStateId,
          type: instType,
          verified: false,
        }),
      }),
    onSuccess: async () => {
      await revalidateOrgsCache();
      setFeedback({ tone: 'success', text: 'Institution created.' });
      setInstName('');
      setInstAbbr('');
      setInstModalOpen(false);
      void queryClient.invalidateQueries({ queryKey: ['admin', 'institutions'] });
    },
    onError: (err) => {
      setFeedback({
        tone: 'error',
        text: err instanceof ApiClientError ? err.message : 'Failed to create institution.',
      });
    },
  });

  const toggleVerifyMutation = useMutation({
    mutationFn: (payload: { id: string; verified: boolean }) =>
      apiFetch(`/admin/orgs/fellowships/${payload.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ verified: payload.verified }),
      }),
    onSuccess: async (_res, vars) => {
      await revalidateOrgsCache(vars.id);
      void queryClient.invalidateQueries({ queryKey: ['admin', 'fellowships'] });
    },
    onError: (err) => {
      setFeedback({
        tone: 'error',
        text: err instanceof ApiClientError ? err.message : 'Verification update failed.',
      });
    },
  });

  const importCsvMutation = useMutation({
    mutationFn: () =>
      apiFetch<{
        processedRows: number;
        createdInstitutions: number;
        createdFellowships: number;
        updatedFellowships: number;
        errors: Array<{ row: number; reason: string }>;
      }>('/admin/orgs/import-csv', {
        method: 'POST',
        body: JSON.stringify({ csv: csvText }),
      }),
    onSuccess: async (summary) => {
      await revalidateOrgsCache();
      setFeedback({
        tone: 'success',
        text: `Imported ${summary.processedRows} row(s): ${summary.createdInstitutions} new institutions, ${summary.createdFellowships} created, ${summary.updatedFellowships} updated (${summary.errors.length} errors).`,
      });
      setCsvModalOpen(false);
      void queryClient.invalidateQueries({ queryKey: ['admin'] });
    },
    onError: (err) => {
      setFeedback({
        tone: 'error',
        text: err instanceof ApiClientError ? err.message : 'CSV import failed.',
      });
    },
  });

  const approveSubMutation = useMutation({
    mutationFn: (id: string) =>
      apiFetch(`/admin/orgs/submissions/${id}/approve`, {
        method: 'POST',
        body: JSON.stringify({ verify: canVerifyAny }),
      }),
    onSuccess: async () => {
      await revalidateOrgsCache();
      setFeedback({
        tone: 'success',
        text: 'Campus submission approved and published to Find a Fellowship.',
      });
      void queryClient.invalidateQueries({ queryKey: ['admin'] });
    },
    onError: (err) => {
      setFeedback({
        tone: 'error',
        text: err instanceof ApiClientError ? err.message : 'Could not approve submission.',
      });
    },
  });

  const rejectSubMutation = useMutation({
    mutationFn: (id: string) =>
      apiFetch(`/admin/orgs/submissions/${id}/reject`, {
        method: 'POST',
        body: JSON.stringify({}),
      }),
    onSuccess: () => {
      setFeedback({ tone: 'success', text: 'Campus submission marked as rejected.' });
      void queryClient.invalidateQueries({ queryKey: ['admin', 'orgs', 'submissions'] });
    },
    onError: (err) => {
      setFeedback({
        tone: 'error',
        text: err instanceof ApiClientError ? err.message : 'Could not reject submission.',
      });
    },
  });

  const updateRequestStatusMutation = useMutation({
    mutationFn: (vars: { id: string; status: 'new' | 'contacted' | 'resolved' }) =>
      apiFetch(`/admin/orgs/connection-requests/${vars.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status: vars.status }),
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['admin', 'orgs', 'connection-requests'] });
    },
  });

  function handleSearchSubmit(e: FormEvent) {
    e.preventDefault();
    setAppliedQuery(searchInput);
  }

  const columns: ColumnDef<FellowshipItem>[] = [
    {
      header: 'Institution',
      cell: ({ row }) => {
        const inst = row.original.institutionId;
        const name = typeof inst === 'string' ? inst : inst?.name;
        return <span className="font-semibold text-[var(--brand-navy)]">{name ?? '—'}</span>;
      },
    },
    {
      header: 'Campus / Chapter',
      cell: ({ row }) => row.original.campusName || row.original.slug,
    },
    {
      header: 'State',
      cell: ({ row }) => {
        const st = row.original.stateId;
        return typeof st === 'string' ? st : st?.name ?? '—';
      },
    },
    {
      header: 'Verified',
      cell: ({ row }) =>
        row.original.verified ? (
          <Badge tone="success">Verified</Badge>
        ) : (
          <Badge tone="warning">Unverified</Badge>
        ),
    },
    {
      header: 'Status',
      cell: ({ row }) => <Badge tone="neutral">{row.original.status}</Badge>,
    },
    {
      header: 'Actions',
      cell: ({ row }) => (
        <div className="flex flex-wrap items-center gap-1.5">
          {canWriteAny ? (
            <Button
              variant="secondary"
              className="min-h-9 px-2.5 py-1 text-xs"
              onClick={() => {
                setEditingFellowship(row.original);
                setFellowModalOpen(true);
              }}
            >
              <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
              Edit
            </Button>
          ) : null}

          {canVerifyAny ? (
            <Button
              variant="secondary"
              className="min-h-9 px-2.5 py-1 text-xs"
              onClick={() =>
                toggleVerifyMutation.mutate({
                  id: row.original._id,
                  verified: !row.original.verified,
                })
              }
            >
              <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
              {row.original.verified ? 'Unverify' : 'Verify'}
            </Button>
          ) : null}

          {row.original.status === 'active' ? (
            <Link
              href={`/fellowships/${row.original._id}`}
              target="_blank"
              className="inline-flex min-h-9 items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-ivory)] px-2.5 py-1 text-xs font-semibold text-[var(--brand-navy)] hover:bg-[var(--surface-muted)]"
            >
              View
              <ExternalLink className="h-3 w-3" aria-hidden="true" />
            </Link>
          ) : null}
        </div>
      ),
    },
  ];

  const states = statesQuery.data?.items ?? [];
  const fellowships = fellowshipsQuery.data?.items ?? [];
  const submissions = submissionsQuery.data?.items ?? [];
  const connectionRequests = requestsQuery.data?.items ?? [];
  const pendingSubCount = submissions.filter((s) => s.status === 'pending').length;
  const newReqCount = connectionRequests.filter((r) => r.status === 'new').length;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 tabIndex={-1} className="text-2xl font-bold text-[var(--brand-navy)]">
            States, Institutions &amp; Fellowships
          </h1>
          <p className="mt-1 text-sm text-[var(--text-secondary)]">
            Add or edit campus chapters, review missing campus submissions, and respond to student
            connection requests ({states.length} states loaded).
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          {canWriteNational ? (
            <>
              <Button
                variant="secondary"
                onClick={() => seedStatesMutation.mutate()}
                disabled={seedStatesMutation.isPending}
              >
                Seed 37 States
              </Button>
              <Button variant="secondary" onClick={() => setCsvModalOpen(true)}>
                <Upload className="h-4 w-4" aria-hidden="true" />
                Import CSV
              </Button>
            </>
          ) : null}
          {canWriteAny ? (
            <>
              <Button variant="secondary" onClick={() => setInstModalOpen(true)}>
                <Plus className="h-4 w-4" aria-hidden="true" />
                New Institution
              </Button>
              <Button
                onClick={() => {
                  setEditingFellowship(null);
                  setFellowModalOpen(true);
                }}
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                New Fellowship
              </Button>
            </>
          ) : null}
        </div>
      </div>

      {feedback ? (
        <div
          role={feedback.tone === 'error' ? 'alert' : 'status'}
          className={`flex items-center justify-between gap-3 rounded-xl border p-3.5 text-sm font-medium ${
            feedback.tone === 'error'
              ? 'border-red-300 bg-red-50 text-red-900'
              : 'border-emerald-300 bg-emerald-50 text-emerald-900'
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

      {/* Workspace Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-[var(--border-subtle)] pb-3">
        <button
          type="button"
          onClick={() => setActiveTab('directory')}
          className={`inline-flex min-h-10 items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold transition-colors ${
            activeTab === 'directory'
              ? 'bg-[var(--brand-navy)] text-white'
              : 'border border-[var(--border-subtle)] bg-white text-[var(--text-secondary)] hover:bg-[var(--surface-muted)]'
          }`}
        >
          <Building2 className="h-4 w-4" aria-hidden="true" />
          Fellowships ({fellowships.length})
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('submissions')}
          className={`inline-flex min-h-10 items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold transition-colors ${
            activeTab === 'submissions'
              ? 'bg-[var(--brand-navy)] text-white'
              : 'border border-[var(--border-subtle)] bg-white text-[var(--text-secondary)] hover:bg-[var(--surface-muted)]'
          }`}
        >
          <Inbox className="h-4 w-4" aria-hidden="true" />
          Missing Campus Queue
          {pendingSubCount > 0 ? (
            <span className="rounded-full bg-[var(--brand-amber-bright)] px-2 py-0.5 text-[11px] font-bold text-[var(--brand-navy)]">
              {pendingSubCount}
            </span>
          ) : null}
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('requests')}
          className={`inline-flex min-h-10 items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold transition-colors ${
            activeTab === 'requests'
              ? 'bg-[var(--brand-navy)] text-white'
              : 'border border-[var(--border-subtle)] bg-white text-[var(--text-secondary)] hover:bg-[var(--surface-muted)]'
          }`}
        >
          <MessageSquareHeart className="h-4 w-4" aria-hidden="true" />
          Connection Requests
          {newReqCount > 0 ? (
            <span className="rounded-full bg-[var(--brand-amber-bright)] px-2 py-0.5 text-[11px] font-bold text-[var(--brand-navy)]">
              {newReqCount}
            </span>
          ) : null}
        </button>
      </div>

      {/* TAB 1: FELLOWSHIPS DIRECTORY */}
      {activeTab === 'directory' ? (
        <Card className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <CardTitle>Campus Fellowships Directory</CardTitle>
              <CardDescription>
                Filter by state or search across institutions and campus chapters.
              </CardDescription>
            </div>
            <Link
              href="/fellowships"
              target="_blank"
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--brand-amber)] hover:underline"
            >
              Open Public Directory
              <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          </div>

          <search>
            <form
              onSubmit={handleSearchSubmit}
              className="grid gap-3 sm:grid-cols-[220px_1fr_auto]"
            >
              <div>
                <Label htmlFor="state-filter">State</Label>
                <select
                  id="state-filter"
                  value={selectedStateId}
                  onChange={(e) => setSelectedStateId(e.target.value)}
                  className="mt-1 min-h-12 w-full rounded-lg border border-slate-500 bg-white px-3 text-base"
                >
                  <option value="">All 37 States</option>
                  {states.map((st) => (
                    <option key={st._id} value={st._id}>
                      {st.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <Label htmlFor="org-search">Search campus or institution</Label>
                <Input
                  id="org-search"
                  value={searchInput}
                  onChange={(e) => setSearchInput(e.target.value)}
                  placeholder="e.g. UNILAG, Akoka, UI..."
                  className="mt-1"
                />
              </div>

              <div className="flex items-end">
                <Button type="submit" variant="secondary" className="w-full sm:w-auto">
                  Filter
                </Button>
              </div>
            </form>
          </search>

          <DataTable
            columns={columns}
            data={fellowships}
            caption="Campus fellowships directory"
            emptyMessage="No fellowships match the current filter. Click 'New Fellowship' or 'Import CSV' to add chapters."
          />
        </Card>
      ) : null}

      {/* TAB 2: MISSING CAMPUS SUBMISSIONS */}
      {activeTab === 'submissions' ? (
        <div className="space-y-3">
          {submissions.length === 0 ? (
            <Card className="py-10 text-center">
              <p className="text-sm font-medium text-[var(--text-secondary)]">
                No missing campus submissions yet. When students or leaders submit a missing campus
                from /fellowships, it appears here for 1-click approval.
              </p>
            </Card>
          ) : (
            submissions.map((sub) => (
              <Card key={sub._id} className="space-y-3">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge
                        tone={
                          sub.status === 'approved'
                            ? 'success'
                            : sub.status === 'rejected'
                              ? 'danger'
                              : 'warning'
                        }
                      >
                        {sub.status}
                      </Badge>
                      <Badge tone="neutral">{sub.stateId?.name ?? 'Nigeria'}</Badge>
                      <Badge tone="neutral">{sub.institutionType.replace(/_/g, ' ')}</Badge>
                    </div>
                    <h3 className="text-base font-bold text-[var(--brand-navy)]">
                      {sub.institutionName}
                      {sub.campusName ? ` — ${sub.campusName}` : ''}
                    </h3>
                    {sub.meetingSummary ? (
                      <p className="text-sm text-[var(--text-secondary)]">{sub.meetingSummary}</p>
                    ) : null}
                    <p className="text-xs text-[var(--text-secondary)]">
                      Submitted by <strong>{sub.contactName}</strong> · Contact:{' '}
                      <strong>{sub.contactChannel}</strong>
                    </p>
                  </div>

                  {canWriteAny && sub.status === 'pending' ? (
                    <div className="flex flex-wrap items-center gap-2">
                      <Button
                        disabled={approveSubMutation.isPending}
                        onClick={() => approveSubMutation.mutate(sub._id)}
                        className="min-h-10 px-3.5 text-xs"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                        Approve &amp; Publish
                      </Button>
                      <Button
                        variant="secondary"
                        disabled={rejectSubMutation.isPending}
                        onClick={() => rejectSubMutation.mutate(sub._id)}
                        className="min-h-10 px-3 text-xs text-red-800"
                      >
                        <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
                        Reject
                      </Button>
                    </div>
                  ) : null}
                </div>
              </Card>
            ))
          )}
        </div>
      ) : null}

      {/* TAB 3: STUDENT CONNECTION REQUESTS */}
      {activeTab === 'requests' ? (
        <div className="space-y-3">
          {connectionRequests.length === 0 ? (
            <Card className="py-10 text-center">
              <p className="text-sm font-medium text-[var(--text-secondary)]">
                No student connection requests yet. Requests auto-purge after 90 days under NDPA
                2023.
              </p>
            </Card>
          ) : (
            connectionRequests.map((req) => {
              const instName = req.fellowshipId?.institutionId?.name ?? 'Campus Fellowship';
              const campus = req.fellowshipId?.campusName;
              return (
                <Card key={req._id} className="space-y-3">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge
                          tone={
                            req.status === 'resolved'
                              ? 'success'
                              : req.status === 'contacted'
                                ? 'navy'
                                : 'warning'
                          }
                        >
                          {req.status}
                        </Badge>
                        <Badge tone="neutral">{req.stateId?.name ?? 'Nigeria'}</Badge>
                        <span className="text-xs font-semibold text-[var(--brand-navy)]">
                          {instName}
                          {campus ? ` (${campus})` : ''}
                        </span>
                      </div>
                      <h3 className="text-base font-bold text-[var(--text-primary)]">
                        {req.studentName}{' '}
                        <span className="font-mono text-sm font-semibold text-[var(--brand-amber)]">
                          · {req.contact}
                        </span>
                      </h3>
                      {req.message ? (
                        <p className="text-sm text-[var(--text-secondary)]">{req.message}</p>
                      ) : null}
                    </div>

                    {canWriteAny ? (
                      <div className="flex flex-wrap gap-2">
                        {req.status === 'new' ? (
                          <Button
                            variant="secondary"
                            onClick={() =>
                              updateRequestStatusMutation.mutate({
                                id: req._id,
                                status: 'contacted',
                              })
                            }
                            className="min-h-9 px-3 text-xs"
                          >
                            Mark Contacted
                          </Button>
                        ) : null}
                        {req.status !== 'resolved' ? (
                          <Button
                            onClick={() =>
                              updateRequestStatusMutation.mutate({
                                id: req._id,
                                status: 'resolved',
                              })
                            }
                            className="min-h-9 px-3 text-xs"
                          >
                            Mark Resolved
                          </Button>
                        ) : null}
                      </div>
                    ) : null}
                  </div>
                </Card>
              );
            })
          )}
        </div>
      ) : null}

      {/* New Institution Modal */}
      <ModalDialog
        open={instModalOpen}
        onClose={() => setInstModalOpen(false)}
        title="Add Institution"
        description="Register a tertiary institution under one of Nigeria's 37 states."
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            createInstitutionMutation.mutate();
          }}
          className="space-y-4"
        >
          <div>
            <Label htmlFor="inst-state">State</Label>
            <select
              id="inst-state"
              required
              value={instStateId}
              onChange={(e) => setInstStateId(e.target.value)}
              className="mt-1 min-h-12 w-full rounded-lg border border-slate-500 bg-white px-3 text-base"
            >
              <option value="">Select state...</option>
              {states.map((st) => (
                <option key={st._id} value={st._id}>
                  {st.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <Label htmlFor="inst-name">Institution Name</Label>
            <Input
              id="inst-name"
              required
              value={instName}
              onChange={(e) => setInstName(e.target.value)}
              placeholder="University of Ibadan"
              className="mt-1"
            />
          </div>
          <div>
            <Label htmlFor="inst-abbr">Common Abbreviation (optional)</Label>
            <Input
              id="inst-abbr"
              maxLength={24}
              value={instAbbr}
              onChange={(e) => setInstAbbr(e.target.value.toUpperCase())}
              placeholder="e.g. UI, OAU, UNILAG, LAUTECH"
              className="mt-1 font-mono uppercase"
            />
          </div>
          <div>
            <Label htmlFor="inst-type">Type</Label>
            <select
              id="inst-type"
              value={instType}
              onChange={(e) => setInstType(e.target.value)}
              className="mt-1 min-h-12 w-full rounded-lg border border-slate-500 bg-white px-3 text-base"
            >
              {InstitutionTypes.map((t) => (
                <option key={t} value={t}>
                  {t.replace(/_/g, ' ')}
                </option>
              ))}
            </select>
          </div>
          <Button type="submit" disabled={createInstitutionMutation.isPending} className="w-full">
            {createInstitutionMutation.isPending ? 'Saving…' : 'Create Institution'}
          </Button>
        </form>
      </ModalDialog>

      {/* Full Create / Edit Fellowship Modal */}
      {fellowModalOpen ? (
        <FellowshipEditorModal
          editing={editingFellowship}
          states={states}
          canVerify={canVerifyAny}
          onClose={() => {
            setFellowModalOpen(false);
            setEditingFellowship(null);
          }}
          onSaved={(msg) => {
            setFellowModalOpen(false);
            setEditingFellowship(null);
            setFeedback({ tone: 'success', text: msg });
            void queryClient.invalidateQueries({ queryKey: ['admin'] });
          }}
        />
      ) : null}

      {/* Bulk CSV Import Modal */}
      <ModalDialog
        open={csvModalOpen}
        onClose={() => setCsvModalOpen(false)}
        title="Bulk Import Institutions & Fellowships (CSV)"
        description="Paste CSV rows with stateSlug, institutionName, institutionSlug, campusName, and fellowshipSlug."
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            importCsvMutation.mutate();
          }}
          className="space-y-4"
        >
          <div>
            <Label htmlFor="csv-textarea">CSV Content</Label>
            <textarea
              id="csv-textarea"
              rows={8}
              required
              value={csvText}
              onChange={(e) => setCsvText(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-500 bg-white p-3 font-mono text-xs"
            />
          </div>
          <Button type="submit" disabled={importCsvMutation.isPending} className="w-full">
            {importCsvMutation.isPending ? 'Importing…' : 'Run CSV Import'}
          </Button>
        </form>
      </ModalDialog>
    </div>
  );
}
