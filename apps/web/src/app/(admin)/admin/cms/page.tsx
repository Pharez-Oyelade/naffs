'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowDown, ArrowUp, Globe, Plus, Trash2 } from 'lucide-react';
import Link from 'next/link';
import { useState, type FormEvent } from 'react';
import {
  CmsBlockSchema,
  hasPermission,
  type CmsBlock,
  type SiteSettingsInput,
} from '@naffs/shared';
import type { AuthMeUser } from '@/components/admin/AdminShell';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardDescription, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { ApiClientError, apiFetch } from '@/lib/api';

interface CmsPageDetail {
  slug: string;
  title: string;
  description?: string | null;
  draftBlocks: CmsBlock[];
  publishedBlocks: CmsBlock[];
  status: 'draft' | 'published';
  isPlaceholderSample: boolean;
  updatedAt?: string;
}

const BLOCK_TEMPLATES: Record<CmsBlock['blockType'], () => CmsBlock> = {
  hero_structured: () => ({
    id: `blk-${Date.now()}`,
    blockType: 'hero_structured',
    variant: 'default',
    showSpotlightSlot: true,
  }),
  rich_text: () => ({
    id: `blk-${Date.now()}`,
    blockType: 'rich_text',
    heading: 'Section Heading',
    body: {
      type: 'doc',
      content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Enter content copy here.' }] }],
    },
  }),
  stats_band: () => ({
    id: `blk-${Date.now()}`,
    blockType: 'stats_band',
    heading: 'Key Numbers',
    items: [{ label: 'States Covered', value: '37', note: 'Nationwide' }],
  }),
  milestone_timeline: () => ({
    id: `blk-${Date.now()}`,
    blockType: 'milestone_timeline',
    heading: 'Our History',
    items: [{ year: '2026', title: 'Milestone Title', description: 'Short milestone summary.' }],
  }),
  leadership_grid: () => ({
    id: `blk-${Date.now()}`,
    blockType: 'leadership_grid',
    heading: 'National Leadership',
    members: [{ name: 'Leader Name', office: 'Office Title', tenure: '2025–2027' }],
  }),
  faq_accordion: () => ({
    id: `blk-${Date.now()}`,
    blockType: 'faq_accordion',
    heading: 'Frequently Asked Questions',
    items: [{ question: 'Sample Question?', answer: 'Clear concise answer.' }],
  }),
  cta_banner: () => ({
    id: `blk-${Date.now()}`,
    blockType: 'cta_banner',
    heading: 'Call to Action Heading',
    primaryCta: { label: 'Learn More', href: '/about' },
    tone: 'navy',
  }),
  fellowship_finder_strip: () => ({
    id: `blk-${Date.now()}`,
    blockType: 'fellowship_finder_strip',
    heading: 'Find Your Fellowship',
    showMissingCampusLink: true,
  }),
  featured_events: () => ({
    id: `blk-${Date.now()}`,
    blockType: 'featured_events',
    heading: 'Upcoming Events',
    maxItems: 3,
  }),
  media_highlights: () => ({
    id: `blk-${Date.now()}`,
    blockType: 'media_highlights',
    heading: 'Media Highlights',
    maxItems: 4,
  }),
  latest_sermons: () => ({
    id: `blk-${Date.now()}`,
    blockType: 'latest_sermons',
    heading: 'Latest Sermons',
    maxItems: 3,
  }),
  gallery_preview: () => ({
    id: `blk-${Date.now()}`,
    blockType: 'gallery_preview',
    heading: 'Photo Gallery',
    maxItems: 4,
  }),
  journal_strip: () => ({
    id: `blk-${Date.now()}`,
    blockType: 'journal_strip',
    heading: 'From the Journal',
    maxItems: 3,
  }),
};

async function triggerRevalidate(tags: string[], paths: string[]) {
  await fetch('/api/revalidate', {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ tags, paths }),
  }).catch(() => {});
}

function SiteSettingsForm({
  initial,
  canWrite,
  onFeedback,
}: {
  initial: SiteSettingsInput;
  canWrite: boolean;
  onFeedback: (fb: { tone: 'success' | 'error'; text: string }) => void;
}) {
  const queryClient = useQueryClient();
  const [organizationName, setOrganizationName] = useState(initial.organizationName);
  const [shortName, setShortName] = useState(initial.shortName);
  const [tagline, setTagline] = useState(initial.tagline ?? '');
  const [contactEmail, setContactEmail] = useState(initial.contactEmail ?? '');
  const [contactPhone, setContactPhone] = useState(initial.contactPhone ?? '');
  const [navJson, setNavJson] = useState(JSON.stringify(initial.navLinks, null, 2));
  const [footerJson, setFooterJson] = useState(JSON.stringify(initial.footerLinks, null, 2));

  const saveMutation = useMutation({
    mutationFn: () => {
      const navLinks = JSON.parse(navJson) as SiteSettingsInput['navLinks'];
      const footerLinks = JSON.parse(footerJson) as SiteSettingsInput['footerLinks'];
      return apiFetch('/admin/cms/settings', {
        method: 'PUT',
        body: JSON.stringify({
          organizationName,
          shortName,
          tagline: tagline.trim() || undefined,
          contactEmail: contactEmail.trim() || undefined,
          contactPhone: contactPhone.trim() || undefined,
          navLinks,
          footerLinks,
          socials: initial.socials ?? {},
        }),
      });
    },
    onSuccess: async () => {
      await triggerRevalidate(['cms-settings'], ['/', '/about', '/leadership']);
      void queryClient.invalidateQueries({ queryKey: ['admin', 'cms', 'settings'] });
      onFeedback({ tone: 'success', text: 'Site settings saved and public cache revalidated.' });
    },
    onError: (err) => {
      onFeedback({
        tone: 'error',
        text: err instanceof ApiClientError ? err.message : 'Invalid JSON or failed to save settings.',
      });
    },
  });

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        saveMutation.mutate();
      }}
      className="space-y-4"
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <Label htmlFor="set-org">Organization Name</Label>
          <Input
            id="set-org"
            required
            value={organizationName}
            onChange={(e) => setOrganizationName(e.target.value)}
            className="mt-1"
          />
        </div>
        <div>
          <Label htmlFor="set-short">Short Name</Label>
          <Input
            id="set-short"
            required
            value={shortName}
            onChange={(e) => setShortName(e.target.value)}
            className="mt-1"
          />
        </div>
        <div className="sm:col-span-2">
          <Label htmlFor="set-tag">Tagline</Label>
          <Input
            id="set-tag"
            value={tagline}
            onChange={(e) => setTagline(e.target.value)}
            className="mt-1"
          />
        </div>
        <div>
          <Label htmlFor="set-email">Official Contact Email</Label>
          <Input
            id="set-email"
            type="email"
            value={contactEmail}
            onChange={(e) => setContactEmail(e.target.value)}
            className="mt-1"
          />
        </div>
        <div>
          <Label htmlFor="set-phone">Official Contact Phone</Label>
          <Input
            id="set-phone"
            value={contactPhone}
            onChange={(e) => setContactPhone(e.target.value)}
            className="mt-1"
          />
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <Label htmlFor="set-nav">Navigation Links JSON</Label>
          <textarea
            id="set-nav"
            rows={6}
            value={navJson}
            onChange={(e) => setNavJson(e.target.value)}
            className="mt-1 w-full rounded-lg border border-slate-500 p-3 font-mono text-xs"
          />
        </div>
        <div>
          <Label htmlFor="set-footer">Footer Links JSON</Label>
          <textarea
            id="set-footer"
            rows={6}
            value={footerJson}
            onChange={(e) => setFooterJson(e.target.value)}
            className="mt-1 w-full rounded-lg border border-slate-500 p-3 font-mono text-xs"
          />
        </div>
      </div>

      {canWrite ? (
        <div className="flex justify-end">
          <Button type="submit" disabled={saveMutation.isPending}>
            {saveMutation.isPending ? 'Saving…' : 'Save Site Settings'}
          </Button>
        </div>
      ) : null}
    </form>
  );
}

function PageBlocksEditor({
  initial,
  canWrite,
  canPublish,
  onFeedback,
}: {
  initial: CmsPageDetail;
  canWrite: boolean;
  canPublish: boolean;
  onFeedback: (fb: { tone: 'success' | 'error'; text: string }) => void;
}) {
  const queryClient = useQueryClient();
  const [title, setTitle] = useState(initial.title);
  const [description, setDescription] = useState(initial.description ?? '');
  const [isPlaceholderSample, setIsPlaceholderSample] = useState(initial.isPlaceholderSample);
  const [blocks, setBlocks] = useState<CmsBlock[]>(initial.draftBlocks);
  const [editingIndex, setEditingIndex] = useState<number | null>(null);
  const [blockJsonDraft, setBlockJsonDraft] = useState('');
  const [newBlockType, setNewBlockType] = useState<CmsBlock['blockType']>('rich_text');

  const publicPath =
    initial.slug === 'home'
      ? '/'
      : initial.slug === 'about' || initial.slug === 'leadership'
        ? `/${initial.slug}`
        : `/p/${initial.slug}`;

  const saveDraftMutation = useMutation({
    mutationFn: () =>
      apiFetch(`/admin/cms/pages/${initial.slug}`, {
        method: 'PUT',
        body: JSON.stringify({
          slug: initial.slug,
          title,
          description: description.trim() || undefined,
          blocks,
          isPlaceholderSample,
        }),
      }),
    onSuccess: () => {
      onFeedback({ tone: 'success', text: `Draft saved for "${initial.slug}".` });
      void queryClient.invalidateQueries({ queryKey: ['admin', 'cms', 'page', initial.slug] });
      void queryClient.invalidateQueries({ queryKey: ['admin', 'cms', 'pages'] });
    },
    onError: (err) => {
      onFeedback({
        tone: 'error',
        text: err instanceof ApiClientError ? err.message : 'Failed to save draft.',
      });
    },
  });

  const publishMutation = useMutation({
    mutationFn: () =>
      apiFetch(`/admin/cms/pages/${initial.slug}/publish`, {
        method: 'POST',
        body: JSON.stringify({}),
      }),
    onSuccess: async () => {
      await triggerRevalidate([`cms-page-${initial.slug}`], [publicPath]);
      onFeedback({ tone: 'success', text: `Published "${initial.slug}" live and revalidated cache.` });
      void queryClient.invalidateQueries({ queryKey: ['admin', 'cms', 'page', initial.slug] });
      void queryClient.invalidateQueries({ queryKey: ['admin', 'cms', 'pages'] });
    },
    onError: (err) => {
      onFeedback({
        tone: 'error',
        text: err instanceof ApiClientError ? err.message : 'Failed to publish page.',
      });
    },
  });

  function moveBlock(index: number, delta: -1 | 1) {
    const nextIdx = index + delta;
    if (nextIdx < 0 || nextIdx >= blocks.length) return;
    const copy = [...blocks];
    const [moved] = copy.splice(index, 1);
    if (!moved) return;
    copy.splice(nextIdx, 0, moved);
    setBlocks(copy);
    setEditingIndex(null);
  }

  function applyBlockJson() {
    if (editingIndex === null) return;
    try {
      const parsedJson = JSON.parse(blockJsonDraft) as unknown;
      const validated = CmsBlockSchema.parse(parsedJson);
      const copy = [...blocks];
      copy[editingIndex] = validated;
      setBlocks(copy);
      setEditingIndex(null);
      onFeedback({ tone: 'success', text: `Updated block #${editingIndex + 1} locally. Click Save Draft to persist.` });
    } catch (err) {
      onFeedback({
        tone: 'error',
        text: err instanceof Error ? err.message : 'Block JSON failed Zod validation.',
      });
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Badge tone={initial.status === 'published' ? 'success' : 'warning'}>
            {initial.status}
          </Badge>
          <code className="text-xs text-[var(--text-secondary)]">{publicPath}</code>
        </div>
        <Link
          href={publicPath}
          target="_blank"
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-[var(--brand-navy)] underline"
        >
          <Globe className="h-4 w-4" aria-hidden="true" />
          Open Public Page
        </Link>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <Label htmlFor="pg-title">Page Title (SEO)</Label>
          <Input
            id="pg-title"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            className="mt-1"
          />
        </div>
        <div>
          <Label htmlFor="pg-desc">Meta Description</Label>
          <Input
            id="pg-desc"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            className="mt-1"
          />
        </div>
      </div>

      <label className="inline-flex items-center gap-2 text-sm font-medium text-[var(--text-secondary)]">
        <input
          type="checkbox"
          checked={isPlaceholderSample}
          onChange={(e) => setIsPlaceholderSample(e.target.checked)}
          className="h-4 w-4 accent-[var(--brand-navy)]"
        />
        Display visible &ldquo;Sample Placeholder&rdquo; badge until official leadership copy is approved
      </label>

      <div className="space-y-3">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <h3 className="text-base font-bold text-[var(--brand-navy)]">
            Ordered Section Blocks ({blocks.length})
          </h3>
          {canWrite ? (
            <div className="flex flex-wrap items-center gap-2">
              <select
                aria-label="Select block type to add"
                value={newBlockType}
                onChange={(e) => setNewBlockType(e.target.value as CmsBlock['blockType'])}
                className="min-h-10 rounded-lg border border-slate-500 bg-white px-3 text-sm"
              >
                {(Object.keys(BLOCK_TEMPLATES) as Array<CmsBlock['blockType']>).map((bt) => (
                  <option key={bt} value={bt}>
                    {bt}
                  </option>
                ))}
              </select>
              <Button
                variant="secondary"
                className="min-h-10 px-3 text-xs"
                onClick={() => setBlocks((prev) => [...prev, BLOCK_TEMPLATES[newBlockType]()])}
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                Add Block
              </Button>
            </div>
          ) : null}
        </div>

        <ol className="space-y-3">
          {blocks.map((block, index) => (
            <li
              key={`${block.id}-${index}`}
              className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-ivory)] p-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Badge tone="navy">{block.blockType}</Badge>
                  <span className="text-sm font-semibold text-[var(--text-primary)]">
                    {'heading' in block && block.heading ? block.heading : block.id}
                  </span>
                </div>

                {canWrite ? (
                  <div className="flex items-center gap-1.5">
                    <Button
                      variant="secondary"
                      className="min-h-9 px-2.5 text-xs"
                      onClick={() => {
                        if (editingIndex === index) {
                          setEditingIndex(null);
                        } else {
                          setEditingIndex(index);
                          setBlockJsonDraft(JSON.stringify(block, null, 2));
                        }
                      }}
                    >
                      {editingIndex === index ? 'Close JSON' : 'Edit Block'}
                    </Button>
                    <Button
                      variant="secondary"
                      className="min-h-9 px-2"
                      aria-label={`Move block ${index + 1} up`}
                      onClick={() => moveBlock(index, -1)}
                    >
                      <ArrowUp className="h-3.5 w-3.5" aria-hidden="true" />
                    </Button>
                    <Button
                      variant="secondary"
                      className="min-h-9 px-2"
                      aria-label={`Move block ${index + 1} down`}
                      onClick={() => moveBlock(index, 1)}
                    >
                      <ArrowDown className="h-3.5 w-3.5" aria-hidden="true" />
                    </Button>
                    <Button
                      variant="secondary"
                      className="min-h-9 px-2 text-red-800"
                      aria-label={`Remove block ${index + 1}`}
                      onClick={() => setBlocks((prev) => prev.filter((_, i) => i !== index))}
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    </Button>
                  </div>
                ) : null}
              </div>

              {editingIndex === index ? (
                <div className="mt-3 space-y-2">
                  <Label htmlFor={`blk-json-${index}`}>Typed Block JSON (validated by Zod)</Label>
                  <textarea
                    id={`blk-json-${index}`}
                    rows={8}
                    value={blockJsonDraft}
                    onChange={(e) => setBlockJsonDraft(e.target.value)}
                    className="w-full rounded-lg border border-slate-500 bg-white p-3 font-mono text-xs"
                  />
                  <div className="flex justify-end gap-2">
                    <Button
                      variant="secondary"
                      className="min-h-9 px-3 text-xs"
                      onClick={() => setEditingIndex(null)}
                    >
                      Cancel
                    </Button>
                    <Button className="min-h-9 px-3 text-xs" onClick={applyBlockJson}>
                      Apply Block Changes
                    </Button>
                  </div>
                </div>
              ) : null}
            </li>
          ))}
        </ol>
      </div>

      <div className="flex flex-wrap justify-end gap-3 border-t border-[var(--border-subtle)] pt-4">
        {canWrite ? (
          <Button
            variant="secondary"
            disabled={saveDraftMutation.isPending}
            onClick={() => saveDraftMutation.mutate()}
          >
            {saveDraftMutation.isPending ? 'Saving Draft…' : 'Save Draft'}
          </Button>
        ) : null}
        {canPublish ? (
          <Button disabled={publishMutation.isPending} onClick={() => publishMutation.mutate()}>
            {publishMutation.isPending ? 'Publishing…' : 'Publish Live'}
          </Button>
        ) : null}
      </div>
    </div>
  );
}

export default function AdminCmsPage() {
  const [activeTab, setActiveTab] = useState<'pages' | 'settings'>('pages');
  const [selectedSlug, setSelectedSlug] = useState('home');
  const [customSlugInput, setCustomSlugInput] = useState('');
  const [feedback, setFeedback] = useState<{ tone: 'success' | 'error'; text: string } | null>(null);

  const meQuery = useQuery({
    queryKey: ['auth', 'me'],
    queryFn: () => apiFetch<{ user: AuthMeUser }>('/auth/me'),
  });

  const settingsQuery = useQuery({
    queryKey: ['admin', 'cms', 'settings'],
    queryFn: () => apiFetch<{ settings: SiteSettingsInput }>('/admin/cms/settings'),
  });

  const pagesQuery = useQuery({
    queryKey: ['admin', 'cms', 'pages'],
    queryFn: () => apiFetch<{ items: Array<{ slug: string; title: string; status: string }> }>('/admin/cms/pages'),
  });

  const pageDetailQuery = useQuery({
    queryKey: ['admin', 'cms', 'page', selectedSlug],
    queryFn: () => apiFetch<{ page: CmsPageDetail }>(`/admin/cms/pages/${selectedSlug}`),
    retry: false,
  });

  const roles = meQuery.data?.user.roles ?? [];
  const canWrite = hasPermission(roles, 'cms:write');
  const canPublish = hasPermission(roles, 'cms:publish');

  const knownSlugs = Array.from(
    new Set(['home', 'about', 'leadership', ...(pagesQuery.data?.items.map((p) => p.slug) ?? [])]),
  );

  function handleCustomSlugSubmit(e: FormEvent) {
    e.preventDefault();
    const cleaned = customSlugInput
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9-]+/g, '-');
    if (cleaned) {
      setSelectedSlug(cleaned);
      setCustomSlugInput('');
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 tabIndex={-1} className="text-2xl font-bold text-[var(--brand-navy)]">
          CMS & Global Site Settings
        </h1>
        <p className="mt-1 text-sm text-[var(--text-secondary)]">
          Manage typed page sections and global navigation without changing backend schemas as page designs evolve.
        </p>
      </div>

      <div className="flex gap-2" role="tablist" aria-label="CMS Sections">
        <Button
          role="tab"
          aria-selected={activeTab === 'pages'}
          variant={activeTab === 'pages' ? 'primary' : 'secondary'}
          onClick={() => setActiveTab('pages')}
        >
          Pages & Section Blocks
        </Button>
        <Button
          role="tab"
          aria-selected={activeTab === 'settings'}
          variant={activeTab === 'settings' ? 'primary' : 'secondary'}
          onClick={() => setActiveTab('settings')}
        >
          Global Site Settings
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

      {activeTab === 'settings' ? (
        <Card>
          <CardTitle>Global Site Settings</CardTitle>
          <CardDescription>Controls public header navigation, footer links, and national contact info.</CardDescription>
          <div className="mt-5">
            {settingsQuery.data?.settings ? (
              <SiteSettingsForm
                key={JSON.stringify(settingsQuery.data.settings)}
                initial={settingsQuery.data.settings}
                canWrite={canWrite}
                onFeedback={setFeedback}
              />
            ) : (
              <p className="text-sm text-[var(--text-secondary)]">Loading settings…</p>
            )}
          </div>
        </Card>
      ) : (
        <div className="space-y-4">
          <Card>
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div className="flex flex-wrap gap-2">
                {knownSlugs.map((slug) => (
                  <Button
                    key={slug}
                    variant={selectedSlug === slug ? 'primary' : 'secondary'}
                    className="min-h-10 px-3 text-xs"
                    onClick={() => setSelectedSlug(slug)}
                  >
                    /{slug === 'home' ? '' : slug}
                  </Button>
                ))}
              </div>

              {canWrite ? (
                <form onSubmit={handleCustomSlugSubmit} className="flex items-center gap-2">
                  <Input
                    aria-label="New custom page slug"
                    value={customSlugInput}
                    onChange={(e) => setCustomSlugInput(e.target.value)}
                    placeholder="custom-page-slug"
                    className="min-h-10 w-44 text-sm"
                  />
                  <Button type="submit" variant="secondary" className="min-h-10 px-3 text-xs">
                    Open / Create
                  </Button>
                </form>
              ) : null}
            </div>
          </Card>

          <Card>
            {pageDetailQuery.data?.page ? (
              <PageBlocksEditor
                key={`${pageDetailQuery.data.page.slug}-${pageDetailQuery.data.page.updatedAt ?? 'default'}`}
                initial={pageDetailQuery.data.page}
                canWrite={canWrite}
                canPublish={canPublish}
                onFeedback={setFeedback}
              />
            ) : pageDetailQuery.isError ? (
              <PageBlocksEditor
                key={`new-${selectedSlug}`}
                initial={{
                  slug: selectedSlug,
                  title: selectedSlug.replace(/-/g, ' '),
                  description: '',
                  draftBlocks: [],
                  publishedBlocks: [],
                  status: 'draft',
                  isPlaceholderSample: false,
                }}
                canWrite={canWrite}
                canPublish={canPublish}
                onFeedback={setFeedback}
              />
            ) : (
              <p className="text-sm text-[var(--text-secondary)]">Loading page editor…</p>
            )}
          </Card>
        </div>
      )}
    </div>
  );
}
