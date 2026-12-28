'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { ColumnDef } from '@tanstack/react-table';
import {
  Archive,
  CheckCircle2,
  ExternalLink,
  Eye,
  Info,
  Layers,
  Megaphone,
  Plus,
} from 'lucide-react';
import Link from 'next/link';
import { useState, type FormEvent } from 'react';
import {
  buildCloudinaryImageUrl,
  hasPermission,
  HERO_SLIDES_MIN,
  type CloudinaryAsset,
  type HeroConfig,
  type HeroSlide,
} from '@naffs/shared';
import type { AuthMeUser } from '@/components/admin/AdminShell';
import {
  AdminAlertBanner,
  AdminPageHeader,
  AdminSegmentedTabs,
} from '@/components/admin/AdminUi';
import { CloudinaryImageField } from '@/components/admin/CloudinaryImageField';
import { HeroSlidesManager } from '@/components/admin/HeroSlidesManager';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardDescription, CardTitle } from '@/components/ui/card';
import { DataTable } from '@/components/ui/data-table';
import { ModalDialog } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { ApiClientError, apiFetch } from '@/lib/api';

interface SpotlightRow {
  _id: string;
  title: string;
  badge?: string | null;
  summary?: string | null;
  posterImage: CloudinaryAsset;
  mobilePosterImage?: CloudinaryAsset | null;
  announcementBarText?: string | null;
  cta: { label: string; href: string };
  startAt: string;
  endAt: string;
  status: 'draft' | 'approved' | 'archived';
}

type HeroTab = 'hero' | 'spotlights';

async function revalidateHeroCache() {
  await fetch('/api/revalidate', {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ tags: ['cms-hero'], paths: ['/'] }),
  }).catch(() => {});
}

function HeroConfigForm({
  initial,
  onFeedback,
}: {
  initial: HeroConfig;
  onFeedback: (fb: { tone: 'success' | 'error'; text: string }) => void;
}) {
  const queryClient = useQueryClient();
  const [eyebrow, setEyebrow] = useState(initial.eyebrow ?? '');
  const [headline, setHeadline] = useState(initial.headline);
  const [subheadline, setSubheadline] = useState(initial.subheadline);
  const [primaryLabel, setPrimaryLabel] = useState(initial.primaryCta.label);
  const [primaryHref, setPrimaryHref] = useState(initial.primaryCta.href);
  const [secondaryLabel, setSecondaryLabel] = useState(initial.secondaryCta?.label ?? '');
  const [secondaryHref, setSecondaryHref] = useState(initial.secondaryCta?.href ?? '');
  const [slides, setSlides] = useState<HeroSlide[]>(initial.slides ?? []);

  const hasInvalidSlideCount = slides.length > 0 && slides.length < HERO_SLIDES_MIN;

  const saveMutation = useMutation({
    mutationFn: () =>
      apiFetch<{ config: HeroConfig }>('/admin/hero/config', {
        method: 'PUT',
        body: JSON.stringify({
          eyebrow: eyebrow.trim() || undefined,
          headline: headline.trim(),
          subheadline: subheadline.trim(),
          primaryCta: { label: primaryLabel.trim(), href: primaryHref.trim() },
          secondaryCta:
            secondaryLabel.trim() && secondaryHref.trim()
              ? { label: secondaryLabel.trim(), href: secondaryHref.trim() }
              : undefined,
          media: initial.media?.publicId ? initial.media : undefined,
          slides,
        }),
      }),
    onSuccess: async () => {
      await revalidateHeroCache();
      void queryClient.invalidateQueries({ queryKey: ['admin', 'hero', 'config'] });
      onFeedback({
        tone: 'success',
        text: 'Homepage hero copy and photo strip saved and published.',
      });
    },
    onError: (err) => {
      onFeedback({
        tone: 'error',
        text: err instanceof ApiClientError ? err.message : 'Failed to save Hero config.',
      });
    },
  });

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    saveMutation.mutate();
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <Label htmlFor="hero-headline">Primary Headline</Label>
          <Input
            id="hero-headline"
            required
            value={headline}
            onChange={(e) => setHeadline(e.target.value)}
            className="mt-1.5"
          />
        </div>

        <div className="sm:col-span-2">
          <Label htmlFor="hero-sub">Subheadline</Label>
          <textarea
            id="hero-sub"
            rows={3}
            required
            value={subheadline}
            onChange={(e) => setSubheadline(e.target.value)}
            className="mt-1.5 w-full rounded-xl border border-[#d4c7b8] bg-white p-3 text-sm text-[var(--text-primary)] transition-colors focus-visible:border-[var(--brand-navy)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand-navy)]/20"
          />
        </div>

        <div>
          <Label htmlFor="hero-cta1-label">Primary Button Label</Label>
          <Input
            id="hero-cta1-label"
            required
            value={primaryLabel}
            onChange={(e) => setPrimaryLabel(e.target.value)}
            className="mt-1.5"
          />
        </div>
        <div>
          <Label htmlFor="hero-cta1-href">Primary Button Link</Label>
          <Input
            id="hero-cta1-href"
            required
            value={primaryHref}
            onChange={(e) => setPrimaryHref(e.target.value)}
            className="mt-1.5"
          />
        </div>

        <div>
          <Label htmlFor="hero-cta2-label">Secondary Button Label (optional)</Label>
          <Input
            id="hero-cta2-label"
            value={secondaryLabel}
            onChange={(e) => setSecondaryLabel(e.target.value)}
            className="mt-1.5"
          />
        </div>
        <div>
          <Label htmlFor="hero-cta2-href">Secondary Button Link (optional)</Label>
          <Input
            id="hero-cta2-href"
            value={secondaryHref}
            onChange={(e) => setSecondaryHref(e.target.value)}
            className="mt-1.5"
          />
        </div>

        <div className="sm:col-span-2">
          <Label htmlFor="hero-eyebrow">Internal Reference Tag (optional, hidden on homepage)</Label>
          <Input
            id="hero-eyebrow"
            value={eyebrow}
            onChange={(e) => setEyebrow(e.target.value)}
            placeholder="Optional seasonal note or tagline"
            className="mt-1.5"
          />
        </div>
      </div>

      <HeroSlidesManager slides={slides} onChange={setSlides} />

      <div className="flex justify-end border-t border-[var(--border-subtle)] pt-4">
        <Button type="submit" disabled={saveMutation.isPending || hasInvalidSlideCount}>
          {saveMutation.isPending ? 'Saving…' : 'Save Homepage Hero'}
        </Button>
      </div>
    </form>
  );
}

export default function AdminHeroPage() {
  const queryClient = useQueryClient();
  const [activeTab, setActiveTab] = useState<HeroTab>('hero');
  const [feedback, setFeedback] = useState<{ tone: 'success' | 'error'; text: string } | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [previewItem, setPreviewItem] = useState<SpotlightRow | null>(null);
  const [previewViewport, setPreviewViewport] = useState<'desktop' | 'mobile'>('desktop');

  // New Spotlight form state
  const [title, setTitle] = useState('');
  const [badge, setBadge] = useState('Upcoming Campaign');
  const [summary, setSummary] = useState('');
  const [announcementBarText, setAnnouncementBarText] = useState('');
  const [ctaLabel, setCtaLabel] = useState('View Details');
  const [ctaHref, setCtaHref] = useState('/about');
  const [startAt, setStartAt] = useState('');
  const [endAt, setEndAt] = useState('');
  const [posterImage, setPosterImage] = useState<CloudinaryAsset | undefined>({
    publicId: '',
    width: 1200,
    height: 800,
    altText: '',
  });
  const [mobilePosterImage, setMobilePosterImage] = useState<CloudinaryAsset | undefined>(undefined);

  const meQuery = useQuery({
    queryKey: ['auth', 'me'],
    queryFn: () => apiFetch<{ user: AuthMeUser }>('/auth/me'),
  });

  const configQuery = useQuery({
    queryKey: ['admin', 'hero', 'config'],
    queryFn: () => apiFetch<{ config: HeroConfig }>('/admin/hero/config'),
  });

  const spotlightsQuery = useQuery({
    queryKey: ['admin', 'hero', 'spotlights'],
    queryFn: () => apiFetch<{ items: SpotlightRow[] }>('/admin/hero/spotlights'),
  });

  const canActivate = hasPermission(meQuery.data?.user.roles ?? [], 'hero:activate');
  const cloudName = process.env.NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME;
  const spotlights = spotlightsQuery.data?.items ?? [];

  const createSpotlightMutation = useMutation({
    mutationFn: () =>
      apiFetch('/admin/hero/spotlights', {
        method: 'POST',
        body: JSON.stringify({
          title,
          badge: badge.trim() || undefined,
          summary: summary.trim() || undefined,
          announcementBarText: announcementBarText.trim() || undefined,
          posterImage,
          mobilePosterImage: mobilePosterImage?.publicId ? mobilePosterImage : undefined,
          cta: { label: ctaLabel, href: ctaHref },
          startAt: new Date(startAt).toISOString(),
          endAt: new Date(endAt).toISOString(),
        }),
      }),
    onSuccess: () => {
      setFeedback({
        tone: 'success',
        text: 'Spotlight draft created. A National Admin must approve it before it goes live.',
      });
      setTitle('');
      setSummary('');
      setAnnouncementBarText('');
      setCreateOpen(false);
      void queryClient.invalidateQueries({ queryKey: ['admin', 'hero', 'spotlights'] });
    },
    onError: (err) => {
      setFeedback({
        tone: 'error',
        text: err instanceof ApiClientError ? err.message : 'Failed to create spotlight.',
      });
    },
  });

  const approveMutation = useMutation({
    mutationFn: (id: string) =>
      apiFetch(`/admin/hero/spotlights/${id}/approve`, { method: 'POST', body: JSON.stringify({}) }),
    onSuccess: async () => {
      await revalidateHeroCache();
      setFeedback({ tone: 'success', text: 'Spotlight approved and scheduled.' });
      void queryClient.invalidateQueries({ queryKey: ['admin', 'hero', 'spotlights'] });
    },
    onError: (err) => {
      setFeedback({
        tone: 'error',
        text: err instanceof ApiClientError ? err.message : 'Could not approve spotlight.',
      });
    },
  });

  const archiveMutation = useMutation({
    mutationFn: (id: string) =>
      apiFetch(`/admin/hero/spotlights/${id}/archive`, { method: 'POST', body: JSON.stringify({}) }),
    onSuccess: async () => {
      await revalidateHeroCache();
      setFeedback({ tone: 'success', text: 'Spotlight archived — homepage restored to default.' });
      void queryClient.invalidateQueries({ queryKey: ['admin', 'hero', 'spotlights'] });
    },
    onError: (err) => {
      setFeedback({
        tone: 'error',
        text: err instanceof ApiClientError ? err.message : 'Could not archive spotlight.',
      });
    },
  });

  const columns: ColumnDef<SpotlightRow>[] = [
    {
      header: 'Spotlight',
      cell: ({ row }) => (
        <div>
          <p className="font-semibold text-[var(--brand-navy)]">{row.original.title}</p>
          {row.original.badge ? (
            <p className="text-xs text-[var(--text-secondary)]">{row.original.badge}</p>
          ) : null}
        </div>
      ),
    },
    {
      header: 'Schedule Window',
      cell: ({ row }) => (
        <span className="text-xs text-[var(--text-secondary)]">
          {new Date(row.original.startAt).toLocaleString('en-NG', {
            dateStyle: 'medium',
            timeStyle: 'short',
          })}{' '}
          →{' '}
          {new Date(row.original.endAt).toLocaleString('en-NG', {
            dateStyle: 'medium',
            timeStyle: 'short',
          })}
        </span>
      ),
    },
    {
      header: 'Status',
      cell: ({ row }) => {
        const s = row.original.status;
        return (
          <Badge tone={s === 'approved' ? 'success' : s === 'draft' ? 'warning' : 'neutral'}>
            {s}
          </Badge>
        );
      },
    },
    {
      header: 'Actions',
      cell: ({ row }) => (
        <div className="flex flex-wrap gap-2">
          <Button
            variant="secondary"
            className="min-h-9 px-2.5 py-1 text-xs"
            onClick={() => {
              setPreviewItem(row.original);
              setPreviewViewport('desktop');
            }}
          >
            <Eye className="h-3.5 w-3.5" aria-hidden="true" />
            Preview
          </Button>
          {canActivate && row.original.status !== 'approved' ? (
            <Button
              className="min-h-9 px-2.5 py-1 text-xs"
              onClick={() => approveMutation.mutate(row.original._id)}
            >
              <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
              Approve
            </Button>
          ) : null}
          {canActivate && row.original.status === 'approved' ? (
            <Button
              variant="secondary"
              className="min-h-9 px-2.5 py-1 text-xs"
              onClick={() => archiveMutation.mutate(row.original._id)}
            >
              <Archive className="h-3.5 w-3.5" aria-hidden="true" />
              Archive
            </Button>
          ) : null}
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <AdminPageHeader
        eyebrow="Website & Homepage"
        title="Homepage Hero"
        description="Manage the main homepage headline, calls to action, and the overflowing photo strip below it."
        actions={
          <>
            <Link
              href="/"
              target="_blank"
              className="inline-flex min-h-10 items-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-white px-3.5 py-2 text-xs font-semibold text-[var(--brand-navy)] hover:bg-[var(--surface-muted)]"
            >
              <span>View Homepage</span>
              <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
            {activeTab === 'spotlights' ? (
              <Button onClick={() => setCreateOpen(true)}>
                <Plus className="h-4 w-4" aria-hidden="true" />
                Schedule Spotlight
              </Button>
            ) : null}
          </>
        }
      />

      {feedback ? (
        <AdminAlertBanner
          tone={feedback.tone}
          text={feedback.text}
          onDismiss={() => setFeedback(null)}
        />
      ) : null}

      <AdminSegmentedTabs
        ariaLabel="Homepage hero sections"
        activeTab={activeTab}
        onChange={setActiveTab}
        tabs={[
          { id: 'hero', label: 'Hero Copy & Photo Strip', icon: Layers },
          {
            id: 'spotlights',
            label: 'Announcement Spotlights',
            count: spotlights.length,
            icon: Megaphone,
          },
        ]}
      />

      {activeTab === 'hero' ? (
        <Card>
          <CardTitle>Headline, Buttons &amp; Photo Strip</CardTitle>
          <CardDescription>
            Changes update the public homepage immediately while keeping the editorial layout consistent across desktop and mobile.
          </CardDescription>
          <div className="mt-5">
            {configQuery.data?.config ? (
              <HeroConfigForm
                key={JSON.stringify(configQuery.data.config)}
                initial={configQuery.data.config}
                onFeedback={setFeedback}
              />
            ) : (
              <p className="text-sm text-[var(--text-secondary)]">Loading hero configuration…</p>
            )}
          </div>
        </Card>
      ) : (
        <div className="space-y-4">
          <div className="flex items-start gap-3 rounded-2xl border border-[var(--border-subtle)] bg-white px-4 py-3.5 text-sm text-[var(--text-secondary)]">
            <Info className="mt-0.5 h-4 w-4 shrink-0 text-[var(--brand-amber)]" aria-hidden="true" />
            <p>
              To show a timed registration popup for an active congress or summit, toggle{' '}
              <strong className="font-semibold text-[var(--brand-navy)]">Registration Popup</strong>{' '}
              directly inside{' '}
              <Link
                href="/admin/events"
                className="font-semibold text-[var(--brand-navy)] underline underline-offset-2"
              >
                Events &amp; Tickets
              </Link>
              . Use Announcement Spotlights here only for standalone non-event banners.
            </p>
          </div>

          <DataTable
            caption="Scheduled Announcement Spotlights"
            columns={columns}
            data={spotlights}
            emptyMessage={
              spotlightsQuery.isLoading
                ? 'Loading spotlights…'
                : 'No announcement spotlights scheduled yet.'
            }
          />
        </div>
      )}

      <ModalDialog
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        size="lg"
        title="Schedule Announcement Spotlight"
        description="Draft a time-windowed promotional spotlight card and optional announcement bar."
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            createSpotlightMutation.mutate();
          }}
          className="space-y-4"
        >
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <Label htmlFor="sp-title">Spotlight Title</Label>
              <Input
                id="sp-title"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="mt-1"
              />
            </div>
            <div>
              <Label htmlFor="sp-badge">Badge (optional)</Label>
              <Input
                id="sp-badge"
                value={badge}
                onChange={(e) => setBadge(e.target.value)}
                className="mt-1"
              />
            </div>
          </div>

          <div>
            <Label htmlFor="sp-summary">Accessible Summary / Description</Label>
            <Input
              id="sp-summary"
              value={summary}
              onChange={(e) => setSummary(e.target.value)}
              placeholder="Date, venue, and short invite text"
              className="mt-1"
            />
          </div>

          <div>
            <Label htmlFor="sp-bar">Top Announcement Bar Text (optional)</Label>
            <Input
              id="sp-bar"
              value={announcementBarText}
              onChange={(e) => setAnnouncementBarText(e.target.value)}
              placeholder="e.g. National prayer week begins this Monday"
              className="mt-1"
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <Label htmlFor="sp-cta-label">CTA Label</Label>
              <Input
                id="sp-cta-label"
                required
                value={ctaLabel}
                onChange={(e) => setCtaLabel(e.target.value)}
                className="mt-1"
              />
            </div>
            <div>
              <Label htmlFor="sp-cta-href">CTA Link</Label>
              <Input
                id="sp-cta-href"
                required
                value={ctaHref}
                onChange={(e) => setCtaHref(e.target.value)}
                className="mt-1"
              />
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <Label htmlFor="sp-start">Start Date &amp; Time</Label>
              <Input
                id="sp-start"
                type="datetime-local"
                required
                value={startAt}
                onChange={(e) => setStartAt(e.target.value)}
                className="mt-1"
              />
            </div>
            <div>
              <Label htmlFor="sp-end">End Date &amp; Time</Label>
              <Input
                id="sp-end"
                type="datetime-local"
                required
                value={endAt}
                onChange={(e) => setEndAt(e.target.value)}
                className="mt-1"
              />
            </div>
          </div>

          <CloudinaryImageField
            label="Desktop Spotlight Poster"
            folder="hero"
            value={posterImage}
            onChange={setPosterImage}
            required
            aspectHint="Landscape or square card artwork (e.g. 1200x800). Alt text is required."
          />

          <CloudinaryImageField
            label="Mobile Portrait Poster (optional)"
            folder="hero"
            value={mobilePosterImage}
            onChange={setMobilePosterImage}
            aspectHint="Optional portrait flyer (4:5 ratio) used on smaller screens."
          />

          <div className="flex justify-end gap-3 pt-2">
            <Button variant="secondary" onClick={() => setCreateOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={createSpotlightMutation.isPending}>
              Create Draft Spotlight
            </Button>
          </div>
        </form>
      </ModalDialog>

      <ModalDialog
        open={Boolean(previewItem)}
        onClose={() => setPreviewItem(null)}
        title={previewItem ? `Preview: ${previewItem.title}` : 'Preview'}
        description="Check desktop and mobile artwork crops before approval."
      >
        {previewItem ? (
          <div className="space-y-4">
            <div className="flex gap-2">
              <Button
                variant={previewViewport === 'desktop' ? 'primary' : 'secondary'}
                className="min-h-9 px-3 text-xs"
                onClick={() => setPreviewViewport('desktop')}
              >
                Desktop Crop
              </Button>
              <Button
                variant={previewViewport === 'mobile' ? 'primary' : 'secondary'}
                className="min-h-9 px-3 text-xs"
                onClick={() => setPreviewViewport('mobile')}
              >
                Mobile Crop
              </Button>
            </div>

            {previewItem.announcementBarText ? (
              <div className="rounded-lg bg-[var(--brand-amber-bright)] px-3 py-2 text-xs font-semibold text-[var(--brand-navy-deep)]">
                {previewItem.announcementBarText}
              </div>
            ) : null}

            <div
              className={
                previewViewport === 'mobile'
                  ? 'mx-auto max-w-[320px] rounded-xl border border-[var(--border-subtle)] bg-[var(--brand-navy)] p-4 text-white'
                  : 'rounded-xl border border-[var(--border-subtle)] bg-[var(--brand-navy)] p-5 text-white'
              }
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={buildCloudinaryImageUrl(
                  cloudName,
                  previewViewport === 'mobile' && previewItem.mobilePosterImage?.publicId
                    ? previewItem.mobilePosterImage.publicId
                    : previewItem.posterImage.publicId,
                  { width: previewViewport === 'mobile' ? 480 : 800 },
                )}
                alt={previewItem.posterImage.altText}
                width={previewItem.posterImage.width}
                height={previewItem.posterImage.height}
                className="w-full rounded-lg object-cover"
              />
              <p className="mt-3 text-base font-bold">{previewItem.title}</p>
              {previewItem.summary ? (
                <p className="mt-1 text-xs text-white/80">{previewItem.summary}</p>
              ) : null}
              <p className="mt-2 text-xs font-semibold text-[var(--brand-amber-bright)]">
                CTA: {previewItem.cta.label} ({previewItem.cta.href})
              </p>
            </div>
          </div>
        ) : null}
      </ModalDialog>
    </div>
  );
}
