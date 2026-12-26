'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertCircle,
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  EyeOff,
  FilePlus2,
  FileText,
  Globe,
  Layers,
  Plus,
  Rocket,
  Save,
  Settings,
  Trash2,
} from 'lucide-react';
import Link from 'next/link';
import { useId, useMemo, useRef, useState, type FormEvent } from 'react';
import {
  CmsPageSchema,
  hasPermission,
  type CmsBlock,
  type SiteSettingsInput,
} from '@naffs/shared';
import type { AuthMeUser } from '@/components/admin/AdminShell';
import { CmsBlockFormEditor } from '@/components/admin/cms/CmsBlockFormEditor';
import {
  CMS_BLOCK_CATALOG,
  CMS_BLOCK_META_BY_TYPE,
  buildStarterBlocks,
  getBlockDisplayTitle,
  getBlockSummary,
  getFriendlyPageLabel,
  getPublicPathForSlug,
  slugifyPageTitle,
  type PageStarterTemplate,
} from '@/components/admin/cms/cmsBlockMeta';
import { SiteSettingsForm } from '@/components/admin/cms/SiteSettingsForm';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardDescription, CardTitle } from '@/components/ui/card';
import { ModalDialog } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { ApiClientError, apiFetch } from '@/lib/api';

interface CmsPageListItem {
  slug: string;
  title?: string;
  description?: string | null;
  status: 'draft' | 'published';
  isPlaceholderSample?: boolean;
  updatedAt?: string;
}

interface CmsPageDetail {
  slug: string;
  title: string;
  description?: string | null;
  draftBlocks: CmsBlock[];
  publishedBlocks: CmsBlock[];
  status: 'draft' | 'published';
  isPlaceholderSample: boolean;
  updatedAt?: string;
  isUnsavedNew?: boolean;
}

const CORE_PAGE_SLUGS = ['home', 'about', 'leadership'] as const;

async function triggerRevalidate(tags: string[], paths: string[]) {
  await fetch('/api/revalidate', {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ tags, paths }),
  }).catch(() => {});
}

function AddSectionDialog({
  open,
  onClose,
  onAdd,
}: {
  open: boolean;
  onClose: () => void;
  onAdd: (blockType: CmsBlock['blockType']) => void;
}) {
  const contentBlocks = CMS_BLOCK_CATALOG.filter((b) => b.category === 'content');
  const dynamicBlocks = CMS_BLOCK_CATALOG.filter((b) => b.category === 'dynamic');

  return (
    <ModalDialog
      open={open}
      onClose={onClose}
      title="Add a Page Section"
      description="Choose the type of section you want to add to this page."
    >
      <div className="max-h-[65vh] space-y-5 overflow-y-auto pr-1">
        <section className="space-y-2.5">
          <h2 className="text-xs font-bold uppercase tracking-wider text-[var(--brand-amber)]">
            Content &amp; People
          </h2>
          <div className="grid gap-2.5 sm:grid-cols-2">
            {contentBlocks.map((item) => (
              <button
                key={item.type}
                type="button"
                onClick={() => {
                  onAdd(item.type);
                  onClose();
                }}
                className="flex flex-col items-start rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-ivory)]/70 p-3.5 text-left transition-colors hover:border-[var(--brand-navy)] hover:bg-white"
              >
                <span className="text-sm font-bold text-[var(--brand-navy)]">{item.label}</span>
                <span className="mt-1 text-xs leading-relaxed text-[var(--text-secondary)]">
                  {item.shortDescription}
                </span>
              </button>
            ))}
          </div>
        </section>

        <section className="space-y-2.5">
          <h2 className="text-xs font-bold uppercase tracking-wider text-[var(--brand-amber)]">
            Live Dynamic Feeds
          </h2>
          <div className="grid gap-2.5 sm:grid-cols-2">
            {dynamicBlocks.map((item) => (
              <button
                key={item.type}
                type="button"
                onClick={() => {
                  onAdd(item.type);
                  onClose();
                }}
                className="flex flex-col items-start rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-ivory)]/70 p-3.5 text-left transition-colors hover:border-[var(--brand-navy)] hover:bg-white"
              >
                <span className="text-sm font-bold text-[var(--brand-navy)]">{item.label}</span>
                <span className="mt-1 text-xs leading-relaxed text-[var(--text-secondary)]">
                  {item.shortDescription}
                </span>
              </button>
            ))}
          </div>
        </section>
      </div>
    </ModalDialog>
  );
}

function CreatePageDialog({
  open,
  existingSlugs,
  onClose,
  onCreate,
}: {
  open: boolean;
  existingSlugs: Set<string>;
  onClose: () => void;
  onCreate: (page: CmsPageDetail) => void;
}) {
  const baseId = useId();
  const [title, setTitle] = useState('');
  const [slug, setSlug] = useState('');
  const [slugTouched, setSlugTouched] = useState(false);
  const [description, setDescription] = useState('');
  const [template, setTemplate] = useState<PageStarterTemplate>('content-faq');
  const [error, setError] = useState<string | null>(null);

  function resetForm() {
    setTitle('');
    setSlug('');
    setSlugTouched(false);
    setDescription('');
    setTemplate('content-faq');
    setError(null);
  }

  function handleClose() {
    resetForm();
    onClose();
  }

  function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const cleanedTitle = title.trim();
    const cleanedSlug = slugifyPageTitle(slug || cleanedTitle);

    if (!cleanedTitle) {
      setError('Please enter a page title.');
      return;
    }
    if (!cleanedSlug || !/^[a-z0-9-]+$/.test(cleanedSlug)) {
      setError('URL slug must contain lowercase letters, numbers, or hyphens only.');
      return;
    }
    if (existingSlugs.has(cleanedSlug)) {
      setError(`A page with the URL "${getPublicPathForSlug(cleanedSlug)}" already exists. Select it from the page list instead.`);
      return;
    }

    const starterBlocks = buildStarterBlocks(template, cleanedTitle);
    onCreate({
      slug: cleanedSlug,
      title: cleanedTitle,
      description: description.trim() || '',
      draftBlocks: starterBlocks,
      publishedBlocks: [],
      status: 'draft',
      isPlaceholderSample: false,
      isUnsavedNew: true,
    });
    resetForm();
    onClose();
  }

  const previewSlug = slugifyPageTitle(slug || title) || 'your-page';

  return (
    <ModalDialog
      open={open}
      onClose={handleClose}
      title="Create a New Page"
      description="Set a title, URL path, and optional starter layout. Nothing goes live until you publish."
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <Label htmlFor={`${baseId}-title`}>
            Page Title <span aria-hidden="true">*</span>
          </Label>
          <Input
            id={`${baseId}-title`}
            required
            autoFocus
            maxLength={120}
            value={title}
            onChange={(e) => {
              const nextTitle = e.target.value;
              setTitle(nextTitle);
              if (!slugTouched) {
                setSlug(slugifyPageTitle(nextTitle));
              }
              setError(null);
            }}
            placeholder="e.g., National Constitution"
            className="mt-1 user-invalid:border-red-700"
          />
        </div>

        <div>
          <Label htmlFor={`${baseId}-slug`}>
            URL Slug <span aria-hidden="true">*</span>
          </Label>
          <p id={`${baseId}-slug-hint`} className="mt-0.5 text-xs text-[var(--text-secondary)]">
            Public address will be <code>/p/{previewSlug}</code>
          </p>
          <Input
            id={`${baseId}-slug`}
            required
            aria-describedby={`${baseId}-slug-hint`}
            pattern="[a-z0-9-]+"
            autoCorrect="off"
            autoCapitalize="none"
            spellCheck={false}
            value={slug}
            onChange={(e) => {
              setSlugTouched(true);
              setSlug(e.target.value.toLowerCase().replace(/[^a-z0-9-]+/g, '-'));
              setError(null);
            }}
            placeholder="national-constitution"
            className="mt-1 font-mono text-sm user-invalid:border-red-700"
          />
        </div>

        <div>
          <Label htmlFor={`${baseId}-desc`}>Short Description (optional)</Label>
          <Input
            id={`${baseId}-desc`}
            maxLength={300}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Brief summary shown under the title and in search results"
            className="mt-1"
          />
        </div>

        <fieldset className="space-y-2">
          <legend className="text-sm font-semibold text-[var(--text-primary)]">
            Starter Layout
          </legend>
          <div className="grid gap-2 sm:grid-cols-2">
            {(
              [
                {
                  value: 'content-faq',
                  label: 'Overview & FAQs',
                  desc: 'Text section + FAQ accordion',
                },
                {
                  value: 'leadership',
                  label: 'Leadership Roster',
                  desc: 'Executive names, posts & photos',
                },
                {
                  value: 'campaign',
                  label: 'Campaign / Info Page',
                  desc: 'CTA banner + key numbers',
                },
                {
                  value: 'blank',
                  label: 'Blank Page',
                  desc: 'Start empty and add sections',
                },
              ] as const
            ).map((opt) => (
              <label
                key={opt.value}
                className="flex cursor-pointer items-start gap-2.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-ivory)]/70 p-2.5 text-sm has-[:checked]:border-[var(--brand-navy)] has-[:checked]:bg-white"
              >
                <input
                  type="radio"
                  name={`${baseId}-starter`}
                  value={opt.value}
                  checked={template === opt.value}
                  onChange={() => setTemplate(opt.value)}
                  className="mt-0.5 h-4 w-4 accent-[var(--brand-navy)]"
                />
                <span>
                  <span className="block text-xs font-bold text-[var(--brand-navy)]">
                    {opt.label}
                  </span>
                  <span className="block text-xs text-[var(--text-secondary)]">{opt.desc}</span>
                </span>
              </label>
            ))}
          </div>
        </fieldset>

        {error ? (
          <p role="alert" className="rounded-lg border border-red-300 bg-red-50 p-2.5 text-xs font-medium text-red-900">
            {error}
          </p>
        ) : null}

        <div className="flex justify-end gap-2 pt-2">
          <Button
            type="button"
            variant="secondary"
            className="min-h-10 px-4 text-xs"
            onClick={handleClose}
          >
            Cancel
          </Button>
          <Button type="submit" className="min-h-10 px-4 text-xs">
            Create &amp; Edit Page
          </Button>
        </div>
      </form>
    </ModalDialog>
  );
}

function PageFormEditor({
  initial,
  canWrite,
  canPublish,
  onDirtyChange,
  onSavedNewPage,
  onFeedback,
}: {
  initial: CmsPageDetail;
  canWrite: boolean;
  canPublish: boolean;
  onDirtyChange: (dirty: boolean) => void;
  onSavedNewPage: (slug: string) => void;
  onFeedback: (fb: { tone: 'success' | 'error'; text: string }) => void;
}) {
  const queryClient = useQueryClient();
  const formRef = useRef<HTMLFormElement>(null);
  const baseId = useId();

  const [title, setTitle] = useState(initial.title);
  const [description, setDescription] = useState(initial.description ?? '');
  const [isPlaceholderSample, setIsPlaceholderSample] = useState(initial.isPlaceholderSample);
  const [blocks, setBlocks] = useState<CmsBlock[]>(initial.draftBlocks);
  const [expandedIndexes, setExpandedIndexes] = useState<Set<number>>(
    () => new Set(initial.draftBlocks.length === 1 ? [0] : []),
  );
  const [addSectionOpen, setAddSectionOpen] = useState(false);
  const [unpublishDialogOpen, setUnpublishDialogOpen] = useState(false);
  const [validationError, setValidationError] = useState<string | null>(null);

  const initialSnapshot = useMemo(
    () =>
      JSON.stringify({
        title: initial.title,
        description: initial.description ?? '',
        isPlaceholderSample: initial.isPlaceholderSample,
        blocks: initial.draftBlocks,
      }),
    [initial],
  );

  const currentSnapshot = JSON.stringify({
    title,
    description,
    isPlaceholderSample,
    blocks,
  });

  const isDirty = Boolean(initial.isUnsavedNew) || currentSnapshot !== initialSnapshot;
  const publicPath = getPublicPathForSlug(initial.slug);

  function markDirtyState(
    nextTitle: string,
    nextDescription: string,
    nextPlaceholder: boolean,
    nextBlocks: CmsBlock[],
  ) {
    const nextSnap = JSON.stringify({
      title: nextTitle,
      description: nextDescription,
      isPlaceholderSample: nextPlaceholder,
      blocks: nextBlocks,
    });
    onDirtyChange(Boolean(initial.isUnsavedNew) || nextSnap !== initialSnapshot);
  }

  function updateTitle(next: string) {
    setTitle(next);
    setValidationError(null);
    markDirtyState(next, description, isPlaceholderSample, blocks);
  }

  function updateDescription(next: string) {
    setDescription(next);
    setValidationError(null);
    markDirtyState(title, next, isPlaceholderSample, blocks);
  }

  function updatePlaceholder(next: boolean) {
    setIsPlaceholderSample(next);
    setValidationError(null);
    markDirtyState(title, description, next, blocks);
  }

  function updateBlocks(next: CmsBlock[]) {
    setBlocks(next);
    setValidationError(null);
    markDirtyState(title, description, isPlaceholderSample, next);
  }

  function toggleExpanded(index: number) {
    setExpandedIndexes((prev) => {
      const next = new Set(prev);
      if (next.has(index)) next.delete(index);
      else next.add(index);
      return next;
    });
  }

  function handleAddBlock(blockType: CmsBlock['blockType']) {
    const created = CMS_BLOCK_META_BY_TYPE[blockType].createDefault();
    const nextIndex = blocks.length;
    const nextBlocks = [...blocks, created];
    updateBlocks(nextBlocks);
    setExpandedIndexes((prev) => new Set(prev).add(nextIndex));
  }

  function handleUpdateBlock(index: number, nextBlock: CmsBlock) {
    const nextBlocks = blocks.map((b, idx) => (idx === index ? nextBlock : b));
    updateBlocks(nextBlocks);
  }

  function handleMoveBlock(index: number, delta: -1 | 1) {
    const target = index + delta;
    if (target < 0 || target >= blocks.length) return;
    const copy = [...blocks];
    const [moved] = copy.splice(index, 1);
    if (!moved) return;
    copy.splice(target, 0, moved);
    updateBlocks(copy);

    setExpandedIndexes((prev) => {
      const next = new Set<number>();
      for (const idx of prev) {
        if (idx === index) next.add(target);
        else if (idx === target) next.add(index);
        else next.add(idx);
      }
      return next;
    });
  }

  function handleRemoveBlock(index: number) {
    updateBlocks(blocks.filter((_, idx) => idx !== index));
    setExpandedIndexes((prev) => {
      const next = new Set<number>();
      for (const idx of prev) {
        if (idx < index) next.add(idx);
        else if (idx > index) next.add(idx - 1);
      }
      return next;
    });
  }

  function buildValidatedPayload() {
    const payload = {
      slug: initial.slug,
      title: title.trim(),
      description: description.trim() || undefined,
      blocks,
      isPlaceholderSample,
    };

    const parsed = CmsPageSchema.safeParse(payload);
    if (!parsed.success) {
      const firstIssue = parsed.error.issues[0];
      if (firstIssue && firstIssue.path[0] === 'blocks' && typeof firstIssue.path[1] === 'number') {
        const badBlockIdx = firstIssue.path[1];
        setExpandedIndexes((prev) => new Set(prev).add(badBlockIdx));
        const blockLabel = blocks[badBlockIdx]
          ? CMS_BLOCK_META_BY_TYPE[blocks[badBlockIdx].blockType].label
          : `Section #${badBlockIdx + 1}`;
        const fieldPath = firstIssue.path.slice(2).join(' → ');
        setValidationError(
          `Please complete "${blockLabel}" (Section #${badBlockIdx + 1})${fieldPath ? ` — ${fieldPath}: ` : ': '}${firstIssue.message}`,
        );
      } else {
        setValidationError(firstIssue?.message ?? 'Please fill in all required fields before saving.');
      }
      return null;
    }

    setValidationError(null);
    return parsed.data;
  }

  const saveDraftMutation = useMutation({
    mutationFn: async (validatedPayload: ReturnType<typeof CmsPageSchema.parse>) => {
      return apiFetch(`/admin/cms/pages/${initial.slug}`, {
        method: 'PUT',
        body: JSON.stringify(validatedPayload),
      });
    },
    onSuccess: () => {
      onDirtyChange(false);
      onSavedNewPage(initial.slug);
      onFeedback({
        tone: 'success',
        text: `Draft saved for "${title.trim() || initial.slug}". Click "Save & Publish" when ready to make it live.`,
      });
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

  const saveAndPublishMutation = useMutation({
    mutationFn: async (validatedPayload: ReturnType<typeof CmsPageSchema.parse>) => {
      await apiFetch(`/admin/cms/pages/${initial.slug}`, {
        method: 'PUT',
        body: JSON.stringify(validatedPayload),
      });
      return apiFetch(`/admin/cms/pages/${initial.slug}/publish`, {
        method: 'POST',
        body: JSON.stringify({}),
      });
    },
    onSuccess: async () => {
      onDirtyChange(false);
      onSavedNewPage(initial.slug);
      await triggerRevalidate([`cms-page-${initial.slug}`, 'cms-settings'], [publicPath]);
      onFeedback({
        tone: 'success',
        text: `"${title.trim() || initial.slug}" is now live at ${publicPath}.`,
      });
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

  const unpublishMutation = useMutation({
    mutationFn: () =>
      apiFetch(`/admin/cms/pages/${initial.slug}/unpublish`, {
        method: 'POST',
        body: JSON.stringify({}),
      }),
    onSuccess: async () => {
      setUnpublishDialogOpen(false);
      await triggerRevalidate([`cms-page-${initial.slug}`, 'cms-settings'], [publicPath]);
      onFeedback({
        tone: 'success',
        text: `"${title.trim() || initial.slug}" was moved back to draft.`,
      });
      void queryClient.invalidateQueries({ queryKey: ['admin', 'cms', 'page', initial.slug] });
      void queryClient.invalidateQueries({ queryKey: ['admin', 'cms', 'pages'] });
    },
    onError: (err) => {
      setUnpublishDialogOpen(false);
      onFeedback({
        tone: 'error',
        text: err instanceof ApiClientError ? err.message : 'Failed to unpublish page.',
      });
    },
  });

  const isBusy =
    saveDraftMutation.isPending ||
    saveAndPublishMutation.isPending ||
    unpublishMutation.isPending;

  function handleAction(action: 'draft' | 'publish') {
    const validated = buildValidatedPayload();
    if (!validated) {
      // Focus the first invalid visible field if any
      const firstInvalid = formRef.current?.querySelector<HTMLElement>(':invalid');
      firstInvalid?.focus();
      return;
    }
    if (action === 'publish') {
      saveAndPublishMutation.mutate(validated);
    } else {
      saveDraftMutation.mutate(validated);
    }
  }

  return (
    <form
      ref={formRef}
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        handleAction(canPublish ? 'publish' : 'draft');
      }}
      className="space-y-6"
      aria-label={`Edit ${title || initial.slug} page`}
    >
      {/* Top status bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-subtle)] pb-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-xl font-bold text-[var(--brand-navy)]">
              {getFriendlyPageLabel(initial.slug, title)}
            </h2>
            {initial.isUnsavedNew ? (
              <Badge tone="warning">New (unsaved)</Badge>
            ) : initial.status === 'published' ? (
              <Badge tone="success">Published</Badge>
            ) : (
              <Badge tone="warning">Draft</Badge>
            )}
            {isPlaceholderSample ? <Badge tone="neutral">Coming Soon ON</Badge> : null}
            {isDirty && !initial.isUnsavedNew ? (
              <Badge tone="warning">Unsaved changes</Badge>
            ) : null}
          </div>
          <p className="text-xs text-[var(--text-secondary)]">
            Public route: <code className="rounded bg-[var(--surface-muted)] px-1.5 py-0.5">{publicPath}</code>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {!initial.isUnsavedNew ? (
            <Link
              href={publicPath}
              target="_blank"
              className="inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-white px-3.5 text-xs font-semibold text-[var(--brand-navy)] hover:bg-[var(--surface-muted)]"
            >
              <Globe className="h-3.5 w-3.5" aria-hidden="true" />
              View Public Page
            </Link>
          ) : null}
        </div>
      </div>

      {/* Permission notice when read-only or draft-only */}
      {!canWrite ? (
        <div className="flex items-start gap-2.5 rounded-xl border border-amber-300 bg-amber-50 p-3.5 text-sm text-amber-950">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <p>
            You have read-only CMS access. Ask a <strong>National Admin</strong> or{' '}
            <strong>Content Editor</strong> to edit or publish pages.
          </p>
        </div>
      ) : !canPublish ? (
        <div className="flex items-start gap-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-ivory)] p-3.5 text-xs text-[var(--text-secondary)]">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[var(--brand-amber)]" aria-hidden="true" />
          <p>
            You can edit and save drafts. A <strong>National Admin</strong> is needed to publish
            changes live.
          </p>
        </div>
      ) : null}

      {/* Page details & visibility */}
      <fieldset className="space-y-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-ivory)]/50 p-4">
        <legend className="px-1 text-sm font-bold text-[var(--brand-navy)]">
          Page Details &amp; Visibility
        </legend>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <Label htmlFor={`${baseId}-title`}>
              Page Title <span aria-hidden="true">*</span>
            </Label>
            <Input
              id={`${baseId}-title`}
              required
              maxLength={120}
              disabled={!canWrite}
              value={title}
              onChange={(e) => updateTitle(e.target.value)}
              placeholder="e.g., National Leadership"
              className="mt-1 user-invalid:border-red-700"
            />
          </div>
          <div>
            <Label htmlFor={`${baseId}-desc`}>Page Subtitle / Meta Description (optional)</Label>
            <Input
              id={`${baseId}-desc`}
              maxLength={300}
              disabled={!canWrite}
              value={description}
              onChange={(e) => updateDescription(e.target.value)}
              placeholder="Short summary shown below the page title"
              className="mt-1"
            />
          </div>
        </div>

        <label className="flex cursor-pointer items-start gap-3 rounded-lg border border-[var(--border-subtle)] bg-white p-3.5">
          <input
            type="checkbox"
            disabled={!canWrite}
            checked={isPlaceholderSample}
            onChange={(e) => updatePlaceholder(e.target.checked)}
            className="mt-0.5 h-4 w-4 accent-[var(--brand-navy)]"
          />
          <span className="space-y-0.5">
            <span className="block text-sm font-semibold text-[var(--text-primary)]">
              Show &ldquo;Coming Soon&rdquo; placeholder instead of page content
            </span>
            <span className="block text-xs text-[var(--text-secondary)]">
              While checked, visitors see the placeholder skeleton instead of your sections below.{' '}
              <strong>Uncheck this</strong> when you are ready to show real content (like the
              Leadership roster).
            </span>
          </span>
        </label>
      </fieldset>

      {/* Sections list */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-bold text-[var(--brand-navy)]">
              Page Sections ({blocks.length})
            </h3>
            <p className="text-xs text-[var(--text-secondary)]">
              Expand any section to edit its fields, or reorder how sections appear on the page.
            </p>
          </div>
          {canWrite ? (
            <Button
              type="button"
              variant="secondary"
              className="min-h-10 px-3.5 text-xs"
              onClick={() => setAddSectionOpen(true)}
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              Add Section
            </Button>
          ) : null}
        </div>

        {blocks.length === 0 ? (
          <div className="rounded-xl border border-dashed border-[var(--border-subtle)] bg-[var(--surface-ivory)]/50 p-8 text-center">
            <Layers
              className="mx-auto h-8 w-8 text-[var(--brand-navy)]/30"
              aria-hidden="true"
            />
            <p className="mt-2 text-sm font-bold text-[var(--brand-navy)]">
              This page has no sections yet
            </p>
            <p className="mt-1 text-xs text-[var(--text-secondary)]">
              Add a Leadership Roster, Rich Text section, FAQ Accordion, or dynamic feed to build
              the page.
            </p>
            {canWrite ? (
              <Button
                type="button"
                className="mt-4 min-h-10 px-4 text-xs"
                onClick={() => setAddSectionOpen(true)}
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                Add First Section
              </Button>
            ) : null}
          </div>
        ) : (
          <ol className="space-y-3">
            {blocks.map((block, index) => {
              const meta = CMS_BLOCK_META_BY_TYPE[block.blockType];
              const isExpanded = expandedIndexes.has(index);
              const panelId = `${baseId}-section-${index}`;

              return (
                <li
                  key={`${block.id}-${index}`}
                  className="overflow-hidden rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-ivory)]"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 bg-white px-4 py-3">
                    <button
                      type="button"
                      aria-expanded={isExpanded}
                      aria-controls={panelId}
                      onClick={() => toggleExpanded(index)}
                      className="flex min-w-0 flex-1 items-center gap-2.5 text-left"
                    >
                      {isExpanded ? (
                        <ChevronDown
                          className="h-4 w-4 shrink-0 text-[var(--brand-navy)]"
                          aria-hidden="true"
                        />
                      ) : (
                        <ChevronRight
                          className="h-4 w-4 shrink-0 text-[var(--brand-navy)]"
                          aria-hidden="true"
                        />
                      )}
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <Badge tone="navy">{meta.label}</Badge>
                          <span className="truncate text-sm font-bold text-[var(--text-primary)]">
                            {getBlockDisplayTitle(block)}
                          </span>
                        </div>
                        <p className="mt-0.5 truncate text-xs text-[var(--text-secondary)]">
                          {getBlockSummary(block)}
                        </p>
                      </div>
                    </button>

                    <div className="flex items-center gap-1">
                      <Button
                        type="button"
                        variant="secondary"
                        className="min-h-9 px-3 text-xs"
                        onClick={() => toggleExpanded(index)}
                      >
                        {isExpanded ? 'Collapse' : canWrite ? 'Edit' : 'View'}
                      </Button>
                      {canWrite ? (
                        <>
                          <Button
                            type="button"
                            variant="secondary"
                            disabled={index === 0}
                            className="min-h-9 px-2"
                            aria-label={`Move section ${index + 1} up`}
                            onClick={() => handleMoveBlock(index, -1)}
                          >
                            <ArrowUp className="h-3.5 w-3.5" aria-hidden="true" />
                          </Button>
                          <Button
                            type="button"
                            variant="secondary"
                            disabled={index === blocks.length - 1}
                            className="min-h-9 px-2"
                            aria-label={`Move section ${index + 1} down`}
                            onClick={() => handleMoveBlock(index, 1)}
                          >
                            <ArrowDown className="h-3.5 w-3.5" aria-hidden="true" />
                          </Button>
                          <Button
                            type="button"
                            variant="secondary"
                            className="min-h-9 px-2 text-red-800 hover:bg-red-50"
                            aria-label={`Remove section ${index + 1}`}
                            onClick={() => handleRemoveBlock(index)}
                          >
                            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                          </Button>
                        </>
                      ) : null}
                    </div>
                  </div>

                  {isExpanded ? (
                    <div
                      id={panelId}
                      className="border-t border-[var(--border-subtle)] p-4 sm:p-5"
                    >
                      <CmsBlockFormEditor
                        block={block}
                        disabled={!canWrite}
                        onChange={(nextBlock) => handleUpdateBlock(index, nextBlock)}
                      />
                    </div>
                  ) : null}
                </li>
              );
            })}
          </ol>
        )}
      </div>

      {/* Validation summary */}
      {validationError ? (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-xl border border-red-300 bg-red-50 p-3.5 text-sm text-red-900"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <p>{validationError}</p>
        </div>
      ) : null}

      {/* Helpful reminder if placeholder mode is still ON */}
      {canPublish && isPlaceholderSample && blocks.length > 0 ? (
        <div className="flex items-start gap-2.5 rounded-xl border border-amber-300 bg-amber-50 p-3.5 text-xs text-amber-950">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <p>
            <strong>Reminder:</strong> &ldquo;Show Coming Soon placeholder&rdquo; is still checked
            above. If you want visitors to see these sections live, uncheck it before clicking{' '}
            <strong>Save &amp; Publish</strong>.
          </p>
        </div>
      ) : null}

      {/* Footer action bar */}
      {canWrite || canPublish ? (
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border-subtle)] pt-4">
          <div>
            {canPublish && initial.status === 'published' && !initial.isUnsavedNew ? (
              <Button
                type="button"
                variant="secondary"
                disabled={isBusy}
                className="min-h-11 px-3.5 text-xs text-red-800 hover:bg-red-50"
                onClick={() => setUnpublishDialogOpen(true)}
              >
                <EyeOff className="h-4 w-4" aria-hidden="true" />
                Unpublish Page
              </Button>
            ) : null}
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {canWrite ? (
              <Button
                type="button"
                variant="secondary"
                disabled={isBusy}
                onClick={() => handleAction('draft')}
              >
                <Save className="h-4 w-4" aria-hidden="true" />
                {saveDraftMutation.isPending ? 'Saving Draft…' : 'Save Draft'}
              </Button>
            ) : null}

            {canPublish ? (
              <Button type="submit" disabled={isBusy}>
                <Rocket className="h-4 w-4" aria-hidden="true" />
                {saveAndPublishMutation.isPending ? 'Publishing…' : 'Save & Publish'}
              </Button>
            ) : null}
          </div>
        </div>
      ) : null}

      <AddSectionDialog
        open={addSectionOpen}
        onClose={() => setAddSectionOpen(false)}
        onAdd={handleAddBlock}
      />

      <ModalDialog
        open={unpublishDialogOpen}
        onClose={() => setUnpublishDialogOpen(false)}
        title="Unpublish this page?"
        description="Moving this page back to draft hides your published CMS version from public visitors."
      >
        <div className="space-y-4">
          <p className="text-sm text-[var(--text-secondary)]">
            You can edit and publish <strong>{title || initial.slug}</strong> again at any time.
          </p>
          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="secondary"
              autoFocus
              className="min-h-10 px-4 text-xs"
              onClick={() => setUnpublishDialogOpen(false)}
            >
              Keep Live
            </Button>
            <Button
              type="button"
              disabled={unpublishMutation.isPending}
              className="min-h-10 bg-red-800 px-4 text-xs text-white hover:bg-red-900"
              onClick={() => unpublishMutation.mutate()}
            >
              {unpublishMutation.isPending ? 'Unpublishing…' : 'Unpublish Page'}
            </Button>
          </div>
        </div>
      </ModalDialog>
    </form>
  );
}

export default function AdminCmsPage() {
  const [activeTab, setActiveTab] = useState<'pages' | 'settings'>('pages');
  const [selectedSlug, setSelectedSlug] = useState('leadership');
  const [createDialogOpen, setCreateDialogOpen] = useState(false);
  const [unsavedPages, setUnsavedPages] = useState<Record<string, CmsPageDetail>>({});
  const [isEditorDirty, setIsEditorDirty] = useState(false);
  const [pendingSwitchSlug, setPendingSwitchSlug] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ tone: 'success' | 'error'; text: string } | null>(
    null,
  );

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
    queryFn: () => apiFetch<{ items: CmsPageListItem[] }>('/admin/cms/pages'),
  });

  const isLocalUnsavedPage = Boolean(unsavedPages[selectedSlug]);

  const pageDetailQuery = useQuery({
    queryKey: ['admin', 'cms', 'page', selectedSlug],
    queryFn: () => apiFetch<{ page: CmsPageDetail }>(`/admin/cms/pages/${selectedSlug}`),
    enabled: !isLocalUnsavedPage,
    retry: false,
  });

  const roles = meQuery.data?.user.roles ?? [];
  const canWrite = hasPermission(roles, 'cms:write');
  const canPublish = hasPermission(roles, 'cms:publish');

  const pageList = useMemo(() => {
    const bySlug = new Map<string, CmsPageListItem>();

    for (const slug of CORE_PAGE_SLUGS) {
      bySlug.set(slug, {
        slug,
        title: getFriendlyPageLabel(slug),
        status: 'draft',
        isPlaceholderSample: true,
      });
    }

    for (const item of pagesQuery.data?.items ?? []) {
      bySlug.set(item.slug, {
        ...item,
        title: getFriendlyPageLabel(item.slug, item.title),
      });
    }

    for (const [slug, draft] of Object.entries(unsavedPages)) {
      bySlug.set(slug, {
        slug,
        title: getFriendlyPageLabel(slug, draft.title),
        status: 'draft',
        isPlaceholderSample: draft.isPlaceholderSample,
      });
    }

    return Array.from(bySlug.values());
  }, [pagesQuery.data?.items, unsavedPages]);

  const existingSlugs = useMemo(() => new Set(pageList.map((p) => p.slug)), [pageList]);

  function requestSwitchPage(nextSlug: string) {
    if (nextSlug === selectedSlug) return;
    if (isEditorDirty) {
      setPendingSwitchSlug(nextSlug);
      return;
    }
    setFeedback(null);
    setSelectedSlug(nextSlug);
  }

  function confirmDiscardAndSwitch() {
    if (!pendingSwitchSlug) return;
    const next = pendingSwitchSlug;
    setPendingSwitchSlug(null);
    setIsEditorDirty(false);
    setFeedback(null);
    setSelectedSlug(next);
  }

  function handleCreatedPage(newPage: CmsPageDetail) {
    setUnsavedPages((prev) => ({ ...prev, [newPage.slug]: newPage }));
    setSelectedSlug(newPage.slug);
    setIsEditorDirty(true);
    setFeedback({
      tone: 'success',
      text: `Created draft workspace for "${newPage.title}". Add your content and click Save Draft or Save & Publish.`,
    });
  }

  function handleSavedNewPage(slug: string) {
    setUnsavedPages((prev) => {
      if (!(slug in prev)) return prev;
      const copy = { ...prev };
      delete copy[slug];
      return copy;
    });
  }

  const activePageDetail: CmsPageDetail | null = isLocalUnsavedPage
    ? (unsavedPages[selectedSlug] ?? null)
    : pageDetailQuery.data?.page
      ? pageDetailQuery.data.page
      : pageDetailQuery.isError
        ? {
            slug: selectedSlug,
            title: getFriendlyPageLabel(selectedSlug),
            description: '',
            draftBlocks: [],
            publishedBlocks: [],
            status: 'draft',
            isPlaceholderSample: false,
            isUnsavedNew: true,
          }
        : null;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 tabIndex={-1} className="text-2xl font-bold text-[var(--brand-navy)]">
            CMS &amp; Site Settings
          </h1>
          <p className="mt-1 text-sm text-[var(--text-secondary)]">
            Add or edit website pages, manage the National Leadership roster, and update navigation
            links—no code or JSON required.
          </p>
        </div>

        {activeTab === 'pages' && canWrite ? (
          <Button
            type="button"
            className="min-h-11 px-4 text-xs"
            onClick={() => setCreateDialogOpen(true)}
          >
            <FilePlus2 className="h-4 w-4" aria-hidden="true" />
            New Page
          </Button>
        ) : null}
      </div>

      {/* Primary tabs */}
      <div className="flex flex-wrap gap-2" role="tablist" aria-label="CMS Sections">
        <Button
          type="button"
          role="tab"
          aria-selected={activeTab === 'pages'}
          variant={activeTab === 'pages' ? 'primary' : 'secondary'}
          className="min-h-11 px-4 text-sm"
          onClick={() => setActiveTab('pages')}
        >
          <FileText className="h-4 w-4" aria-hidden="true" />
          Website Pages
        </Button>
        <Button
          type="button"
          role="tab"
          aria-selected={activeTab === 'settings'}
          variant={activeTab === 'settings' ? 'primary' : 'secondary'}
          className="min-h-11 px-4 text-sm"
          onClick={() => setActiveTab('settings')}
        >
          <Settings className="h-4 w-4" aria-hidden="true" />
          Site Settings &amp; Navigation
        </Button>
      </div>

      {/* Live status feedback */}
      {feedback ? (
        <div
          role={feedback.tone === 'error' ? 'alert' : 'status'}
          className={
            feedback.tone === 'error'
              ? 'flex items-start gap-2.5 rounded-xl border border-red-300 bg-red-50 p-3.5 text-sm text-red-900'
              : 'flex items-start gap-2.5 rounded-xl border border-emerald-300 bg-emerald-50 p-3.5 text-sm text-emerald-900'
          }
        >
          {feedback.tone === 'error' ? (
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          ) : (
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          )}
          <span>{feedback.text}</span>
        </div>
      ) : null}

      {activeTab === 'settings' ? (
        <Card>
          <CardTitle>Site Settings &amp; Navigation</CardTitle>
          <CardDescription>
            Update organization details, top navigation menu links, footer links, and official
            social channels.
          </CardDescription>
          <div className="mt-5">
            {settingsQuery.data?.settings ? (
              <SiteSettingsForm
                key={JSON.stringify(settingsQuery.data.settings)}
                initial={settingsQuery.data.settings}
                canWrite={canWrite}
                onFeedback={setFeedback}
                onRevalidate={triggerRevalidate}
              />
            ) : (
              <p className="text-sm text-[var(--text-secondary)]">Loading site settings…</p>
            )}
          </div>
        </Card>
      ) : (
        <div className="space-y-5">
          {/* Clear page selector */}
          <Card className="p-4 sm:p-5">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-bold text-[var(--brand-navy)]">
                  Select a Page to Edit
                </h2>
                <p className="text-xs text-[var(--text-secondary)]">
                  Click any page below to edit its details and sections, or create a new custom
                  page.
                </p>
              </div>
              {canWrite ? (
                <Button
                  type="button"
                  variant="secondary"
                  className="min-h-9 px-3 text-xs"
                  onClick={() => setCreateDialogOpen(true)}
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  Add Page
                </Button>
              ) : null}
            </div>

            <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
              {pageList.map((pageItem) => {
                const isSelected = selectedSlug === pageItem.slug;
                const isUnsaved = Boolean(unsavedPages[pageItem.slug]);

                return (
                  <button
                    key={pageItem.slug}
                    type="button"
                    aria-current={isSelected ? 'page' : undefined}
                    onClick={() => requestSwitchPage(pageItem.slug)}
                    className={
                      isSelected
                        ? 'flex flex-col items-start rounded-xl border-2 border-[var(--brand-navy)] bg-[var(--surface-ivory)] p-3.5 text-left shadow-2xs'
                        : 'flex flex-col items-start rounded-xl border border-[var(--border-subtle)] bg-white p-3.5 text-left transition-colors hover:border-[var(--brand-navy)]/50 hover:bg-[var(--surface-ivory)]/60'
                    }
                  >
                    <div className="flex w-full items-center justify-between gap-2">
                      <span className="truncate text-sm font-bold text-[var(--brand-navy)]">
                        {getFriendlyPageLabel(pageItem.slug, pageItem.title)}
                      </span>
                      {isUnsaved ? (
                        <Badge tone="warning">New</Badge>
                      ) : pageItem.isPlaceholderSample ? (
                        <Badge tone="neutral">Coming Soon</Badge>
                      ) : pageItem.status === 'published' ? (
                        <Badge tone="success">Live</Badge>
                      ) : (
                        <Badge tone="warning">Draft</Badge>
                      )}
                    </div>
                    <code className="mt-1 text-xs text-[var(--text-secondary)]">
                      {getPublicPathForSlug(pageItem.slug)}
                    </code>
                  </button>
                );
              })}
            </div>
          </Card>

          {/* Active Page Form Editor */}
          <Card>
            {activePageDetail ? (
              <PageFormEditor
                key={`${activePageDetail.slug}-${activePageDetail.updatedAt ?? (activePageDetail.isUnsavedNew ? 'unsaved' : 'default')}`}
                initial={activePageDetail}
                canWrite={canWrite}
                canPublish={canPublish}
                onDirtyChange={setIsEditorDirty}
                onSavedNewPage={handleSavedNewPage}
                onFeedback={setFeedback}
              />
            ) : (
              <p className="text-sm text-[var(--text-secondary)]">Loading page editor…</p>
            )}
          </Card>
        </div>
      )}

      <CreatePageDialog
        open={createDialogOpen}
        existingSlugs={existingSlugs}
        onClose={() => setCreateDialogOpen(false)}
        onCreate={handleCreatedPage}
      />

      <ModalDialog
        open={pendingSwitchSlug !== null}
        onClose={() => setPendingSwitchSlug(null)}
        title="Discard unsaved changes?"
        description="You have unsaved edits on the current page. Switching pages will discard those changes."
      >
        <div className="flex justify-end gap-2 pt-2">
          <Button
            type="button"
            variant="secondary"
            autoFocus
            className="min-h-10 px-4 text-xs"
            onClick={() => setPendingSwitchSlug(null)}
          >
            Stay on Current Page
          </Button>
          <Button
            type="button"
            className="min-h-10 bg-red-800 px-4 text-xs text-white hover:bg-red-900"
            onClick={confirmDiscardAndSwitch}
          >
            Discard &amp; Switch
          </Button>
        </div>
      </ModalDialog>
    </div>
  );
}
