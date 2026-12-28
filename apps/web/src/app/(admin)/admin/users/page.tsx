'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { ColumnDef } from '@tanstack/react-table';
import { Pencil, ShieldCheck, UserPlus } from 'lucide-react';
import { useMemo, useState } from 'react';
import {
  formatRoleLabel,
  formatScopeLabel,
  ROLE_DESCRIPTIONS,
  ROLES,
  type RbacScope,
  type RoleAssignment,
  type RoleName,
} from '@naffs/shared';
import { AdminAlertBanner, AdminPageHeader } from '@/components/admin/AdminUi';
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

const SELECT_CLASS =
  'mt-1.5 w-full min-h-11 rounded-xl border border-[#d4c7b8] bg-white px-3 text-sm text-[var(--text-primary)] focus-visible:border-[var(--brand-navy)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand-navy)]/20';

export default function AdminUsersPage() {
  const queryClient = useQueryClient();
  const [inviteOpen, setInviteOpen] = useState(false);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<RoleName>('content_editor');
  const [scope, setScope] = useState<RbacScope>('national');

  const [editingUser, setEditingUser] = useState<AdminUserRow | null>(null);
  const [editName, setEditName] = useState('');
  const [editRole, setEditRole] = useState<RoleName>('content_editor');
  const [editScope, setEditScope] = useState<RbacScope>('national');

  const [feedback, setFeedback] = useState<{ tone: 'success' | 'error'; text: string } | null>(null);

  const usersQuery = useQuery({
    queryKey: ['admin', 'users'],
    queryFn: () => apiFetch<{ items: AdminUserRow[] }>('/admin/users?limit=50'),
  });

  const statesQuery = useQuery({
    queryKey: ['admin', 'states'],
    queryFn: () => apiFetch<{ items: Array<{ _id: string; name: string }> }>('/admin/orgs/states'),
  });

  const states = useMemo(() => statesQuery.data?.items ?? [], [statesQuery.data?.items]);

  const stateNameById = useMemo(() => {
    const map = new Map<string, string>();
    for (const st of states) {
      map.set(st._id, st.name);
    }
    return map;
  }, [states]);

  function displayScope(rawScope: string): string {
    if (rawScope.startsWith('state:')) {
      const id = rawScope.slice('state:'.length);
      const stateName = stateNameById.get(id);
      return stateName ? `${stateName} State` : formatScopeLabel(rawScope);
    }
    return formatScopeLabel(rawScope);
  }

  function openEditUser(u: AdminUserRow) {
    setEditingUser(u);
    setEditName(u.name);
    setEditRole(u.roles[0]?.role ?? 'content_editor');
    setEditScope(u.roles[0]?.scope ?? 'national');
  }

  const inviteMutation = useMutation({
    mutationFn: () =>
      apiFetch('/admin/users/invite', {
        method: 'POST',
        body: JSON.stringify({
          name: name.trim(),
          email: email.trim(),
          roles: [{ role, scope }],
        }),
      }),
    onSuccess: () => {
      setFeedback({
        tone: 'success',
        text: `Invitation sent to ${email.trim()} as ${formatRoleLabel(role)}.`,
      });
      setName('');
      setEmail('');
      setRole('content_editor');
      setScope('national');
      setInviteOpen(false);
      void queryClient.invalidateQueries({ queryKey: ['admin', 'users'] });
    },
    onError: (err) => {
      setFeedback({
        tone: 'error',
        text: err instanceof ApiClientError ? err.message : 'Failed to invite admin user.',
      });
    },
  });

  const updateUserMutation = useMutation({
    mutationFn: (payload: {
      id: string;
      name?: string;
      roles?: RoleAssignment[];
      status?: 'active' | 'suspended';
    }) =>
      apiFetch(`/admin/users/${payload.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          ...(payload.name ? { name: payload.name } : {}),
          ...(payload.roles ? { roles: payload.roles } : {}),
          ...(payload.status ? { status: payload.status } : {}),
        }),
      }),
    onSuccess: (_data, vars) => {
      setFeedback({
        tone: 'success',
        text: vars.status
          ? `Account ${vars.status === 'suspended' ? 'suspended' : 'reactivated'}.`
          : 'User role and scope updated.',
      });
      setEditingUser(null);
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
      header: 'Admin',
      cell: ({ row }) => (
        <div>
          <p className="font-semibold text-[var(--brand-navy)]">{row.original.name}</p>
          <p className="text-xs text-[var(--text-secondary)]">{row.original.email}</p>
        </div>
      ),
    },
    {
      header: 'Role & Access Scope',
      cell: ({ row }) => (
        <div className="flex flex-wrap gap-1.5">
          {row.original.roles.map((r, i) => (
            <Badge key={`${r.role}-${i}`} tone="navy">
              {formatRoleLabel(r.role)} · {displayScope(r.scope)}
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
        const nextStatus = row.original.status === 'active' ? 'suspended' : 'active';
        return (
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="secondary"
              className="min-h-9 px-2.5 py-1 text-xs"
              onClick={() => openEditUser(row.original)}
            >
              <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
              Edit Role
            </Button>
            {row.original.status === 'invited' ? (
              <span className="text-xs text-[var(--text-secondary)]">Pending invite</span>
            ) : (
              <Button
                variant="secondary"
                className="min-h-9 px-2.5 py-1 text-xs"
                disabled={updateUserMutation.isPending}
                onClick={() =>
                  updateUserMutation.mutate({ id: row.original._id, status: nextStatus })
                }
              >
                {nextStatus === 'suspended' ? 'Suspend' : 'Activate'}
              </Button>
            )}
          </div>
        );
      },
    },
  ];

  return (
    <div className="space-y-6">
      <AdminPageHeader
        eyebrow="Governance & Access"
        title="Admin Users & Roles"
        description="Manage invite-only team accounts across National, State, and upcoming Chapter workspaces."
        actions={
          <Button onClick={() => setInviteOpen(true)}>
            <UserPlus className="h-4 w-4" aria-hidden="true" />
            Invite Admin
          </Button>
        }
      />

      {feedback ? (
        <AdminAlertBanner
          tone={feedback.tone}
          text={feedback.text}
          onDismiss={() => setFeedback(null)}
        />
      ) : null}

      {/* Role Reference Strip */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {ROLES.map((r) => (
          <div
            key={r}
            className="rounded-2xl border border-[var(--border-subtle)] bg-white p-4 shadow-2xs"
          >
            <div className="flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 shrink-0 text-[var(--brand-amber)]" aria-hidden="true" />
              <p className="text-xs font-bold text-[var(--brand-navy)]">{formatRoleLabel(r)}</p>
            </div>
            <p className="mt-1.5 text-xs leading-relaxed text-[var(--text-secondary)]">
              {ROLE_DESCRIPTIONS[r]}
            </p>
          </div>
        ))}
      </div>

      <DataTable
        caption="Admin Users and Role Assignments"
        columns={columns}
        data={usersQuery.data?.items ?? []}
        emptyMessage={usersQuery.isLoading ? 'Loading admin team…' : 'No admin users found.'}
      />

      {/* Invite Admin Modal */}
      <ModalDialog
        open={inviteOpen}
        onClose={() => setInviteOpen(false)}
        title="Invite Admin User"
        description="Sends a secure 72-hour onboarding link to set their password."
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
              placeholder="e.g. Chidinma Okafor"
              className="mt-1.5"
            />
          </div>
          <div>
            <Label htmlFor="inv-email">Email Address</Label>
            <Input
              id="inv-email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="name@naffs.org.ng"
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
                className={SELECT_CLASS}
              >
                {ROLES.map((r) => (
                  <option key={r} value={r}>
                    {formatRoleLabel(r)}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <Label htmlFor="inv-scope">Access Scope</Label>
              <select
                id="inv-scope"
                value={scope}
                onChange={(e) => setScope(e.target.value as RbacScope)}
                className={SELECT_CLASS}
              >
                <optgroup label="National Scope">
                  <option value="national">National (All States)</option>
                </optgroup>
                {states.length > 0 ? (
                  <optgroup label="State Scope">
                    {states.map((st) => (
                      <option key={st._id} value={`state:${st._id}`}>
                        {st.name} State
                      </option>
                    ))}
                  </optgroup>
                ) : null}
              </select>
            </div>
          </div>

          <p className="rounded-xl bg-[var(--surface-ivory)] px-3.5 py-2.5 text-xs text-[var(--text-secondary)]">
            <strong className="font-semibold text-[var(--brand-navy)]">
              {formatRoleLabel(role)}:
            </strong>{' '}
            {ROLE_DESCRIPTIONS[role]}
          </p>

          <div className="flex justify-end gap-3 pt-2">
            <Button variant="secondary" onClick={() => setInviteOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={inviteMutation.isPending}>
              {inviteMutation.isPending ? 'Sending…' : 'Send Invite'}
            </Button>
          </div>
        </form>
      </ModalDialog>

      {/* Edit Role & Scope Modal */}
      <ModalDialog
        open={Boolean(editingUser)}
        onClose={() => setEditingUser(null)}
        title="Edit Admin Role & Scope"
        description={editingUser ? `Updating access permissions for ${editingUser.email}` : undefined}
      >
        {editingUser ? (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              updateUserMutation.mutate({
                id: editingUser._id,
                name: editName.trim(),
                roles: [{ role: editRole, scope: editScope }],
              });
            }}
            className="space-y-4"
          >
            <div>
              <Label htmlFor="edit-user-name">Full Name</Label>
              <Input
                id="edit-user-name"
                required
                value={editName}
                onChange={(e) => setEditName(e.target.value)}
                className="mt-1.5"
              />
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <Label htmlFor="edit-user-role">Role</Label>
                <select
                  id="edit-user-role"
                  value={editRole}
                  onChange={(e) => setEditRole(e.target.value as RoleName)}
                  className={SELECT_CLASS}
                >
                  {ROLES.map((r) => (
                    <option key={r} value={r}>
                      {formatRoleLabel(r)}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <Label htmlFor="edit-user-scope">Access Scope</Label>
                <select
                  id="edit-user-scope"
                  value={editScope}
                  onChange={(e) => setEditScope(e.target.value as RbacScope)}
                  className={SELECT_CLASS}
                >
                  <optgroup label="National Scope">
                    <option value="national">National (All States)</option>
                  </optgroup>
                  {states.length > 0 ? (
                    <optgroup label="State Scope">
                      {states.map((st) => (
                        <option key={st._id} value={`state:${st._id}`}>
                          {st.name} State
                        </option>
                      ))}
                    </optgroup>
                  ) : null}
                </select>
              </div>
            </div>

            <p className="rounded-xl bg-[var(--surface-ivory)] px-3.5 py-2.5 text-xs text-[var(--text-secondary)]">
              <strong className="font-semibold text-[var(--brand-navy)]">
                {formatRoleLabel(editRole)}:
              </strong>{' '}
              {ROLE_DESCRIPTIONS[editRole]}
            </p>

            <div className="flex justify-end gap-3 pt-2">
              <Button variant="secondary" onClick={() => setEditingUser(null)}>
                Cancel
              </Button>
              <Button type="submit" disabled={updateUserMutation.isPending}>
                {updateUserMutation.isPending ? 'Saving…' : 'Save Changes'}
              </Button>
            </div>
          </form>
        ) : null}
      </ModalDialog>
    </div>
  );
}
