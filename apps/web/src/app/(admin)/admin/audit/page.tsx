'use client';

import { useQuery } from '@tanstack/react-query';
import type { ColumnDef } from '@tanstack/react-table';
import { Filter, RotateCcw } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { AdminPageHeader } from '@/components/admin/AdminUi';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { DataTable } from '@/components/ui/data-table';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { apiFetch } from '@/lib/api';

interface AuditRow {
  _id: string;
  actorEmail: string | null;
  action: string;
  entity: string;
  entityId: string;
  requestId: string | null;
  at: string;
}

const ENTITY_CHIPS = [
  { label: 'All Activity', value: '' },
  { label: 'Users', value: 'user' },
  { label: 'Events', value: 'event' },
  { label: 'Registrations', value: 'registration' },
  { label: 'Fellowships', value: 'fellowship' },
  { label: 'Sermons', value: 'sermon' },
  { label: 'Gallery', value: 'gallery_album' },
  { label: 'CMS Pages', value: 'cms_page' },
  { label: 'Hero', value: 'hero_config' },
] as const;

function formatActionLabel(action: string): string {
  return action
    .replace(/[._-]+/g, ' ')
    .replace(/\b\w/g, (ch) => ch.toUpperCase());
}

function actionTone(action: string): 'success' | 'warning' | 'danger' | 'navy' {
  const lower = action.toLowerCase();
  if (lower.includes('delete') || lower.includes('reject') || lower.includes('suspend')) {
    return 'danger';
  }
  if (lower.includes('create') || lower.includes('approve') || lower.includes('publish')) {
    return 'success';
  }
  if (lower.includes('update') || lower.includes('archive') || lower.includes('toggle')) {
    return 'warning';
  }
  return 'navy';
}

export default function AdminAuditPage() {
  const [entityInput, setEntityInput] = useState('');
  const [appliedEntity, setAppliedEntity] = useState('');

  const auditQuery = useQuery({
    queryKey: ['admin', 'audit', appliedEntity],
    queryFn: () => {
      const params = new URLSearchParams({ limit: '50' });
      if (appliedEntity.trim()) params.set('entity', appliedEntity.trim());
      return apiFetch<{ items: AuditRow[] }>(`/admin/audit-logs?${params.toString()}`);
    },
  });

  function selectChip(value: string) {
    setEntityInput(value);
    setAppliedEntity(value);
  }

  function onFilterSubmit(e: FormEvent) {
    e.preventDefault();
    setAppliedEntity(entityInput.trim());
  }

  const columns: ColumnDef<AuditRow>[] = [
    {
      header: 'When',
      cell: ({ row }) => (
        <span className="whitespace-nowrap text-xs font-medium text-[var(--text-secondary)]">
          {new Date(row.original.at).toLocaleString('en-NG', {
            month: 'short',
            day: 'numeric',
            hour: '2-digit',
            minute: '2-digit',
          })}
        </span>
      ),
    },
    {
      header: 'Admin',
      cell: ({ row }) => (
        <span className="text-sm font-medium text-[var(--brand-navy)]">
          {row.original.actorEmail ?? 'System'}
        </span>
      ),
    },
    {
      header: 'Action',
      cell: ({ row }) => (
        <Badge tone={actionTone(row.original.action)}>
          {formatActionLabel(row.original.action)}
        </Badge>
      ),
    },
    {
      header: 'Record',
      cell: ({ row }) => (
        <div className="min-w-0">
          <span className="text-xs font-semibold uppercase tracking-wide text-[var(--text-secondary)]">
            {row.original.entity.replace(/_/g, ' ')}
          </span>
          <p className="truncate font-mono text-[11px] text-[var(--text-secondary)]">
            {row.original.entityId}
          </p>
        </div>
      ),
    },
    {
      header: 'Trace ID',
      cell: ({ row }) => (
        <code className="text-[11px] text-[var(--text-secondary)]">
          {row.original.requestId ? row.original.requestId.slice(0, 12) : '—'}
        </code>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <AdminPageHeader
        eyebrow="Governance & Security"
        title="Audit Log"
        description="Complete chronological trail of admin sign-ins, role updates, event changes, fellowship approvals, and media uploads."
      />

      <Card className="space-y-4">
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)]">
            <Filter className="h-3.5 w-3.5" aria-hidden="true" />
            Quick Filter
          </span>
          {ENTITY_CHIPS.map((chip) => {
            const active = appliedEntity === chip.value;
            return (
              <button
                key={chip.label}
                type="button"
                onClick={() => selectChip(chip.value)}
                className={`cursor-pointer rounded-full px-3 py-1.5 text-xs font-semibold transition-colors ${
                  active
                    ? 'bg-[var(--brand-navy)] text-white shadow-2xs'
                    : 'border border-[var(--border-subtle)] bg-[var(--surface-ivory)] text-[var(--text-secondary)] hover:border-[var(--brand-navy)]/30 hover:text-[var(--brand-navy)]'
                }`}
              >
                {chip.label}
              </button>
            );
          })}
        </div>

        <search>
          <form onSubmit={onFilterSubmit} className="flex flex-wrap items-end gap-3 border-t border-[var(--border-subtle)] pt-4">
            <div className="min-w-[220px] flex-1">
              <Label htmlFor="audit-entity" className="text-xs">
                Custom Entity Key (optional)
              </Label>
              <Input
                id="audit-entity"
                value={entityInput}
                onChange={(e) => setEntityInput(e.target.value)}
                placeholder="e.g. state, institution, media_highlight, hero_spotlight"
                className="mt-1"
              />
            </div>
            <Button type="submit" variant="secondary">
              Apply Filter
            </Button>
            {appliedEntity ? (
              <Button
                type="button"
                variant="secondary"
                onClick={() => selectChip('')}
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                Reset
              </Button>
            ) : null}
          </form>
        </search>
      </Card>

      <DataTable
        caption="Admin Audit Log Entries"
        columns={columns}
        data={auditQuery.data?.items ?? []}
        emptyMessage={auditQuery.isLoading ? 'Loading audit trail…' : 'No audit events match this filter.'}
      />
    </div>
  );
}
