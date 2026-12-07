'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { ColumnDef } from '@tanstack/react-table';
import { UserPlus } from 'lucide-react';
import { useState } from 'react';
import { ROLES, type RoleAssignment, type RoleName } from '@naffs/shared';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { DataTable } from '@/components/ui/data-table';
import { ModalDialog } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { ApiClientError, apiFetch } from '@/lib/api';

interface AdminUserRow {
  _id: string;
  name: string;
  email: string;
  status: 'invited' | 'active' | 'suspended';
  roles: RoleAssignment[];
}

export default function AdminUsersPage() {
  const queryClient = useQueryClient();
  const [inviteOpen, setInviteOpen] = useState(false);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<RoleName>('content_editor');
  const [scope, setScope] = useState('national');
  const [feedback, setFeedback] = useState<{ tone: 'success' | 'error'; text: string } | null>(null);

  const usersQuery = useQuery({
    queryKey: ['admin', 'users'],
    queryFn: () => apiFetch<{ items: AdminUserRow[] }>('/admin/users?limit=50'),
  });

  const statesQuery = useQuery({
    queryKey: ['admin', 'states'],
    queryFn: () => apiFetch<{ items: Array<{ _id: string; name: string }> }>('/admin/orgs/states'),
  });

  const inviteMutation = useMutation({
    mutationFn: () =>
      apiFetch('/admin/users/invite', {
        method: 'POST',
        body: JSON.stringify({
          name,
          email,
          roles: [{ role, scope }],
        }),
      }),
    onSuccess: () => {
      setFeedback({ tone: 'success', text: `Invitation created for ${email}.` });
      setName('');
      setEmail('');
      setInviteOpen(false);
      void queryClient.invalidateQueries({ queryKey: ['admin', 'users'] });
    },
    onError: (err) => {
      setFeedback({
        tone: 'error',
        text: err instanceof ApiClientError ? err.message : 'Failed to invite user.',
      });
    },
  });

  const statusMutation = useMutation({
    mutationFn: (payload: { id: string; status: 'active' | 'suspended' }) =>
      apiFetch(`/admin/users/${payload.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status: payload.status }),
      }),
    onSuccess: () => {
      setFeedback({ tone: 'success', text: 'User status updated.' });
      void queryClient.invalidateQueries({ queryKey: ['admin', 'users'] });
    },
    onError: (err) => {
      setFeedback({
        tone: 'error',
        text: err instanceof ApiClientError ? err.message : 'Failed to update user.',
      });
    },
  });

  const columns: ColumnDef<AdminUserRow>[] = [
    {
      header: 'Name',
      cell: ({ row }) => <span className="font-semibold text-[var(--brand-navy)]">{row.original.name}</span>,
    },
    { header: 'Email', accessorKey: 'email' },
    {
      header: 'Roles & Scope',
      cell: ({ row }) => (
        <div className="flex flex-wrap gap-1.5">
          {row.original.roles.map((r, i) => (
            <Badge key={`${r.role}-${i}`} tone="navy">
              {r.role} · {r.scope}
            </Badge>
          ))}
        </div>
      ),
    },
    {
      header: 'Status',
      cell: ({ row }) => {
        const st = row.original.status;
        return (
          <Badge tone={st === 'active' ? 'success' : st === 'invited' ? 'warning' : 'danger'}>
            {st}
          </Badge>
        );
      },
    },
    {
      header: 'Actions',
      cell: ({ row }) => {
        if (row.original.status === 'invited') {
          return <span className="text-xs text-[var(--text-secondary)]">Pending invite</span>;
        }
        const nextStatus = row.original.status === 'active' ? 'suspended' : 'active';
        return (
          <Button
            variant="secondary"
            className="min-h-9 px-3 py-1 text-xs"
            onClick={() => statusMutation.mutate({ id: row.original._id, status: nextStatus })}
          >
            {nextStatus === 'suspended' ? 'Suspend' : 'Activate'}
          </Button>
        );
      },
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 tabIndex={-1} className="text-2xl font-bold text-[var(--brand-navy)]">
            Users & Scoped RBAC
          </h1>
          <p className="mt-1 text-sm text-[var(--text-secondary)]">
            Invite-only admin accounts with national, state, or institution scope enforcement.
          </p>
        </div>

        <Button onClick={() => setInviteOpen(true)}>
          <UserPlus className="h-4 w-4" aria-hidden="true" />
          Invite Admin
        </Button>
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

      <DataTable
        caption="Admin Users and Role Assignments"
        columns={columns}
        data={usersQuery.data?.items ?? []}
        emptyMessage={usersQuery.isLoading ? 'Loading users…' : 'No users found.'}
      />

      <ModalDialog
        open={inviteOpen}
        onClose={() => setInviteOpen(false)}
        title="Invite Admin User"
        description="Generates an expiring 72-hour invite link sent via the configured email provider."
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            inviteMutation.mutate();
          }}
          className="space-y-4"
        >
          <div>
            <Label htmlFor="inv-name">Full Name</Label>
            <Input
              id="inv-name"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="mt-1.5"
            />
          </div>
          <div>
            <Label htmlFor="inv-email">Email</Label>
            <Input
              id="inv-email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="mt-1.5"
            />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <Label htmlFor="inv-role">Role</Label>
              <select
                id="inv-role"
                value={role}
                onChange={(e) => setRole(e.target.value as RoleName)}
                className="mt-1.5 w-full min-h-12 rounded-lg border border-slate-500 bg-white px-3 text-base"
              >
                {ROLES.map((r) => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <Label htmlFor="inv-scope">Scope</Label>
              <select
                id="inv-scope"
                value={scope}
                onChange={(e) => setScope(e.target.value)}
                className="mt-1.5 w-full min-h-12 rounded-lg border border-slate-500 bg-white px-3 text-base"
              >
                <option value="national">national</option>
                {(statesQuery.data?.items ?? []).map((st) => (
                  <option key={st._id} value={`state:${st._id}`}>
                    state:{st.name}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div className="flex justify-end gap-3 pt-2">
            <Button variant="secondary" onClick={() => setInviteOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={inviteMutation.isPending}>
              Send Invite
            </Button>
          </div>
        </form>
      </ModalDialog>
    </div>
  );
}
