'use client';

import Image from 'next/image';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Building2,
  CalendarDays,
  ChevronRight,
  ChevronsUpDown,
  ClipboardList,
  ExternalLink,
  FileText,
  Headphones,
  LayoutDashboard,
  LogOut,
  Menu,
  QrCode,
  Sparkles,
  Users,
  X,
  type LucideIcon,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import {
  formatRoleLabel,
  formatScopeLabel,
  hasPermission,
  type Permission,
  type RoleAssignment,
} from '@naffs/shared';
import { apiFetch } from '@/lib/api';
import { cn } from '@/lib/utils';

export interface AuthMeUser {
  id: string;
  email: string;
  name: string;
  roles: RoleAssignment[];
}

export interface AdminOverviewSummary {
  orgs: {
    activeFellowships: number;
    verifiedFellowships: number;
    coveredStates: number;
    pendingSubmissions: number;
    newConnectionRequests: number;
  } | null;
  events: {
    totalEvents: number;
    openEvents: number;
    confirmedRegistrations: number;
    pendingManualTransfers: number;
  } | null;
  media: {
    publishedSermons: number;
    draftSermons: number;
    publishedAlbums: number;
    totalPhotos: number;
    totalPlays: number;
    totalDownloads: number;
  } | null;
  pendingTotal: number;
  recentActivity: Array<{
    id: string;
    actorEmail: string;
    action: string;
    entity: string;
    entityId: string;
    at: string;
  }>;
  generatedAt: string;
}

const PUBLIC_ADMIN_ROUTES = new Set([
  '/admin/login',
  '/admin/accept-invite',
  '/admin/reset-password',
]);

interface NavItem {
  href: string;
  label: string;
  icon: LucideIcon;
  permission?: Permission;
  badgeKey?: 'events' | 'orgs';
}

interface NavGroup {
  label: string;
  items: NavItem[];
}

const NAV_GROUPS: NavGroup[] = [
  {
    label: 'Workspace',
    items: [{ href: '/admin', label: 'Overview', icon: LayoutDashboard }],
  },
  {
    label: 'Events & Check-In',
    items: [
      {
        href: '/admin/events',
        label: 'Events & Tickets',
        icon: CalendarDays,
        permission: 'events:read',
        badgeKey: 'events',
      },
      {
        href: '/admin/check-in',
        label: 'Gate Scanner',
        icon: QrCode,
        permission: 'checkin:scan',
      },
    ],
  },
  {
    label: 'Fellowships',
    items: [
      {
        href: '/admin/orgs',
        label: 'Directory & Requests',
        icon: Building2,
        permission: 'orgs:read',
        badgeKey: 'orgs',
      },
    ],
  },
  {
    label: 'Media & Website',
    items: [
      {
        href: '/admin/media',
        label: 'Media Hub',
        icon: Headphones,
        permission: 'media:read',
      },
      {
        href: '/admin/hero',
        label: 'Homepage Hero',
        icon: Sparkles,
        permission: 'hero:write',
      },
      {
        href: '/admin/cms',
        label: 'Pages & Settings',
        icon: FileText,
        permission: 'cms:read',
      },
    ],
  },
  {
    label: 'Governance',
    items: [
      {
        href: '/admin/users',
        label: 'Team & Roles',
        icon: Users,
        permission: 'users:manage',
      },
      {
        href: '/admin/audit',
        label: 'Audit Log',
        icon: ClipboardList,
        permission: 'audit:read',
      },
    ],
  },
];

const ALL_NAV_ITEMS = NAV_GROUPS.flatMap((g) => g.items);

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'NA';
  if (parts.length === 1) return parts[0]!.slice(0, 2).toUpperCase();
  return `${parts[0]![0] ?? ''}${parts[parts.length - 1]![0] ?? ''}`.toUpperCase();
}

function SidebarAccountMenu({
  user,
  roleLabel,
  scopeLabel,
  onLogout,
}: {
  user: AuthMeUser;
  roleLabel: string;
  scopeLabel: string;
  onLogout: () => void;
}) {
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  return (
    <div ref={wrapRef} className="relative border-t border-white/10 p-3">
      {open ? (
        <div
          role="menu"
          aria-label="Account actions"
          className="absolute bottom-full left-3 right-3 z-20 mb-2 overflow-hidden rounded-xl border border-white/15 bg-[#2e070c] p-1.5 shadow-2xl"
        >
          <div className="border-b border-white/10 px-2.5 py-2">
            <p className="truncate text-xs font-bold text-white">{roleLabel}</p>
            <p className="truncate text-[11px] text-white/60">{scopeLabel} Scope</p>
          </div>
          <div className="mt-1 space-y-0.5">
            <Link
              href="/"
              target="_blank"
              role="menuitem"
              onClick={() => setOpen(false)}
              className="flex min-h-9 items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-xs font-semibold text-white/90 transition-colors hover:bg-white/10 hover:text-white"
            >
              <span>Public Site</span>
              <ExternalLink className="h-3.5 w-3.5 text-white/65" aria-hidden="true" />
            </Link>
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setOpen(false);
                onLogout();
              }}
              className="flex min-h-9 w-full cursor-pointer items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-xs font-semibold text-rose-200 transition-colors hover:bg-red-950/70 hover:text-white"
            >
              <span>Sign out</span>
              <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        </div>
      ) : null}

      <button
        type="button"
        aria-expanded={open}
        aria-haspopup="menu"
        onClick={() => setOpen((prev) => !prev)}
        className={cn(
          'flex w-full cursor-pointer items-center gap-3 rounded-xl px-2.5 py-2 text-left transition-colors',
          open ? 'bg-white/12' : 'hover:bg-white/[0.07]',
        )}
      >
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[var(--brand-amber-bright)] text-xs font-extrabold text-[#220307]">
          {getInitials(user.name)}
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-semibold text-white">{user.name}</p>
          <p className="truncate text-[11px] text-white/60">{user.email}</p>
        </div>
        <ChevronsUpDown className="h-4 w-4 shrink-0 text-white/55" aria-hidden="true" />
      </button>
    </div>
  );
}

export function AdminShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const queryClient = useQueryClient();
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  const isAuthPage = PUBLIC_ADMIN_ROUTES.has(pathname);

  const { data, isLoading, isError } = useQuery({
    queryKey: ['auth', 'me'],
    queryFn: () => apiFetch<{ user: AuthMeUser }>('/auth/me'),
    enabled: !isAuthPage,
    retry: false,
  });

  const overviewQuery = useQuery({
    queryKey: ['admin', 'overview'],
    queryFn: () => apiFetch<AdminOverviewSummary>('/admin/overview'),
    enabled: !isAuthPage && Boolean(data?.user),
    staleTime: 30_000,
  });

  useEffect(() => {
    if (!isAuthPage && !isLoading && (isError || !data?.user)) {
      router.replace('/admin/login');
    }
  }, [isAuthPage, isLoading, isError, data, router]);

  // Close mobile drawer on Escape
  useEffect(() => {
    if (!mobileNavOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMobileNavOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [mobileNavOpen]);

  const user = data?.user;
  const currentNavItem = useMemo(
    () => ALL_NAV_ITEMS.find((item) => item.href === pathname) ?? ALL_NAV_ITEMS[0],
    [pathname],
  );

  if (isAuthPage) {
    return (
      <div className="flex min-h-screen flex-col bg-[var(--surface-ivory)]">
        <header className="border-b border-[var(--border-subtle)] bg-white/90 backdrop-blur-sm">
          <div className="mx-auto flex max-w-5xl items-center justify-between px-4 py-3.5 sm:px-6">
            <Link
              href="/"
              className="inline-flex items-center gap-2.5 text-sm font-bold text-[var(--brand-navy)]"
            >
              <Image
                src="/naffs-logo.png"
                alt=""
                width={162}
                height={193}
                priority
                className="h-8 w-auto object-contain"
              />
              <span>NaFFS Platform</span>
            </Link>
            <span className="rounded-full border border-[var(--border-subtle)] bg-[var(--surface-ivory)] px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-[var(--brand-navy)]">
              Admin Portal
            </span>
          </div>
        </header>
        <main id="main-content" className="mx-auto flex w-full max-w-md flex-1 items-center px-4 py-12">
          <div className="w-full">{children}</div>
        </main>
      </div>
    );
  }

  if (isLoading || !user) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[var(--surface-ivory)] p-6">
        <div className="space-y-3 text-center">
          <progress aria-label="Verifying admin session" />
          <p className="text-sm font-medium text-[var(--text-secondary)]">
            Loading NaFFS Admin workspace…
          </p>
        </div>
      </div>
    );
  }

  const visibleGroups = NAV_GROUPS.map((group) => ({
    ...group,
    items: group.items.filter(
      (item) => !item.permission || hasPermission(user.roles, item.permission),
    ),
  })).filter((group) => group.items.length > 0);

  const primaryAssignment = user.roles[0];
  const primaryRoleLabel = primaryAssignment ? formatRoleLabel(primaryAssignment.role) : 'Staff';
  const primaryScopeLabel = primaryAssignment
    ? formatScopeLabel(primaryAssignment.scope)
    : 'National';

  const eventsBadgeCount = overviewQuery.data?.events?.pendingManualTransfers ?? 0;
  const orgsBadgeCount =
    (overviewQuery.data?.orgs?.pendingSubmissions ?? 0) +
    (overviewQuery.data?.orgs?.newConnectionRequests ?? 0);

  function getBadgeCount(key?: 'events' | 'orgs'): number {
    if (key === 'events') return eventsBadgeCount;
    if (key === 'orgs') return orgsBadgeCount;
    return 0;
  }

  async function handleLogout() {
    await apiFetch('/auth/logout', { method: 'POST', body: JSON.stringify({}) }).catch(() => {});
    queryClient.clear();
    router.replace('/admin/login');
  }

  const sidebarContent = (
    <div className="flex h-full flex-col bg-[#220307] text-[var(--surface-ivory)]">
      {/* Brand Header */}
      <div className="border-b border-white/10 px-5 py-4">
        <div className="flex items-center justify-between gap-2">
          <Link
            href="/admin"
            onClick={() => setMobileNavOpen(false)}
            className="inline-flex items-center gap-3"
          >
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-white/10 p-1.5 ring-1 ring-[var(--brand-amber-bright)]/30">
              <Image
                src="/naffs-logo.png"
                alt=""
                width={162}
                height={193}
                className="h-7 w-auto object-contain"
              />
            </span>
            <div>
              <p className="font-serif text-base font-bold leading-tight text-white">NaFFS Admin</p>
              <p className="text-[11px] font-medium text-white/60">Operations Console</p>
            </div>
          </Link>

          <button
            type="button"
            onClick={() => setMobileNavOpen(false)}
            aria-label="Close navigation menu"
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-white/70 hover:bg-white/10 hover:text-white lg:hidden"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* Grouped Navigation Links */}
      <nav
        aria-label="Admin sections"
        className="admin-sidebar-scroll flex-1 space-y-4 overflow-y-auto px-3.5 py-4"
      >
        {visibleGroups.map((group) => (
          <div key={group.label}>
            <p className="px-3 text-[10px] font-bold uppercase tracking-[0.18em] text-[var(--brand-amber-light)]/75">
              {group.label}
            </p>
            <ul className="mt-1.5 space-y-0.5">
              {group.items.map((item) => {
                const Icon = item.icon;
                const active = pathname === item.href;
                const badgeCount = getBadgeCount(item.badgeKey);

                return (
                  <li key={item.href}>
                    <Link
                      href={item.href}
                      aria-current={active ? 'page' : undefined}
                      onClick={() => setMobileNavOpen(false)}
                      className={cn(
                        'group relative flex min-h-9 items-center justify-between gap-2.5 rounded-xl px-3 py-1.5 text-sm font-medium transition-colors',
                        active
                          ? 'bg-white/14 font-semibold text-white shadow-2xs'
                          : 'text-white/75 hover:bg-white/[0.07] hover:text-white',
                      )}
                    >
                      {active ? (
                        <span
                          aria-hidden="true"
                          className="absolute inset-y-2 left-0 w-1 rounded-r-full bg-[var(--brand-amber-bright)]"
                        />
                      ) : null}

                      <span className="flex min-w-0 items-center gap-2.5">
                        <Icon
                          className={cn(
                            'h-4 w-4 shrink-0 transition-colors',
                            active
                              ? 'text-[var(--brand-amber-bright)]'
                              : 'text-white/55 group-hover:text-white/90',
                          )}
                          aria-hidden="true"
                        />
                        <span className="truncate">{item.label}</span>
                      </span>

                      {badgeCount > 0 ? (
                        <span className="shrink-0 rounded-full bg-[var(--brand-amber-bright)] px-1.5 py-0.5 text-[10px] font-extrabold tabular-nums text-[#220307]">
                          {badgeCount}
                        </span>
                      ) : null}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </nav>

      {/* Sidebar Account Dropdown Footer */}
      <SidebarAccountMenu
        user={user}
        roleLabel={primaryRoleLabel}
        scopeLabel={primaryScopeLabel}
        onLogout={handleLogout}
      />
    </div>
  );

  return (
    <div className="flex min-h-screen bg-[var(--surface-ivory)]">
      {/* Desktop Sticky Oxblood Sidebar */}
      <aside className="hidden w-[264px] shrink-0 border-r border-[#36070c] lg:sticky lg:top-0 lg:block lg:h-screen">
        {sidebarContent}
      </aside>

      {/* Mobile Slide-Over Drawer */}
      {mobileNavOpen ? (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            aria-hidden="true"
            onClick={() => setMobileNavOpen(false)}
            className="fixed inset-0 bg-black/60 backdrop-blur-xs"
          />
          <aside className="relative z-10 h-full w-[280px] max-w-[85vw] shadow-2xl">
            {sidebarContent}
          </aside>
        </div>
      ) : null}

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 border-b border-[var(--border-subtle)] bg-white/90 backdrop-blur-md">
          <div className="mx-auto flex h-16 max-w-[1380px] items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
            <div className="flex min-w-0 items-center gap-3">
              <button
                type="button"
                onClick={() => setMobileNavOpen(true)}
                aria-label="Open navigation menu"
                className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-white text-[var(--brand-navy)] hover:bg-[var(--surface-muted)] lg:hidden"
              >
                <Menu className="h-5 w-5" aria-hidden="true" />
              </button>

              <nav aria-label="Breadcrumb" className="flex min-w-0 items-center gap-1.5 text-sm">
                <Link
                  href="/admin"
                  className="font-medium text-[var(--text-secondary)] hover:text-[var(--brand-navy)]"
                >
                  Admin
                </Link>
                {currentNavItem && currentNavItem.href !== '/admin' ? (
                  <>
                    <ChevronRight
                      className="h-4 w-4 shrink-0 text-stone-400"
                      aria-hidden="true"
                    />
                    <span className="truncate font-bold text-[var(--brand-navy)]">
                      {currentNavItem.label}
                    </span>
                  </>
                ) : (
                  <>
                    <ChevronRight
                      className="h-4 w-4 shrink-0 text-stone-400"
                      aria-hidden="true"
                    />
                    <span className="truncate font-bold text-[var(--brand-navy)]">Overview</span>
                  </>
                )}
              </nav>
            </div>

            <div className="flex items-center gap-2.5">
              <span className="hidden rounded-full border border-[var(--border-subtle)] bg-[var(--surface-ivory)] px-3 py-1 text-xs font-semibold text-[var(--brand-navy)] sm:inline-flex">
                {primaryRoleLabel} · {primaryScopeLabel}
              </span>
              <Link
                href="/"
                target="_blank"
                className="inline-flex min-h-9 items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-white px-3 text-xs font-semibold text-[var(--brand-navy)] transition-colors hover:bg-[var(--surface-muted)]"
              >
                <span>View Site</span>
                <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            </div>
          </div>
        </header>

        <main
          id="main-content"
          className="mx-auto w-full max-w-[1380px] flex-1 px-4 py-6 sm:px-6 lg:px-8 lg:py-8"
        >
          {children}
        </main>
      </div>
    </div>
  );
}
