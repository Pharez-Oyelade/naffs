'use client';

import {
  ArrowDown,
  ArrowUp,
  ChevronRight,
  Code2,
  Eye,
  Plus,
  Trash2,
} from 'lucide-react';
import { useId, useState } from 'react';
import { CmsBlockSchema, type CmsBlock } from '@naffs/shared';
import { TipTapRenderer } from '@/components/public/TipTapRenderer';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { LeadershipRosterEditor } from './LeadershipRosterEditor';
import { plainTextToTipTap, tipTapToPlainText } from './cmsBlockMeta';

interface CmsBlockFormEditorProps {
  block: CmsBlock;
  disabled: boolean;
  onChange: (next: CmsBlock) => void;
}

function RichTextBlockEditor({
  block,
  disabled,
  onChange,
}: {
  block: Extract<CmsBlock, { blockType: 'rich_text' }>;
  disabled: boolean;
  onChange: (next: Extract<CmsBlock, { blockType: 'rich_text' }>) => void;
}) {
  const baseId = useId();
  const [textDraft, setTextDraft] = useState(() => tipTapToPlainText(block.body));
  const [showPreview, setShowPreview] = useState(false);

  function handleTextChange(value: string) {
    setTextDraft(value);
    onChange({
      ...block,
      body: plainTextToTipTap(value),
    });
  }

  return (
    <div className="space-y-4">
      <div>
        <Label htmlFor={`${baseId}-heading`}>Section Heading (optional)</Label>
        <Input
          id={`${baseId}-heading`}
          maxLength={120}
          disabled={disabled}
          value={block.heading ?? ''}
          onChange={(e) =>
            onChange({
              ...block,
              heading: e.target.value ? e.target.value : undefined,
            })
          }
          placeholder="e.g., Our Vision & History"
          className="mt-1"
        />
      </div>

      <div>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Label htmlFor={`${baseId}-body`}>Content</Label>
          <button
            type="button"
            onClick={() => setShowPreview((prev) => !prev)}
            className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--brand-navy)] underline"
          >
            <Eye className="h-3.5 w-3.5" aria-hidden="true" />
            {showPreview ? 'Hide Preview' : 'Preview Formatted Text'}
          </button>
        </div>
        <p id={`${baseId}-hint`} className="mt-1 text-xs text-[var(--text-secondary)]">
          Leave a blank line between paragraphs. Start a line with <code>## </code> for a subheading,{' '}
          <code>- </code> for bullet points, or <code>&gt; </code> for a quote.
        </p>
        <textarea
          id={`${baseId}-body`}
          aria-describedby={`${baseId}-hint`}
          rows={7}
          disabled={disabled}
          value={textDraft}
          onChange={(e) => handleTextChange(e.target.value)}
          placeholder="Write your section copy here…"
          className="mt-1.5 w-full rounded-lg border border-slate-500 bg-white p-3 text-sm leading-relaxed text-[var(--text-primary)] placeholder:text-slate-500 disabled:bg-slate-100"
        />
      </div>

      {showPreview ? (
        <div className="rounded-xl border border-[var(--border-subtle)] bg-white p-4">
          <p className="mb-2 text-[11px] font-bold uppercase tracking-wider text-[var(--brand-amber)]">
            Live Text Preview
          </p>
          <TipTapRenderer doc={block.body} />
        </div>
      ) : null}
    </div>
  );
}

function StatsBandBlockEditor({
  block,
  disabled,
  onChange,
}: {
  block: Extract<CmsBlock, { blockType: 'stats_band' }>;
  disabled: boolean;
  onChange: (next: Extract<CmsBlock, { blockType: 'stats_band' }>) => void;
}) {
  const baseId = useId();

  function updateItem(index: number, patch: Partial<typeof block.items[number]>) {
    onChange({
      ...block,
      items: block.items.map((item, idx) => (idx === index ? { ...item, ...patch } : item)),
    });
  }

  function addItem() {
    if (block.items.length >= 6) return;
    onChange({
      ...block,
      items: [...block.items, { value: '', label: '', note: '' }],
    });
  }

  function removeItem(index: number) {
    if (block.items.length <= 1) return;
    onChange({
      ...block,
      items: block.items.filter((_, idx) => idx !== index),
    });
  }

  return (
    <div className="space-y-4">
      <div>
        <Label htmlFor={`${baseId}-heading`}>Section Heading (optional)</Label>
        <Input
          id={`${baseId}-heading`}
          maxLength={120}
          disabled={disabled}
          value={block.heading ?? ''}
          onChange={(e) =>
            onChange({
              ...block,
              heading: e.target.value ? e.target.value : undefined,
            })
          }
          placeholder="e.g., National Reach"
          className="mt-1"
        />
      </div>

      <div className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <p className="text-sm font-bold text-[var(--brand-navy)]">
            Metrics ({block.items.length} / 6)
          </p>
          {!disabled && block.items.length < 6 ? (
            <Button
              type="button"
              variant="secondary"
              className="min-h-9 px-3 text-xs"
              onClick={addItem}
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              Add Metric
            </Button>
          ) : null}
        </div>

        <ol className="space-y-3">
          {block.items.map((item, idx) => (
            <li
              key={`${baseId}-stat-${idx}`}
              className="rounded-xl border border-[var(--border-subtle)] bg-white p-3.5"
            >
              <div className="grid gap-3 sm:grid-cols-[120px_1fr_1fr_auto] sm:items-end">
                <div>
                  <Label htmlFor={`${baseId}-val-${idx}`}>
                    Value <span aria-hidden="true">*</span>
                  </Label>
                  <Input
                    id={`${baseId}-val-${idx}`}
                    required
                    maxLength={24}
                    disabled={disabled}
                    value={item.value}
                    onChange={(e) => updateItem(idx, { value: e.target.value })}
                    placeholder="37"
                    className="mt-1 min-h-11 text-sm user-invalid:border-red-700"
                  />
                </div>
                <div>
                  <Label htmlFor={`${baseId}-lbl-${idx}`}>
                    Label <span aria-hidden="true">*</span>
                  </Label>
                  <Input
                    id={`${baseId}-lbl-${idx}`}
                    required
                    maxLength={60}
                    disabled={disabled}
                    value={item.label}
                    onChange={(e) => updateItem(idx, { label: e.target.value })}
                    placeholder="States & FCT Covered"
                    className="mt-1 min-h-11 text-sm user-invalid:border-red-700"
                  />
                </div>
                <div>
                  <Label htmlFor={`${baseId}-note-${idx}`}>Short Note (optional)</Label>
                  <Input
                    id={`${baseId}-note-${idx}`}
                    maxLength={100}
                    disabled={disabled}
                    value={item.note ?? ''}
                    onChange={(e) =>
                      updateItem(idx, { note: e.target.value ? e.target.value : undefined })
                    }
                    placeholder="Nationwide fellowship network"
                    className="mt-1 min-h-11 text-sm"
                  />
                </div>
                {!disabled ? (
                  <Button
                    type="button"
                    variant="secondary"
                    disabled={block.items.length <= 1}
                    className="min-h-11 px-2.5 text-red-800 hover:bg-red-50"
                    aria-label={`Remove metric ${idx + 1}`}
                    onClick={() => removeItem(idx)}
                  >
                    <Trash2 className="h-4 w-4" aria-hidden="true" />
                  </Button>
                ) : null}
              </div>
            </li>
          ))}
        </ol>
      </div>
    </div>
  );
}

function MilestoneTimelineBlockEditor({
  block,
  disabled,
  onChange,
}: {
  block: Extract<CmsBlock, { blockType: 'milestone_timeline' }>;
  disabled: boolean;
  onChange: (next: Extract<CmsBlock, { blockType: 'milestone_timeline' }>) => void;
}) {
  const baseId = useId();

  function updateItem(index: number, patch: Partial<typeof block.items[number]>) {
    onChange({
      ...block,
      items: block.items.map((item, idx) => (idx === index ? { ...item, ...patch } : item)),
    });
  }

  function moveItem(index: number, delta: -1 | 1) {
    const target = index + delta;
    if (target < 0 || target >= block.items.length) return;
    const copy = [...block.items];
    const [moved] = copy.splice(index, 1);
    if (!moved) return;
    copy.splice(target, 0, moved);
    onChange({ ...block, items: copy });
  }

  return (
    <div className="space-y-4">
      <div>
        <Label htmlFor={`${baseId}-heading`}>
          Timeline Heading <span aria-hidden="true">*</span>
        </Label>
        <Input
          id={`${baseId}-heading`}
          required
          maxLength={120}
          disabled={disabled}
          value={block.heading}
          onChange={(e) => onChange({ ...block, heading: e.target.value })}
          className="mt-1 user-invalid:border-red-700"
        />
      </div>

      <div className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <p className="text-sm font-bold text-[var(--brand-navy)]">
            Milestones ({block.items.length})
          </p>
          {!disabled ? (
            <Button
              type="button"
              variant="secondary"
              className="min-h-9 px-3 text-xs"
              onClick={() =>
                onChange({
                  ...block,
                  items: [...block.items, { year: '', title: '', description: '' }],
                })
              }
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              Add Milestone
            </Button>
          ) : null}
        </div>

        <ol className="space-y-3">
          {block.items.map((item, idx) => (
            <li
              key={`${baseId}-ms-${idx}`}
              className="space-y-3 rounded-xl border border-[var(--border-subtle)] bg-white p-4"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold uppercase tracking-wider text-[var(--brand-amber)]">
                  Milestone #{idx + 1}
                </span>
                {!disabled ? (
                  <div className="flex items-center gap-1">
                    <Button
                      type="button"
                      variant="secondary"
                      disabled={idx === 0}
                      className="min-h-9 px-2"
                      aria-label={`Move milestone ${idx + 1} up`}
                      onClick={() => moveItem(idx, -1)}
                    >
                      <ArrowUp className="h-3.5 w-3.5" aria-hidden="true" />
                    </Button>
                    <Button
                      type="button"
                      variant="secondary"
                      disabled={idx === block.items.length - 1}
                      className="min-h-9 px-2"
                      aria-label={`Move milestone ${idx + 1} down`}
                      onClick={() => moveItem(idx, 1)}
                    >
                      <ArrowDown className="h-3.5 w-3.5" aria-hidden="true" />
                    </Button>
                    <Button
                      type="button"
                      variant="secondary"
                      disabled={block.items.length <= 1}
                      className="min-h-9 px-2 text-red-800 hover:bg-red-50"
                      aria-label={`Remove milestone ${idx + 1}`}
                      onClick={() =>
                        onChange({
                          ...block,
                          items: block.items.filter((_, i) => i !== idx),
                        })
                      }
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    </Button>
                  </div>
                ) : null}
              </div>

              <div className="grid gap-3 sm:grid-cols-[140px_1fr]">
                <div>
                  <Label htmlFor={`${baseId}-yr-${idx}`}>
                    Year / Era <span aria-hidden="true">*</span>
                  </Label>
                  <Input
                    id={`${baseId}-yr-${idx}`}
                    required
                    maxLength={20}
                    disabled={disabled}
                    value={item.year}
                    onChange={(e) => updateItem(idx, { year: e.target.value })}
                    placeholder="e.g., 1995"
                    className="mt-1 min-h-11 text-sm user-invalid:border-red-700"
                  />
                </div>
                <div>
                  <Label htmlFor={`${baseId}-ttl-${idx}`}>
                    Title <span aria-hidden="true">*</span>
                  </Label>
                  <Input
                    id={`${baseId}-ttl-${idx}`}
                    required
                    maxLength={120}
                    disabled={disabled}
                    value={item.title}
                    onChange={(e) => updateItem(idx, { title: e.target.value })}
                    placeholder="e.g., First National Congress"
                    className="mt-1 min-h-11 text-sm user-invalid:border-red-700"
                  />
                </div>
              </div>

              <div>
                <Label htmlFor={`${baseId}-desc-${idx}`}>Description</Label>
                <textarea
                  id={`${baseId}-desc-${idx}`}
                  rows={2}
                  maxLength={400}
                  disabled={disabled}
                  value={item.description}
                  onChange={(e) => updateItem(idx, { description: e.target.value })}
                  placeholder="Briefly describe what happened at this milestone…"
                  className="mt-1 w-full rounded-lg border border-slate-500 bg-white px-3 py-2 text-sm text-[var(--text-primary)] placeholder:text-slate-500 disabled:bg-slate-100"
                />
              </div>
            </li>
          ))}
        </ol>
      </div>
    </div>
  );
}

function FaqAccordionBlockEditor({
  block,
  disabled,
  onChange,
}: {
  block: Extract<CmsBlock, { blockType: 'faq_accordion' }>;
  disabled: boolean;
  onChange: (next: Extract<CmsBlock, { blockType: 'faq_accordion' }>) => void;
}) {
  const baseId = useId();

  function updateItem(index: number, patch: Partial<typeof block.items[number]>) {
    onChange({
      ...block,
      items: block.items.map((item, idx) => (idx === index ? { ...item, ...patch } : item)),
    });
  }

  return (
    <div className="space-y-4">
      <div>
        <Label htmlFor={`${baseId}-heading`}>
          FAQ Section Heading <span aria-hidden="true">*</span>
        </Label>
        <Input
          id={`${baseId}-heading`}
          required
          maxLength={120}
          disabled={disabled}
          value={block.heading}
          onChange={(e) => onChange({ ...block, heading: e.target.value })}
          className="mt-1 user-invalid:border-red-700"
        />
      </div>

      <div className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <p className="text-sm font-bold text-[var(--brand-navy)]">
            Questions ({block.items.length})
          </p>
          {!disabled ? (
            <Button
              type="button"
              variant="secondary"
              className="min-h-9 px-3 text-xs"
              onClick={() =>
                onChange({
                  ...block,
                  items: [...block.items, { question: '', answer: '' }],
                })
              }
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              Add Question
            </Button>
          ) : null}
        </div>

        <ol className="space-y-3">
          {block.items.map((item, idx) => (
            <li
              key={`${baseId}-faq-${idx}`}
              className="space-y-3 rounded-xl border border-[var(--border-subtle)] bg-white p-4"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold uppercase tracking-wider text-[var(--brand-amber)]">
                  Question #{idx + 1}
                </span>
                {!disabled ? (
                  <Button
                    type="button"
                    variant="secondary"
                    disabled={block.items.length <= 1}
                    className="min-h-9 px-2 text-red-800 hover:bg-red-50"
                    aria-label={`Remove question ${idx + 1}`}
                    onClick={() =>
                      onChange({
                        ...block,
                        items: block.items.filter((_, i) => i !== idx),
                      })
                    }
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  </Button>
                ) : null}
              </div>

              <div>
                <Label htmlFor={`${baseId}-q-${idx}`}>
                  Question <span aria-hidden="true">*</span>
                </Label>
                <Input
                  id={`${baseId}-q-${idx}`}
                  required
                  maxLength={200}
                  disabled={disabled}
                  value={item.question}
                  onChange={(e) => updateItem(idx, { question: e.target.value })}
                  placeholder="e.g., How do I join a fellowship on my campus?"
                  className="mt-1 min-h-11 text-sm user-invalid:border-red-700"
                />
              </div>

              <div>
                <Label htmlFor={`${baseId}-a-${idx}`}>
                  Answer <span aria-hidden="true">*</span>
                </Label>
                <textarea
                  id={`${baseId}-a-${idx}`}
                  required
                  rows={3}
                  maxLength={1500}
                  disabled={disabled}
                  value={item.answer}
                  onChange={(e) => updateItem(idx, { answer: e.target.value })}
                  placeholder="Write a clear, helpful answer…"
                  className="mt-1 w-full rounded-lg border border-slate-500 bg-white px-3 py-2 text-sm text-[var(--text-primary)] placeholder:text-slate-500 user-invalid:border-red-700 disabled:bg-slate-100"
                />
              </div>
            </li>
          ))}
        </ol>
      </div>
    </div>
  );
}

function CtaBannerBlockEditor({
  block,
  disabled,
  onChange,
}: {
  block: Extract<CmsBlock, { blockType: 'cta_banner' }>;
  disabled: boolean;
  onChange: (next: Extract<CmsBlock, { blockType: 'cta_banner' }>) => void;
}) {
  const baseId = useId();
  const hasSecondary = Boolean(block.secondaryCta);

  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <Label htmlFor={`${baseId}-eyebrow`}>Small Eyebrow Label (optional)</Label>
          <Input
            id={`${baseId}-eyebrow`}
            maxLength={60}
            disabled={disabled}
            value={block.eyebrow ?? ''}
            onChange={(e) =>
              onChange({ ...block, eyebrow: e.target.value ? e.target.value : undefined })
            }
            placeholder="e.g., Campus Coordination"
            className="mt-1"
          />
        </div>

        <fieldset className="space-y-1.5">
          <legend className="text-sm font-semibold text-[var(--text-primary)]">Banner Theme</legend>
          <div className="flex flex-wrap gap-2 pt-1">
            {(
              [
                { value: 'navy', label: 'Deep Oxblood' },
                { value: 'ivory', label: 'Light Ivory' },
                { value: 'amber', label: 'Warm Gold' },
              ] as const
            ).map((opt) => (
              <label
                key={opt.value}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-white px-3 py-2 text-xs font-semibold"
              >
                <input
                  type="radio"
                  name={`${baseId}-tone`}
                  value={opt.value}
                  disabled={disabled}
                  checked={block.tone === opt.value}
                  onChange={() => onChange({ ...block, tone: opt.value })}
                  className="h-4 w-4 accent-[var(--brand-navy)]"
                />
                <span>{opt.label}</span>
              </label>
            ))}
          </div>
        </fieldset>
      </div>

      <div>
        <Label htmlFor={`${baseId}-heading`}>
          Headline <span aria-hidden="true">*</span>
        </Label>
        <Input
          id={`${baseId}-heading`}
          required
          maxLength={120}
          disabled={disabled}
          value={block.heading}
          onChange={(e) => onChange({ ...block, heading: e.target.value })}
          className="mt-1 user-invalid:border-red-700"
        />
      </div>

      <div>
        <Label htmlFor={`${baseId}-body`}>Supporting Text (optional)</Label>
        <textarea
          id={`${baseId}-body`}
          rows={2}
          maxLength={300}
          disabled={disabled}
          value={block.body ?? ''}
          onChange={(e) =>
            onChange({ ...block, body: e.target.value ? e.target.value : undefined })
          }
          className="mt-1 w-full rounded-lg border border-slate-500 bg-white px-3 py-2 text-sm text-[var(--text-primary)] disabled:bg-slate-100"
        />
      </div>

      <fieldset className="rounded-xl border border-[var(--border-subtle)] bg-white p-4">
        <legend className="px-1 text-xs font-bold uppercase tracking-wider text-[var(--brand-navy)]">
          Primary Button
        </legend>
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <Label htmlFor={`${baseId}-p-lbl`}>
              Button Text <span aria-hidden="true">*</span>
            </Label>
            <Input
              id={`${baseId}-p-lbl`}
              required
              maxLength={60}
              disabled={disabled}
              value={block.primaryCta.label}
              onChange={(e) =>
                onChange({
                  ...block,
                  primaryCta: { ...block.primaryCta, label: e.target.value },
                })
              }
              placeholder="e.g., Register Now"
              className="mt-1 min-h-11 text-sm user-invalid:border-red-700"
            />
          </div>
          <div>
            <Label htmlFor={`${baseId}-p-href`}>
              Link Destination <span aria-hidden="true">*</span>
            </Label>
            <Input
              id={`${baseId}-p-href`}
              required
              maxLength={500}
              disabled={disabled}
              autoCorrect="off"
              autoCapitalize="none"
              spellCheck={false}
              value={block.primaryCta.href}
              onChange={(e) =>
                onChange({
                  ...block,
                  primaryCta: { ...block.primaryCta, href: e.target.value },
                })
              }
              placeholder="/events or https://…"
              className="mt-1 min-h-11 text-sm user-invalid:border-red-700"
            />
          </div>
        </div>
      </fieldset>

      <div className="space-y-3">
        <label className="inline-flex cursor-pointer items-center gap-2 text-sm font-medium text-[var(--text-primary)]">
          <input
            type="checkbox"
            disabled={disabled}
            checked={hasSecondary}
            onChange={(e) => {
              if (e.target.checked) {
                onChange({
                  ...block,
                  secondaryCta: { label: 'Learn More', href: '/about' },
                });
              } else {
                const { secondaryCta: _removed, ...rest } = block;
                onChange(rest);
              }
            }}
            className="h-4 w-4 accent-[var(--brand-navy)]"
          />
          <span>Include a secondary button</span>
        </label>

        {block.secondaryCta ? (
          <fieldset className="rounded-xl border border-[var(--border-subtle)] bg-white p-4">
            <legend className="px-1 text-xs font-bold uppercase tracking-wider text-[var(--brand-navy)]">
              Secondary Button
            </legend>
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <Label htmlFor={`${baseId}-s-lbl`}>
                  Button Text <span aria-hidden="true">*</span>
                </Label>
                <Input
                  id={`${baseId}-s-lbl`}
                  required
                  maxLength={60}
                  disabled={disabled}
                  value={block.secondaryCta.label}
                  onChange={(e) =>
                    onChange({
                      ...block,
                      secondaryCta: {
                        label: e.target.value,
                        href: block.secondaryCta?.href ?? '/',
                      },
                    })
                  }
                  className="mt-1 min-h-11 text-sm user-invalid:border-red-700"
                />
              </div>
              <div>
                <Label htmlFor={`${baseId}-s-href`}>
                  Link Destination <span aria-hidden="true">*</span>
                </Label>
                <Input
                  id={`${baseId}-s-href`}
                  required
                  maxLength={500}
                  disabled={disabled}
                  autoCorrect="off"
                  autoCapitalize="none"
                  spellCheck={false}
                  value={block.secondaryCta.href}
                  onChange={(e) =>
                    onChange({
                      ...block,
                      secondaryCta: {
                        label: block.secondaryCta?.label ?? '',
                        href: e.target.value,
                      },
                    })
                  }
                  placeholder="/about or https://…"
                  className="mt-1 min-h-11 text-sm user-invalid:border-red-700"
                />
              </div>
            </div>
          </fieldset>
        ) : null}
      </div>
    </div>
  );
}

function DynamicFeedBlockEditor({
  block,
  maxAllowed,
  disabled,
  onChange,
}: {
  block: Extract<
    CmsBlock,
    {
      blockType:
        | 'featured_events'
        | 'media_highlights'
        | 'latest_sermons'
        | 'gallery_preview'
        | 'journal_strip';
    }
  >;
  maxAllowed: number;
  disabled: boolean;
  onChange: (next: CmsBlock) => void;
}) {
  const baseId = useId();
  return (
    <div className="grid gap-4 sm:grid-cols-[1fr_180px]">
      <div>
        <Label htmlFor={`${baseId}-heading`}>
          Section Heading <span aria-hidden="true">*</span>
        </Label>
        <Input
          id={`${baseId}-heading`}
          required
          maxLength={120}
          disabled={disabled}
          value={block.heading}
          onChange={(e) => onChange({ ...block, heading: e.target.value })}
          className="mt-1 user-invalid:border-red-700"
        />
      </div>
      <div>
        <Label htmlFor={`${baseId}-max`}>Items to Show (1–{maxAllowed})</Label>
        <Input
          id={`${baseId}-max`}
          type="number"
          min={1}
          max={maxAllowed}
          required
          disabled={disabled}
          value={block.maxItems}
          onChange={(e) => {
            const parsed = Number.parseInt(e.target.value, 10);
            const clamped = Number.isNaN(parsed)
              ? 1
              : Math.min(maxAllowed, Math.max(1, parsed));
            onChange({ ...block, maxItems: clamped });
          }}
          className="mt-1"
        />
      </div>
    </div>
  );
}

function AdvancedJsonFallback({
  block,
  disabled,
  onChange,
}: {
  block: CmsBlock;
  disabled: boolean;
  onChange: (next: CmsBlock) => void;
}) {
  const baseId = useId();
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState('');
  const [error, setError] = useState<string | null>(null);

  function handleApply() {
    try {
      const parsed = JSON.parse(draft) as unknown;
      const validated = CmsBlockSchema.parse(parsed);
      setError(null);
      onChange(validated);
      setOpen(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Invalid JSON structure for this section.');
    }
  }

  return (
    <details
      open={open}
      onToggle={(e) => {
        const nextOpen = (e.currentTarget as HTMLDetailsElement).open;
        setOpen(nextOpen);
        if (nextOpen) {
          setDraft(JSON.stringify(block, null, 2));
          setError(null);
        }
      }}
      className="group mt-5 rounded-lg border border-[var(--border-subtle)]/80 bg-white/70"
    >
      <summary className="flex cursor-pointer list-none items-center gap-2 px-3 py-2 text-xs font-semibold text-[var(--text-secondary)] hover:text-[var(--brand-navy)] [&::-webkit-details-marker]:hidden">
        <ChevronRight
          className="h-3.5 w-3.5 shrink-0 transition-transform group-open:rotate-90"
          aria-hidden="true"
        />
        <Code2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        <span>Advanced: View / Edit Raw JSON</span>
      </summary>
      <div className="space-y-2.5 border-t border-[var(--border-subtle)]/70 p-3">
        <Label htmlFor={`${baseId}-raw`}>Section JSON (optional developer override)</Label>
        <textarea
          id={`${baseId}-raw`}
          rows={7}
          disabled={disabled}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          className="w-full rounded-lg border border-slate-500 bg-white p-2.5 font-mono text-xs"
        />
        {error ? (
          <p role="alert" className="text-xs font-medium text-red-800">
            {error}
          </p>
        ) : null}
        {!disabled ? (
          <div className="flex justify-end">
            <Button
              type="button"
              variant="secondary"
              className="min-h-9 px-3 text-xs"
              onClick={handleApply}
            >
              Apply JSON Override
            </Button>
          </div>
        ) : null}
      </div>
    </details>
  );
}

export function CmsBlockFormEditor({ block, disabled, onChange }: CmsBlockFormEditorProps) {
  const baseId = useId();
  const [jsonOverrideVersion, setJsonOverrideVersion] = useState(0);

  function renderFields() {
    switch (block.blockType) {
      case 'leadership_grid':
        return <LeadershipRosterEditor block={block} disabled={disabled} onChange={onChange} />;

      case 'rich_text':
        return (
          <RichTextBlockEditor
            key={jsonOverrideVersion}
            block={block}
            disabled={disabled}
            onChange={onChange}
          />
        );

      case 'stats_band':
        return <StatsBandBlockEditor block={block} disabled={disabled} onChange={onChange} />;

      case 'milestone_timeline':
        return (
          <MilestoneTimelineBlockEditor block={block} disabled={disabled} onChange={onChange} />
        );

      case 'faq_accordion':
        return <FaqAccordionBlockEditor block={block} disabled={disabled} onChange={onChange} />;

      case 'cta_banner':
        return <CtaBannerBlockEditor block={block} disabled={disabled} onChange={onChange} />;

      case 'hero_structured':
        return (
          <div className="space-y-4">
            <fieldset className="space-y-1.5">
              <legend className="text-sm font-semibold text-[var(--text-primary)]">
                Hero Layout Style
              </legend>
              <div className="flex flex-wrap gap-3 pt-1">
                {(['default', 'compact'] as const).map((variant) => (
                  <label
                    key={variant}
                    className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-[var(--border-subtle)] bg-white px-3.5 py-2 text-sm font-medium capitalize"
                  >
                    <input
                      type="radio"
                      name={`${baseId}-hero-variant`}
                      value={variant}
                      disabled={disabled}
                      checked={block.variant === variant}
                      onChange={() => onChange({ ...block, variant })}
                      className="h-4 w-4 accent-[var(--brand-navy)]"
                    />
                    <span>{variant}</span>
                  </label>
                ))}
              </div>
            </fieldset>

            <label className="inline-flex cursor-pointer items-center gap-2 text-sm font-medium text-[var(--text-primary)]">
              <input
                type="checkbox"
                disabled={disabled}
                checked={block.showSpotlightSlot}
                onChange={(e) => onChange({ ...block, showSpotlightSlot: e.target.checked })}
                className="h-4 w-4 accent-[var(--brand-navy)]"
              />
              <span>Show active campaign spotlight when scheduled in Hero Manager</span>
            </label>
          </div>
        );

      case 'fellowship_finder_strip':
        return (
          <div className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <Label htmlFor={`${baseId}-ff-heading`}>
                  Heading <span aria-hidden="true">*</span>
                </Label>
                <Input
                  id={`${baseId}-ff-heading`}
                  required
                  maxLength={120}
                  disabled={disabled}
                  value={block.heading}
                  onChange={(e) => onChange({ ...block, heading: e.target.value })}
                  className="mt-1 user-invalid:border-red-700"
                />
              </div>
              <div>
                <Label htmlFor={`${baseId}-ff-sub`}>Subheading (optional)</Label>
                <Input
                  id={`${baseId}-ff-sub`}
                  maxLength={240}
                  disabled={disabled}
                  value={block.subheading ?? ''}
                  onChange={(e) =>
                    onChange({
                      ...block,
                      subheading: e.target.value ? e.target.value : undefined,
                    })
                  }
                  className="mt-1"
                />
              </div>
            </div>
            <label className="inline-flex cursor-pointer items-center gap-2 text-sm font-medium text-[var(--text-primary)]">
              <input
                type="checkbox"
                disabled={disabled}
                checked={block.showMissingCampusLink}
                onChange={(e) => onChange({ ...block, showMissingCampusLink: e.target.checked })}
                className="h-4 w-4 accent-[var(--brand-navy)]"
              />
              <span>Include &ldquo;Is your campus missing?&rdquo; contact prompt</span>
            </label>
          </div>
        );

      case 'featured_events':
      case 'latest_sermons':
      case 'journal_strip':
        return (
          <DynamicFeedBlockEditor
            block={block}
            maxAllowed={6}
            disabled={disabled}
            onChange={onChange}
          />
        );

      case 'media_highlights':
      case 'gallery_preview':
        return (
          <DynamicFeedBlockEditor
            block={block}
            maxAllowed={8}
            disabled={disabled}
            onChange={onChange}
          />
        );
    }
  }

  return (
    <div>
      {renderFields()}
      <AdvancedJsonFallback
        block={block}
        disabled={disabled}
        onChange={(nextBlock) => {
          setJsonOverrideVersion((v) => v + 1);
          onChange(nextBlock);
        }}
      />
    </div>
  );
}
