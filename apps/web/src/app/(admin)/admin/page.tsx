'use client';

import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { hasPermission } from '@naffs/shared';
import type { AuthMeUser } from '@/components/admin/AdminShell';
import { Badge } from '@/components/ui/badge';
import { Card, CardDescription, CardTitle } from '@/components/ui/card';
import { apiFetch } from '@/lib/api';

export default function AdminOverviewPage() {
  const { data } = useQuery({
    queryKey: ['auth', 'me'],
    queryFn: () => apiFetch<{ user: AuthMeUser }>('/auth/me'),
  });

  const user = data?.user;
  if (!user) return null;

  return (
    <div className="space-y-6">
      <div>
        <h1 tabIndex={-1} className="text-2xl font-bold text-[var(--brand-navy)]">
          Welcome back, {user.name}
        </h1>
        <p className="mt-1 text-sm text-[var(--text-secondary)]">
          Phase 1 Platform Core active — your navigation and actions reflect your scoped RBAC grants.
        </p>
      </div>

      <Card>
        <CardTitle>Assigned Roles & Scopes</CardTitle>
        <div className="mt-3 flex flex-wrap gap-2">
          {user.roles.map((r, idx) => (
            <Badge key={`${r.role}-${r.scope}-${idx}`} tone="navy">
              {r.role} · {r.scope}
            </Badge>
          ))}
        </div>
      </Card>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {hasPermission(user.roles, 'orgs:read') ? (
          <Card>
            <CardTitle>Orgs & Fellowships</CardTitle>
            <CardDescription>
              Manage 37 states, institutions, multi-campus chapters, verification badges, and CSV imports.
            </CardDescription>
            <Link
              href="/admin/orgs"
              className="mt-4 inline-flex min-h-10 items-center text-sm font-semibold text-[var(--brand-navy)] underline"
            >
              Manage directory →
            </Link>
          </Card>
        ) : null}

        {hasPermission(user.roles, 'users:manage') ? (
          <Card>
            <CardTitle>Users & RBAC</CardTitle>
            <CardDescription>
              Invite staff admins, assign national or state scopes, and suspend accounts securely.
            </CardDescription>
            <Link
              href="/admin/users"
              className="mt-4 inline-flex min-h-10 items-center text-sm font-semibold text-[var(--brand-navy)] underline"
            >
              Manage users →
            </Link>
          </Card>
        ) : null}

        {hasPermission(user.roles, 'audit:read') ? (
          <Card>
            <CardTitle>Audit Log</CardTitle>
            <CardDescription>
              Inspect immutable records of logins, role edits, CSV imports, and verification changes.
            </CardDescription>
            <Link
              href="/admin/audit"
              className="mt-4 inline-flex min-h-10 items-center text-sm font-semibold text-[var(--brand-navy)] underline"
            >
              View audit trail →
            </Link>
          </Card>
        ) : null}
      </div>
    </div>
  );
}
