'use client';

import { useQuery } from '@tanstack/react-query';
import type { ColumnDef } from '@tanstack/react-table';
import { useState, type FormEvent } from 'react';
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

  function onFilterSubmit(e: FormEvent) {
    e.preventDefault();
    setAppliedEntity(entityInput);
  }

  const columns: ColumnDef<AuditRow>[] = [
    {
      header: 'Timestamp',
      cell: ({ row }) => new Date(row.original.at).toLocaleString(),
    },
    {
      header: 'Actor',
      cell: ({ row }) => row.original.actorEmail ?? 'system',
    },
    {
      header: 'Action',
      cell: ({ row }) => <Badge tone="navy">{row.original.action}</Badge>,
    },
    {
      header: 'Target',
      cell: ({ row }) => `${row.original.entity}:${row.original.entityId}`,
    },
    {
      header: 'Request ID',
      cell: ({ row }) => (
        <code className="text-xs text-[var(--text-secondary)]">
          {row.original.requestId ?? '—'}
        </code>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h1 tabIndex={-1} className="text-2xl font-bold text-[var(--brand-navy)]">
          Audit Log
        </h1>
        <p className="mt-1 text-sm text-[var(--text-secondary)]">
          Append-only record of admin authentications, role updates, org writes, and upload signatures.
        </p>
      </div>

      <Card>
        <search>
          <form onSubmit={onFilterSubmit} className="flex flex-wrap items-end gap-4">
            <div className="min-w-[200px] flex-1">
              <Label htmlFor="audit-entity">Filter by Entity</Label>
              <Input
                id="audit-entity"
                value={entityInput}
                onChange={(e) => setEntityInput(e.target.value)}
                placeholder="e.g. user, state, institution, fellowship, media"
                className="mt-1.5"
              />
            </div>
            <Button type="submit">Apply Filter</Button>
          </form>
        </search>
      </Card>

      <DataTable
        caption="Admin Audit Log Entries"
        columns={columns}
        data={auditQuery.data?.items ?? []}
        emptyMessage={auditQuery.isLoading ? 'Loading audit trail…' : 'No audit events recorded.'}
      />
    </div>
  );
}
