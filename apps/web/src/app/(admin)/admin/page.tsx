'use client';

import { useQuery } from '@tanstack/react-query';
import {
  ArrowRight,
  BellRing,
  Building2,
  CalendarDays,
  CheckCircle2,
  Clock,
  FileText,
  Headphones,
  QrCode,
  Sparkles,
  Users,
} from 'lucide-react';
import Link from 'next/link';
import { hasPermission } from '@naffs/shared';
import type { AdminOverviewSummary, AuthMeUser } from '@/components/admin/AdminShell';
import { AdminPageHeader, AdminStatCard } from '@/components/admin/AdminUi';
import { Badge } from '@/components/ui/badge';
import { apiFetch } from '@/lib/api';

const ACTION_LABELS: Record<string, string> = {
  'auth.login': 'Signed in to Admin Console',
  'auth.logout': 'Signed out',
  'user.invited': 'Invited a new team member',
  'user.updated': 'Updated team member role or status',
  'orgs.fellowship_created': 'Added a campus fellowship',
  'orgs.fellowship_updated': 'Updated fellowship details',
  'orgs.submission_approved': 'Approved a campus submission',
  'orgs.submission_rejected': 'Rejected a campus submission',
  'orgs.connection_status_updated': 'Updated a student connection request',
  'events.created': 'Created an event',
  'events.updated': 'Updated event settings',
  'events.manual_payment_approved': 'Approved a bank transfer registration',
  'events.manual_payment_rejected': 'Rejected a bank transfer submission',
  'media.sermon_created': 'Added a sermon message',
  'media.sermon_updated': 'Updated a sermon message',
  'media.sermon_deleted': 'Deleted a sermon message',
  'media.album_created': 'Created a gallery album',
  'media.album_updated': 'Updated a gallery album',
  'media.photos_batch_added': 'Uploaded a photo batch to an album',
  'media.highlight_created': 'Created a highlight',
  'cms.page_published': 'Published a website page',
  'cms.settings_updated': 'Updated site settings',
  'hero.config_updated': 'Updated homepage hero',
};

function formatAuditAction(action: string, entity: string): string {
  if (ACTION_LABELS[action]) return ACTION_LABELS[action]!;
  return `${action.replace(/[._]/g, ' ')} (${entity})`;
}

function formatTimeAgo(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleString('en-NG', {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

export default function AdminOverviewPage() {
  const { data: meData } = useQuery({
    queryKey: ['auth', 'me'],
    queryFn: () => apiFetch<{ user: AuthMeUser }>('/auth/me'),
  });

  const overviewQuery = useQuery({
    queryKey: ['admin', 'overview'],
    queryFn: () => apiFetch<AdminOverviewSummary>('/admin/overview'),
    staleTime: 30_000,
  });

  const user = meData?.user;
  if (!user) return null;

  const firstName = user.name.trim().split(/\s+/)[0] || user.name;
  const overview = overviewQuery.data;

  const canEvents = hasPermission(user.roles, 'events:read');
  const canCheckIn = hasPermission(user.roles, 'checkin:scan');
  const canOrgs = hasPermission(user.roles, 'orgs:read');
  const canMedia = hasPermission(user.roles, 'media:read');
  const canHero = hasPermission(user.roles, 'hero:write');
  const canCms = hasPermission(user.roles, 'cms:read');
  const canUsers = hasPermission(user.roles, 'users:manage');
  const canAudit = hasPermission(user.roles, 'audit:read');

  // Build actionable pending queue items
  const attentionItems: Array<{
    title: string;
    detail: string;
    count: number;
    href: string;
    cta: string;
  }> = [];

  if ((overview?.events?.pendingManualTransfers ?? 0) > 0) {
    const c = overview!.events!.pendingManualTransfers;
    attentionItems.push({
      title: 'Bank Transfers Awaiting Verification',
      detail: `${c} ${c === 1 ? 'attendee is' : 'attendees are'} waiting for manual transfer confirmation to receive their pass.`,
      count: c,
      href: '/admin/events',
      cta: 'Review Payments',
    });
  }
  if ((overview?.orgs?.pendingSubmissions ?? 0) > 0) {
    const c = overview!.orgs!.pendingSubmissions;
    attentionItems.push({
      title: 'Missing Campus Submissions',
      detail: `${c} submitted campus ${c === 1 ? 'listing needs' : 'listings need'} verification before publishing.`,
      count: c,
      href: '/admin/orgs',
      cta: 'Review Submissions',
    });
  }
  if ((overview?.orgs?.newConnectionRequests ?? 0) > 0) {
    const c = overview!.orgs!.newConnectionRequests;
    attentionItems.push({
      title: 'New Student Connection Requests',
      detail: `${c} ${c === 1 ? 'student asked' : 'students asked'} to connect with a campus fellowship.`,
      count: c,
      href: '/admin/orgs',
      cta: 'Open Requests',
    });
  }
  if ((overview?.media?.draftSermons ?? 0) > 0) {
    const c = overview!.media!.draftSermons;
    attentionItems.push({
      title: 'Draft Messages Ready to Review',
      detail: `${c} uploaded ${c === 1 ? 'sermon is' : 'sermons are'} currently in draft and not yet visible publicly.`,
      count: c,
      href: '/admin/media',
      cta: 'Open Media Hub',
    });
  }

  const quickShortcuts = [
    canEvents
      ? {
          title: 'Events & Registrations',
          desc: 'Manage congresses, open/close registration, approve transfers, and track attendance.',
          href: '/admin/events',
          icon: CalendarDays,
        }
      : null,
    canCheckIn
      ? {
          title: 'Gate Check-In Scanner',
          desc: 'Offline-capable QR scanner for fast single-use arrival verification at venue gates.',
          href: '/admin/check-in',
          icon: QrCode,
        }
      : null,
    canOrgs
      ? {
          title: 'Fellowship Directory',
          desc: 'Add or update campus chapters, weekly schedules, and student connection inquiries.',
          href: '/admin/orgs',
          icon: Building2,
        }
      : null,
    canMedia
      ? {
          title: 'Media Hub',
          desc: 'Upload MP3 sermons, bulk-upload sectioned photo albums, and publish highlights.',
          href: '/admin/media',
          icon: Headphones,
        }
      : null,
    canHero
      ? {
          title: 'Homepage Hero',
          desc: 'Edit homepage headline, CTAs, and the visual campus photo strip.',
          href: '/admin/hero',
          icon: Sparkles,
        }
      : null,
    canCms
      ? {
          title: 'Pages & Site Settings',
          desc: 'Update About, Leadership, custom CMS pages, navigation, and contact channels.',
          href: '/admin/cms',
          icon: FileText,
        }
      : null,
    canUsers
      ? {
          title: 'Team & Roles',
          desc: 'Invite national or state admins, assign scoped roles, and manage access.',
          href: '/admin/users',
          icon: Users,
        }
      : null,
  ].filter((item): item is NonNullable<typeof item> => item !== null);

  return (
    <div className="space-y-8">
      <AdminPageHeader
        eyebrow="Operations Dashboard"
        title={`Welcome back, ${firstName}`}
        description="Monitor fellowship activity, handle pending approvals, and jump straight into your workspace tools."
      />

      {/* Live KPI Stat Cards */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {canOrgs ? (
          <AdminStatCard
            label="Active Fellowships"
            value={overview?.orgs ? overview.orgs.activeFellowships : '—'}
            sublabel={
              overview?.orgs
                ? `${overview.orgs.coveredStates} of 37 states · ${overview.orgs.verifiedFellowships} verified`
                : 'Loading directory metrics…'
            }
            icon={Building2}
            href="/admin/orgs"
          />
        ) : null}

        {canEvents ? (
          <AdminStatCard
            label="Confirmed Registrations"
            value={overview?.events ? overview.events.confirmedRegistrations : '—'}
            sublabel={
              overview?.events
                ? `${overview.events.openEvents} open · ${overview.events.totalEvents} active events`
                : 'Loading event metrics…'
            }
            icon={CalendarDays}
            href="/admin/events"
          />
        ) : null}

        {canMedia ? (
          <AdminStatCard
            label="Media Hub"
            value={overview?.media ? overview.media.publishedSermons : '—'}
            sublabel={
              overview?.media
                ? `Published sermons · ${overview.media.publishedAlbums} albums (${overview.media.totalPhotos} photos)`
                : 'Loading media metrics…'
            }
            icon={Headphones}
            href="/admin/media"
          />
        ) : null}

        <AdminStatCard
          label="Needs Attention"
          value={overview ? overview.pendingTotal : '—'}
          sublabel={
            overview
              ? overview.pendingTotal > 0
                ? 'Pending reviews & new student inquiries'
                : 'All queues are clear right now'
              : 'Checking queues…'
          }
          icon={overview && overview.pendingTotal > 0 ? BellRing : CheckCircle2}
          tone={overview && overview.pendingTotal > 0 ? 'warning' : 'success'}
        />
      </div>

      {/* Main Split: Needs Attention + Quick Access vs Recent Activity */}
      <div className="grid gap-6 xl:grid-cols-[1.2fr_0.8fr]">
        <div className="space-y-6">
          {/* Needs Attention Panel */}
          <section className="rounded-2xl border border-[var(--border-subtle)] bg-white p-5 shadow-2xs sm:p-6">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h2 className="font-serif text-lg font-bold text-[var(--brand-navy)]">
                  Needs Attention
                </h2>
                <p className="text-xs text-[var(--text-secondary)]">
                  Actionable approvals, student inquiries, and drafts across your workspace.
                </p>
              </div>
              {attentionItems.length > 0 ? (
                <Badge tone="warning" className="hidden md:block">
                  {attentionItems.length} active
                </Badge>
              ) : (
                <Badge tone="success" className="hidden md:block">
                  All caught up
                </Badge>
              )}
            </div>

            {attentionItems.length === 0 ? (
              <div className="mt-4 flex items-center gap-3 rounded-xl border border-emerald-200/80 bg-emerald-50/60 px-4 py-4 text-sm text-emerald-950">
                <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-700" aria-hidden="true" />
                <span>
                  No pending bank transfers, campus submissions, or unread connection requests.
                </span>
              </div>
            ) : (
              <ul className="mt-4 divide-y divide-[var(--border-subtle)]">
                {attentionItems.map((item) => (
                  <li
                    key={item.title}
                    className="flex flex-col gap-3 py-3.5 first:pt-1 last:pb-0 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="inline-flex h-6 min-w-6 items-center justify-center rounded-full bg-amber-100 px-2 text-xs font-extrabold tabular-nums text-amber-950">
                          {item.count}
                        </span>
                        <p className="text-sm font-bold text-[var(--brand-navy)]">{item.title}</p>
                      </div>
                      <p className="mt-1 text-xs text-[var(--text-secondary)]">{item.detail}</p>
                    </div>
                    <Link
                      href={item.href}
                      className="inline-flex min-h-9 shrink-0 items-center gap-1.5 self-start rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-ivory)] px-3.5 text-xs font-bold text-[var(--brand-navy)] transition-colors hover:border-[var(--brand-navy)] hover:bg-[var(--brand-navy)] hover:text-white sm:self-auto"
                    >
                      <span>{item.cta}</span>
                      <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </section>

          {/* Quick Workspace Shortcuts */}
          <section className="space-y-3">
            <h2 className="font-serif text-lg font-bold text-[var(--brand-navy)]">Quick Access</h2>
            <div className="grid gap-3.5 sm:grid-cols-2">
              {quickShortcuts.map((item) => {
                const Icon = item.icon;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className="group flex flex-col justify-between rounded-2xl border border-[var(--border-subtle)] bg-white p-5 shadow-2xs transition-all hover:-translate-y-0.5 hover:border-[var(--brand-navy)]/35 hover:shadow-sm"
                  >
                    <div>
                      <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--surface-muted)] text-[var(--brand-navy)] transition-colors group-hover:bg-[var(--brand-navy)] group-hover:text-[var(--brand-amber-bright)]">
                        <Icon className="h-5 w-5" aria-hidden="true" />
                      </span>
                      <h3 className="mt-3.5 text-base font-bold text-[var(--brand-navy)]">
                        {item.title}
                      </h3>
                      <p className="mt-1 text-xs leading-relaxed text-[var(--text-secondary)]">
                        {item.desc}
                      </p>
                    </div>
                    <span className="mt-4 inline-flex items-center gap-1 text-xs font-bold text-[var(--brand-navy)] group-hover:text-[var(--brand-amber)]">
                      <span>Open</span>
                      <ArrowRight
                        className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5"
                        aria-hidden="true"
                      />
                    </span>
                  </Link>
                );
              })}
            </div>
          </section>
        </div>

        {/* Right Column: Recent Activity Feed */}
        {canAudit ? (
          <section className="flex flex-col rounded-2xl border border-[var(--border-subtle)] bg-white p-5 shadow-2xs sm:p-6">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="font-serif text-lg font-bold text-[var(--brand-navy)]">
                  Recent Activity
                </h2>
                <p className="text-xs text-[var(--text-secondary)]">
                  Latest audited admin updates across the platform.
                </p>
              </div>
              <Link
                href="/admin/audit"
                className="text-xs font-bold text-[var(--brand-navy)] underline hover:text-[var(--brand-amber)]"
              >
                View all
              </Link>
            </div>

            {overviewQuery.isLoading ? (
              <p className="mt-5 text-sm text-[var(--text-secondary)]">Loading activity…</p>
            ) : (overview?.recentActivity.length ?? 0) === 0 ? (
              <p className="mt-5 rounded-xl border border-dashed border-[var(--border-subtle)] p-6 text-center text-xs text-[var(--text-secondary)]">
                No recent admin activity recorded yet.
              </p>
            ) : (
              <ol className="mt-4 divide-y divide-[var(--border-subtle)]">
                {overview!.recentActivity.map((entry) => (
                  <li key={entry.id} className="flex items-start gap-3 py-3 first:pt-1 last:pb-0">
                    <span className="mt-1 inline-flex h-2 w-2 shrink-0 rounded-full bg-[var(--brand-amber-bright)]" />
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-semibold text-[var(--brand-navy)]">
                        {formatAuditAction(entry.action, entry.entity)}
                      </p>
                      <div className="mt-0.5 flex flex-wrap items-center gap-x-2 text-[11px] text-[var(--text-secondary)]">
                        <span className="truncate">{entry.actorEmail}</span>
                        <span>·</span>
                        <span className="inline-flex items-center gap-1">
                          <Clock className="h-3 w-3" aria-hidden="true" />
                          {formatTimeAgo(entry.at)}
                        </span>
                      </div>
                    </div>
                  </li>
                ))}
              </ol>
            )}
          </section>
        ) : null}
      </div>
    </div>
  );
}
