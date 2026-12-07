'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { ColumnDef } from '@tanstack/react-table';
import { CheckCircle2, Plus, Upload } from 'lucide-react';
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

interface FellowshipItem {
  _id: string;
  slug: string;
  campusName: string | null;
  verified: boolean;
  status: 'active' | 'pending_review' | 'inactive';
  stateId: { _id: string; name: string; slug: string } | string;
  institutionId: { _id: string; name: string; slug: string; type: string } | string;
  meetingInfo?: { days?: string | null; time?: string | null; venue?: string | null };
}

function slugifyClient(val: string): string {
  return val
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export default function AdminOrgsPage() {
  const queryClient = useQueryClient();
  const [selectedStateId, setSelectedStateId] = useState('');
  const [searchInput, setSearchInput] = useState('');
  const [appliedQuery, setAppliedQuery] = useState('');

  const [instModalOpen, setInstModalOpen] = useState(false);
  const [fellowModalOpen, setFellowModalOpen] = useState(false);
  const [csvModalOpen, setCsvModalOpen] = useState(false);
  const [feedback, setFeedback] = useState<{ tone: 'success' | 'error'; text: string } | null>(null);

  // Institution form state
  const [instName, setInstName] = useState('');
  const [instStateId, setInstStateId] = useState('');
  const [instType, setInstType] = useState<string>('university');

  // Fellowship form state
  const [fellowStateId, setFellowStateId] = useState('');
  const [fellowInstId, setFellowInstId] = useState('');
  const [fellowCampus, setFellowCampus] = useState('');
  const [fellowSlug, setFellowSlug] = useState('');
  const [fellowDays, setFellowDays] = useState('');
  const [fellowTime, setFellowTime] = useState('');
  const [fellowVenue, setFellowVenue] = useState('');
  const [fellowWhatsapp, setFellowWhatsapp] = useState('');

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

  const institutionsQuery = useQuery({
    queryKey: ['admin', 'institutions', fellowStateId || selectedStateId],
    queryFn: () => {
      const stateFilter = fellowStateId || selectedStateId;
      const params = new URLSearchParams({ limit: '100' });
      if (stateFilter) params.set('stateId', stateFilter);
      return apiFetch<{ items: InstitutionItem[] }>(`/admin/orgs/institutions?${params.toString()}`);
    },
  });

  const fellowshipsQuery = useQuery({
    queryKey: ['admin', 'fellowships', selectedStateId, appliedQuery],
    queryFn: () => {
      const params = new URLSearchParams({ limit: '50' });
      if (selectedStateId) params.set('stateId', selectedStateId);
      if (appliedQuery) params.set('q', appliedQuery);
      return apiFetch<{ items: FellowshipItem[] }>(`/admin/orgs/fellowships?${params.toString()}`);
    },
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
    onSuccess: (res) => {
      setFeedback({ tone: 'success', text: `Seeded ${res.total} Nigerian states (${res.upserted} new).` });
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
          stateId: instStateId,
          type: instType,
          verified: false,
        }),
      }),
    onSuccess: () => {
      setFeedback({ tone: 'success', text: 'Institution created.' });
      setInstName('');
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

  const createFellowshipMutation = useMutation({
    mutationFn: () =>
      apiFetch('/admin/orgs/fellowships', {
        method: 'POST',
        body: JSON.stringify({
          stateId: fellowStateId,
          institutionId: fellowInstId,
          campusName: fellowCampus || undefined,
          slug: slugifyClient(fellowSlug || fellowCampus || 'main-campus'),
          meetingInfo: {
            days: fellowDays || undefined,
            time: fellowTime || undefined,
            venue: fellowVenue || undefined,
          },
          publicChannels: {
            whatsappUrl: fellowWhatsapp || undefined,
          },
          verified: false,
          status: 'active',
        }),
      }),
    onSuccess: () => {
      setFeedback({ tone: 'success', text: 'Campus fellowship created.' });
      setFellowCampus('');
      setFellowSlug('');
      setFellowModalOpen(false);
      void queryClient.invalidateQueries({ queryKey: ['admin', 'fellowships'] });
    },
    onError: (err) => {
      setFeedback({
        tone: 'error',
        text: err instanceof ApiClientError ? err.message : 'Failed to create fellowship.',
      });
    },
  });

  const toggleVerifyMutation = useMutation({
    mutationFn: (payload: { id: string; verified: boolean }) =>
      apiFetch(`/admin/orgs/fellowships/${payload.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ verified: payload.verified }),
      }),
    onSuccess: () => {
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
    onSuccess: (summary) => {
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
      cell: ({ row }) =>
        canVerifyAny ? (
          <Button
            variant="secondary"
            className="min-h-9 px-3 py-1 text-xs"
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
        ) : (
          <span className="text-xs text-[var(--text-secondary)]">Read-only</span>
        ),
    },
  ];

  const states = statesQuery.data?.items ?? [];
  const institutions = institutionsQuery.data?.items ?? [];
  const fellowships = fellowshipsQuery.data?.items ?? [];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 tabIndex={-1} className="text-2xl font-bold text-[var(--brand-navy)]">
            States, Institutions & Fellowships
          </h1>
          <p className="mt-1 text-sm text-[var(--text-secondary)]">
            Multi-campus directory management ({states.length} states loaded).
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
              <Button onClick={() => setFellowModalOpen(true)}>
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
          className={
            feedback.tone === 'error'
              ? 'rounded-lg border border-red-300 bg-red-50 p-3 text-sm text-red-900'
              : 'rounded-lg border border-emerald-300 bg-emerald-50 p-3 text-sm text-emerald-900'
          }
        >
          {feedback.text}
        </div>
      ) : null}

      <Card>
        <CardTitle className="sr-only">Filter Fellowships</CardTitle>
        <CardDescription className="sr-only">
          Filter campus fellowships by state or search query.
        </CardDescription>
        <search>
          <form onSubmit={handleSearchSubmit} className="flex flex-wrap items-end gap-4">
            <div className="min-w-[200px] flex-1">
              <Label htmlFor="filter-state">State</Label>
              <select
                id="filter-state"
                value={selectedStateId}
                onChange={(e) => setSelectedStateId(e.target.value)}
                className="mt-1.5 w-full min-h-12 rounded-lg border border-slate-500 bg-white px-3 text-base"
              >
                <option value="">All states</option>
                {states.map((st) => (
                  <option key={st._id} value={st._id}>
                    {st.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="min-w-[220px] flex-1">
              <Label htmlFor="filter-query">Search institution or campus</Label>
              <Input
                id="filter-query"
                type="search"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder="e.g. Lagos, Idi-Araba"
                className="mt-1.5"
              />
            </div>

            <Button type="submit">Apply Filters</Button>
          </form>
        </search>
      </Card>

      <DataTable
        caption="Registered Campus Fellowships"
        columns={columns}
        data={fellowships}
        emptyMessage={
          fellowshipsQuery.isLoading
            ? 'Loading fellowships…'
            : 'No fellowships match your filters yet.'
        }
      />

      <ModalDialog
        open={instModalOpen}
        onClose={() => setInstModalOpen(false)}
        title="Add Institution"
        description="Register a tertiary institution under a Nigerian state."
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
              className="mt-1.5 w-full min-h-12 rounded-lg border border-slate-500 bg-white px-3 text-base"
            >
              <option value="">Select state…</option>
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
              className="mt-1.5"
            />
          </div>
          <div>
            <Label htmlFor="inst-type">Institution Type</Label>
            <select
              id="inst-type"
              value={instType}
              onChange={(e) => setInstType(e.target.value)}
              className="mt-1.5 w-full min-h-12 rounded-lg border border-slate-500 bg-white px-3 text-base"
            >
              {InstitutionTypes.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
          </div>
          <div className="flex justify-end gap-3 pt-2">
            <Button variant="secondary" onClick={() => setInstModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={createInstitutionMutation.isPending}>
              Create Institution
            </Button>
          </div>
        </form>
      </ModalDialog>

      <ModalDialog
        open={fellowModalOpen}
        onClose={() => setFellowModalOpen(false)}
        title="Add Campus Fellowship"
        description="Supports multiple campus chapters per institution."
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            createFellowshipMutation.mutate();
          }}
          className="space-y-4"
        >
          <div>
            <Label htmlFor="fel-state">State</Label>
            <select
              id="fel-state"
              required
              value={fellowStateId}
              onChange={(e) => {
                setFellowStateId(e.target.value);
                setFellowInstId('');
              }}
              className="mt-1.5 w-full min-h-12 rounded-lg border border-slate-500 bg-white px-3 text-base"
            >
              <option value="">Select state…</option>
              {states.map((st) => (
                <option key={st._id} value={st._id}>
                  {st.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <Label htmlFor="fel-inst">Institution</Label>
            <select
              id="fel-inst"
              required
              value={fellowInstId}
              onChange={(e) => setFellowInstId(e.target.value)}
              className="mt-1.5 w-full min-h-12 rounded-lg border border-slate-500 bg-white px-3 text-base"
            >
              <option value="">Select institution…</option>
              {institutions.map((inst) => (
                <option key={inst._id} value={inst._id}>
                  {inst.name}
                </option>
              ))}
            </select>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <Label htmlFor="fel-campus">Campus Name (optional)</Label>
              <Input
                id="fel-campus"
                value={fellowCampus}
                onChange={(e) => setFellowCampus(e.target.value)}
                placeholder="e.g. Idi-Araba"
                className="mt-1.5"
              />
            </div>
            <div>
              <Label htmlFor="fel-slug">Chapter Slug</Label>
              <Input
                id="fel-slug"
                value={fellowSlug}
                onChange={(e) => setFellowSlug(e.target.value)}
                placeholder="main-campus"
                className="mt-1.5"
              />
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <div>
              <Label htmlFor="fel-days">Days</Label>
              <Input
                id="fel-days"
                value={fellowDays}
                onChange={(e) => setFellowDays(e.target.value)}
                placeholder="Wednesdays"
                className="mt-1.5"
              />
            </div>
            <div>
              <Label htmlFor="fel-time">Time</Label>
              <Input
                id="fel-time"
                value={fellowTime}
                onChange={(e) => setFellowTime(e.target.value)}
                placeholder="5:00 PM"
                className="mt-1.5"
              />
            </div>
            <div>
              <Label htmlFor="fel-venue">Venue</Label>
              <Input
                id="fel-venue"
                value={fellowVenue}
                onChange={(e) => setFellowVenue(e.target.value)}
                placeholder="Chapel Hall"
                className="mt-1.5"
              />
            </div>
          </div>

          <div>
            <Label htmlFor="fel-wa">Official WhatsApp Link (optional)</Label>
            <Input
              id="fel-wa"
              type="url"
              value={fellowWhatsapp}
              onChange={(e) => setFellowWhatsapp(e.target.value)}
              placeholder="https://wa.me/234..."
              className="mt-1.5"
            />
          </div>

          <div className="flex justify-end gap-3 pt-2">
            <Button variant="secondary" onClick={() => setFellowModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={createFellowshipMutation.isPending}>
              Create Fellowship
            </Button>
          </div>
        </form>
      </ModalDialog>

      <ModalDialog
        open={csvModalOpen}
        onClose={() => setCsvModalOpen(false)}
        title="Import Fellowships CSV"
        description="Paste verified rows with headers (stateSlug, institutionName, campusName, fellowshipSlug, days, time, venue, whatsappUrl, verified)."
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
              value={csvText}
              onChange={(e) => setCsvText(e.target.value)}
              className="mt-1.5 w-full rounded-lg border border-slate-500 p-3 font-mono text-xs"
            />
          </div>
          <div className="flex justify-end gap-3">
            <Button variant="secondary" onClick={() => setCsvModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={importCsvMutation.isPending}>
              Run CSV Import
            </Button>
          </div>
        </form>
      </ModalDialog>
    </div>
  );
}
