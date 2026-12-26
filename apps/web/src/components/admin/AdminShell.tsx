'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Building2,
  CalendarDays,
  ClipboardList,
  FileText,
  Headphones,
  LayoutDashboard,
  LogOut,
  QrCode,
  Sparkles,
  Users,
} from 'lucide-react';
import { useEffect, type ReactNode } from 'react';
import { hasPermission, type Permission, type RoleAssignment } from '@naffs/shared';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { apiFetch } from '@/lib/api';
import { cn } from '@/lib/utils';

export interface AuthMeUser {
  id: string;
  email: string;
  name: string;
  roles: RoleAssignment[];
}

const PUBLIC_ADMIN_ROUTES = new Set([
  '/admin/login',
  '/admin/accept-invite',
  '/admin/reset-password',
]);

interface NavItem {
  href: string;
  label: string;
  icon: typeof LayoutDashboard;
  permission?: Permission;
}

const NAV_ITEMS: NavItem[] = [
  { href: '/admin', label: 'Overview', icon: LayoutDashboard },
  { href: '/admin/hero', label: 'Hero Manager', icon: Sparkles, permission: 'hero:write' },
  { href: '/admin/events', label: 'Events & Tickets', icon: CalendarDays, permission: 'events:read' },
  { href: '/admin/media', label: 'Media Hub', icon: Headphones, permission: 'media:read' },
  { href: '/admin/cms', label: 'CMS & Settings', icon: FileText, permission: 'cms:read' },
  { href: '/admin/orgs', label: 'Orgs & Fellowships', icon: Building2, permission: 'orgs:read' },
  { href: '/admin/users', label: 'Users & RBAC', icon: Users, permission: 'users:manage' },
  { href: '/admin/audit', label: 'Audit Log', icon: ClipboardList, permission: 'audit:read' },
  { href: '/admin/check-in', label: 'Gate Scanner', icon: QrCode, permission: 'checkin:scan' },
];

export function AdminShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const queryClient = useQueryClient();

  const isAuthPage = PUBLIC_ADMIN_ROUTES.has(pathname);

  const { data, isLoading, isError } = useQuery({
    queryKey: ['auth', 'me'],
    queryFn: () => apiFetch<{ user: AuthMeUser }>('/auth/me'),
    enabled: !isAuthPage,
    retry: false,
  });

  useEffect(() => {
    if (!isAuthPage && !isLoading && (isError || !data?.user)) {
      router.replace('/admin/login');
    }
  }, [isAuthPage, isLoading, isError, data, router]);

  if (isAuthPage) {
    return (
      <div className="min-h-screen bg-[var(--surface-ivory)]">
        <header className="border-b border-[var(--border-subtle)] bg-white">
          <div className="mx-auto flex max-w-5xl items-center justify-between px-4 py-4 sm:px-6">
            <Link href="/" className="text-base font-bold text-[var(--brand-navy)]">
              NaFFS Platform
            </Link>
            <span className="text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
              Admin Access
            </span>
          </div>
        </header>
        <main id="main-content" className="mx-auto max-w-md px-4 py-12">
          {children}
        </main>
      </div>
    );
  }

  if (isLoading || !data?.user) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[var(--surface-ivory)] p-6">
        <div className="space-y-3 text-center">
          <progress aria-label="Verifying admin session" />
          <p className="text-sm font-medium text-[var(--text-secondary)]">
            Checking session permissions…
          </p>
        </div>
      </div>
    );
  }

  const user = data.user;
  const visibleNav = NAV_ITEMS.filter(
    (item) => !item.permission || hasPermission(user.roles, item.permission),
  );

  async function handleLogout() {
    await apiFetch('/auth/logout', { method: 'POST', body: JSON.stringify({}) }).catch(() => {});
    queryClient.clear();
    router.replace('/admin/login');
  }

  return (
    <div className="min-h-screen bg-[var(--surface-ivory)]">
      <header className="border-b border-[var(--border-subtle)] bg-white">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-4 py-3.5 sm:px-6">
          <div className="flex items-center gap-3">
            <Link href="/" className="text-sm font-medium text-[var(--text-secondary)] hover:text-[var(--brand-navy)]">
              Public Site
            </Link>
            <span aria-hidden="true" className="text-slate-300">/</span>
            <span className="text-base font-bold text-[var(--brand-navy)]">NaFFS Admin</span>
          </div>

          <div className="flex items-center gap-3">
            <div className="hidden text-right sm:block">
              <p className="text-sm font-semibold text-[var(--text-primary)]">{user.name}</p>
              <p className="text-xs text-[var(--text-secondary)]">{user.email}</p>
            </div>
            <Badge tone="navy">{user.roles[0]?.role ?? 'member'}</Badge>
            <Button variant="secondary" onClick={handleLogout} className="min-h-10 px-3 text-xs">
              <LogOut className="h-4 w-4" aria-hidden="true" />
              Sign out
            </Button>
          </div>
        </div>
      </header>

      <div className="mx-auto grid max-w-7xl gap-6 px-4 py-6 sm:px-6 lg:grid-cols-[230px_1fr]">
        <nav aria-label="Admin sections" className="flex flex-wrap gap-2 lg:flex-col">
          {visibleNav.map((item) => {
            const Icon = item.icon;
            const active = pathname === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? 'page' : undefined}
                className={cn(
                  'inline-flex min-h-11 items-center gap-2.5 rounded-lg px-3.5 py-2 text-sm font-semibold transition-colors',
                  active
                    ? 'bg-[var(--brand-navy)] text-white'
                    : 'bg-white text-[var(--text-secondary)] border border-[var(--border-subtle)] hover:bg-[var(--surface-muted)] hover:text-[var(--brand-navy)]',
                )}
              >
                <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>

        <main id="main-content" className="min-w-0">
          {children}
        </main>
      </div>
    </div>
  );
}
