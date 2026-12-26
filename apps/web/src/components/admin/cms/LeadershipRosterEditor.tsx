'use client';

import {
  ArrowDown,
  ArrowUp,
  ChevronRight,
  ClipboardPaste,
  ImageIcon,
  Plus,
  Trash2,
  UserPlus,
} from 'lucide-react';
import { useId, useState } from 'react';
import type { CmsBlock, CloudinaryAsset } from '@naffs/shared';
import { CloudinaryImageField } from '@/components/admin/CloudinaryImageField';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { ModalDialog } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  parseExecutiveRosterText,
  type BulkImportOrder,
} from './cmsBlockMeta';

type LeadershipBlock = Extract<CmsBlock, { blockType: 'leadership_grid' }>;
type LeadershipMember = LeadershipBlock['members'][number];

interface LeadershipRosterEditorProps {
  block: LeadershipBlock;
  disabled: boolean;
  onChange: (next: LeadershipBlock) => void;
}

export function LeadershipRosterEditor({
  block,
  disabled,
  onChange,
}: LeadershipRosterEditorProps) {
  const baseId = useId();
  const [bulkOpen, setBulkOpen] = useState(false);
  const [bulkText, setBulkText] = useState('');
  const [bulkOrder, setBulkOrder] = useState<BulkImportOrder>('office-first');
  const [bulkTenure, setBulkTenure] = useState('');
  const [bulkMode, setBulkMode] = useState<'append' | 'replace'>('replace');

  const parsedPreview = parseExecutiveRosterText(bulkText, bulkOrder, bulkTenure);

  function updateMember(index: number, patch: Partial<LeadershipMember>) {
    const nextMembers = block.members.map((member, idx) =>
      idx === index ? { ...member, ...patch } : member,
    );
    onChange({ ...block, members: nextMembers });
  }

  function updateMemberPhoto(index: number, photo: CloudinaryAsset | undefined) {
    const nextMembers = block.members.map((member, idx) => {
      if (idx !== index) return member;
      if (!photo) {
        const { photo: _removed, ...rest } = member;
        return rest;
      }
      return { ...member, photo };
    });
    onChange({ ...block, members: nextMembers });
  }

  function addMember() {
    const lastTenure = block.members[block.members.length - 1]?.tenure ?? '';
    onChange({
      ...block,
      members: [...block.members, { name: '', office: '', ...(lastTenure ? { tenure: lastTenure } : {}) }],
    });
  }

  function moveMember(index: number, delta: -1 | 1) {
    const target = index + delta;
    if (target < 0 || target >= block.members.length) return;
    const copy = [...block.members];
    const [moved] = copy.splice(index, 1);
    if (!moved) return;
    copy.splice(target, 0, moved);
    onChange({ ...block, members: copy });
  }

  function removeMember(index: number) {
    onChange({
      ...block,
      members: block.members.filter((_, idx) => idx !== index),
    });
  }

  function applyBulkImport() {
    if (parsedPreview.length === 0) return;
    const cleanedExisting = block.members.filter((m) => m.name.trim() || m.office.trim());
    const nextMembers =
      bulkMode === 'replace' ? parsedPreview : [...cleanedExisting, ...parsedPreview];
    onChange({ ...block, members: nextMembers });
    setBulkText('');
    setBulkOpen(false);
  }

  return (
    <div className="space-y-5">
      <div className="grid gap-4 sm:grid-cols-2">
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
            placeholder="e.g., National Executive Council"
            className="mt-1 user-invalid:border-red-700 user-invalid:bg-red-50/40"
          />
        </div>
        <div>
          <Label htmlFor={`${baseId}-subtitle`}>Section Subtitle (optional)</Label>
          <Input
            id={`${baseId}-subtitle`}
            maxLength={240}
            disabled={disabled}
            value={block.subtitle ?? ''}
            onChange={(e) =>
              onChange({
                ...block,
                subtitle: e.target.value ? e.target.value : undefined,
              })
            }
            placeholder="e.g., 2025/2026 National Executive Council & Secretariat"
            className="mt-1"
          />
        </div>
      </div>

      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="text-sm font-bold text-[var(--brand-navy)]">
              Executives & Officers ({block.members.length})
            </p>
            <p className="text-xs text-[var(--text-secondary)]">
              Photos and bios are optional—you can publish names and posts now and add portraits later.
            </p>
          </div>
          {!disabled ? (
            <div className="flex flex-wrap items-center gap-2">
              <Button
                type="button"
                variant="secondary"
                className="min-h-10 px-3 text-xs"
                onClick={() => setBulkOpen(true)}
              >
                <ClipboardPaste className="h-4 w-4" aria-hidden="true" />
                Bulk Paste List
              </Button>
              <Button
                type="button"
                variant="primary"
                className="min-h-10 px-3 text-xs"
                onClick={addMember}
              >
                <UserPlus className="h-4 w-4" aria-hidden="true" />
                Add Executive
              </Button>
            </div>
          ) : null}
        </div>

        {block.members.length === 0 ? (
          <div className="rounded-xl border border-dashed border-[var(--border-subtle)] bg-white p-6 text-center">
            <p className="text-sm font-semibold text-[var(--text-primary)]">
              No executives added to this roster yet.
            </p>
            <p className="mt-1 text-xs text-[var(--text-secondary)]">
              Add officers one by one or paste your full list with Bulk Paste List.
            </p>
            {!disabled ? (
              <div className="mt-4 flex flex-wrap justify-center gap-2">
                <Button
                  type="button"
                  variant="secondary"
                  className="min-h-10 px-3.5 text-xs"
                  onClick={() => setBulkOpen(true)}
                >
                  <ClipboardPaste className="h-4 w-4" aria-hidden="true" />
                  Bulk Paste List
                </Button>
                <Button
                  type="button"
                  className="min-h-10 px-3.5 text-xs"
                  onClick={addMember}
                >
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  Add First Executive
                </Button>
              </div>
            ) : null}
          </div>
        ) : (
          <ol className="space-y-3">
            {block.members.map((member, idx) => {
              const memberId = `${baseId}-m-${idx}`;
              const hasPhoto = Boolean(member.photo?.publicId);

              return (
                <li
                  key={memberId}
                  className="rounded-xl border border-[var(--border-subtle)] bg-white p-4 shadow-2xs"
                >
                  <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-subtle)]/70 pb-2.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="inline-flex h-6 min-w-6 items-center justify-center rounded-full bg-[var(--surface-muted)] px-2 text-xs font-bold text-[var(--brand-navy)]">
                        {idx + 1}
                      </span>
                      <span className="text-sm font-bold text-[var(--text-primary)]">
                        {member.name.trim() || 'New Executive'}
                      </span>
                      {member.office.trim() ? (
                        <span className="text-xs font-semibold text-[var(--brand-amber)]">
                          · {member.office.trim()}
                        </span>
                      ) : null}
                      {hasPhoto ? <Badge tone="success">Photo added</Badge> : null}
                    </div>

                    {!disabled ? (
                      <div className="flex items-center gap-1">
                        <Button
                          type="button"
                          variant="secondary"
                          disabled={idx === 0}
                          className="min-h-9 px-2"
                          aria-label={`Move executive ${idx + 1} up`}
                          onClick={() => moveMember(idx, -1)}
                        >
                          <ArrowUp className="h-3.5 w-3.5" aria-hidden="true" />
                        </Button>
                        <Button
                          type="button"
                          variant="secondary"
                          disabled={idx === block.members.length - 1}
                          className="min-h-9 px-2"
                          aria-label={`Move executive ${idx + 1} down`}
                          onClick={() => moveMember(idx, 1)}
                        >
                          <ArrowDown className="h-3.5 w-3.5" aria-hidden="true" />
                        </Button>
                        <Button
                          type="button"
                          variant="secondary"
                          className="min-h-9 px-2 text-red-800 hover:bg-red-50"
                          aria-label={`Remove executive ${idx + 1}`}
                          onClick={() => removeMember(idx)}
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        </Button>
                      </div>
                    ) : null}
                  </div>

                  <div className="grid gap-3 sm:grid-cols-3">
                    <div>
                      <Label htmlFor={`${memberId}-name`}>
                        Full Name <span aria-hidden="true">*</span>
                      </Label>
                      <Input
                        id={`${memberId}-name`}
                        required
                        maxLength={100}
                        disabled={disabled}
                        value={member.name}
                        onChange={(e) => updateMember(idx, { name: e.target.value })}
                        placeholder="e.g., Bro. Samuel Adeyemi"
                        className="mt-1 min-h-11 text-sm user-invalid:border-red-700 user-invalid:bg-red-50/40"
                      />
                    </div>

                    <div>
                      <Label htmlFor={`${memberId}-office`}>
                        Office / Post <span aria-hidden="true">*</span>
                      </Label>
                      <Input
                        id={`${memberId}-office`}
                        required
                        maxLength={100}
                        disabled={disabled}
                        value={member.office}
                        onChange={(e) => updateMember(idx, { office: e.target.value })}
                        placeholder="e.g., National President"
                        className="mt-1 min-h-11 text-sm user-invalid:border-red-700 user-invalid:bg-red-50/40"
                      />
                    </div>

                    <div>
                      <Label htmlFor={`${memberId}-tenure`}>Tenure (optional)</Label>
                      <Input
                        id={`${memberId}-tenure`}
                        maxLength={40}
                        disabled={disabled}
                        value={member.tenure ?? ''}
                        onChange={(e) =>
                          updateMember(idx, {
                            tenure: e.target.value ? e.target.value : undefined,
                          })
                        }
                        placeholder="e.g., 2025–2027"
                        className="mt-1 min-h-11 text-sm"
                      />
                    </div>
                  </div>

                  <details className="group mt-3 rounded-lg border border-[var(--border-subtle)]/80 bg-[var(--surface-ivory)]/60">
                    <summary className="flex cursor-pointer list-none items-center gap-2 px-3 py-2 text-xs font-semibold text-[var(--brand-navy)] [&::-webkit-details-marker]:hidden">
                      <ChevronRight
                        className="h-3.5 w-3.5 shrink-0 transition-transform group-open:rotate-90"
                        aria-hidden="true"
                      />
                      <ImageIcon className="h-3.5 w-3.5 shrink-0 text-[var(--brand-amber)]" aria-hidden="true" />
                      <span>
                        Optional bio &amp; portrait photo
                        {member.bio || hasPhoto ? ' (configured)' : ''}
                      </span>
                    </summary>

                    <div className="space-y-3 border-t border-[var(--border-subtle)]/70 p-3">
                      <div>
                        <Label htmlFor={`${memberId}-bio`}>Short Bio (optional)</Label>
                        <textarea
                          id={`${memberId}-bio`}
                          rows={2}
                          maxLength={400}
                          disabled={disabled}
                          value={member.bio ?? ''}
                          onChange={(e) =>
                            updateMember(idx, {
                              bio: e.target.value ? e.target.value : undefined,
                            })
                          }
                          placeholder="Brief background, campus chapter, or ministry focus…"
                          className="mt-1 w-full rounded-lg border border-slate-500 bg-white px-3 py-2 text-sm text-[var(--text-primary)] placeholder:text-slate-500 disabled:bg-slate-100"
                        />
                      </div>

                      {!disabled ? (
                        <CloudinaryImageField
                          label="Portrait Photo (optional)"
                          folder="cms"
                          value={member.photo}
                          onChange={(nextPhoto) => updateMemberPhoto(idx, nextPhoto)}
                          aspectHint="Recommended: 4:3 or portrait headshot under 5 MB. Leave blank if no portrait is ready yet."
                        />
                      ) : member.photo?.publicId ? (
                        <p className="text-xs text-[var(--text-secondary)]">
                          Portrait image configured ({member.photo.altText}).
                        </p>
                      ) : null}
                    </div>
                  </details>
                </li>
              );
            })}
          </ol>
        )}

        {!disabled && block.members.length > 0 ? (
          <div className="flex justify-start pt-1">
            <Button
              type="button"
              variant="secondary"
              className="min-h-10 px-3.5 text-xs"
              onClick={addMember}
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              Add Another Executive
            </Button>
          </div>
        ) : null}
      </div>

      <ModalDialog
        open={bulkOpen}
        onClose={() => setBulkOpen(false)}
        title="Bulk Paste Executive List"
        description="Paste one executive per line separated by a dash (-), colon (:), pipe (|), or tab."
      >
        <div className="space-y-4">
          <fieldset className="space-y-2">
            <legend className="text-sm font-semibold text-[var(--text-primary)]">
              Line format
            </legend>
            <div className="grid gap-2 sm:grid-cols-2">
              <label className="flex cursor-pointer items-center gap-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-ivory)] p-2.5 text-sm">
                <input
                  type="radio"
                  name={`${baseId}-bulk-order`}
                  value="office-first"
                  checked={bulkOrder === 'office-first'}
                  onChange={() => setBulkOrder('office-first')}
                  className="h-4 w-4 accent-[var(--brand-navy)]"
                />
                <span>Post : Name</span>
              </label>
              <label className="flex cursor-pointer items-center gap-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-ivory)] p-2.5 text-sm">
                <input
                  type="radio"
                  name={`${baseId}-bulk-order`}
                  value="name-first"
                  checked={bulkOrder === 'name-first'}
                  onChange={() => setBulkOrder('name-first')}
                  className="h-4 w-4 accent-[var(--brand-navy)]"
                />
                <span>Name - Post</span>
              </label>
            </div>
          </fieldset>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <Label htmlFor={`${baseId}-bulk-tenure`}>Default Tenure (optional)</Label>
              <Input
                id={`${baseId}-bulk-tenure`}
                maxLength={40}
                value={bulkTenure}
                onChange={(e) => setBulkTenure(e.target.value)}
                placeholder="e.g., 2025/2026 Tenure"
                className="mt-1 min-h-11 text-sm"
              />
            </div>

            <fieldset className="space-y-1.5">
              <legend className="text-sm font-semibold text-[var(--text-primary)]">
                Import mode
              </legend>
              <div className="flex gap-3 pt-1.5">
                <label className="inline-flex cursor-pointer items-center gap-1.5 text-sm">
                  <input
                    type="radio"
                    name={`${baseId}-bulk-mode`}
                    value="replace"
                    checked={bulkMode === 'replace'}
                    onChange={() => setBulkMode('replace')}
                    className="h-4 w-4 accent-[var(--brand-navy)]"
                  />
                  <span>Replace list</span>
                </label>
                <label className="inline-flex cursor-pointer items-center gap-1.5 text-sm">
                  <input
                    type="radio"
                    name={`${baseId}-bulk-mode`}
                    value="append"
                    checked={bulkMode === 'append'}
                    onChange={() => setBulkMode('append')}
                    className="h-4 w-4 accent-[var(--brand-navy)]"
                  />
                  <span>Add to existing</span>
                </label>
              </div>
            </fieldset>
          </div>

          <div>
            <Label htmlFor={`${baseId}-bulk-textarea`}>Executive list (one per line)</Label>
            <textarea
              id={`${baseId}-bulk-textarea`}
              rows={7}
              value={bulkText}
              onChange={(e) => setBulkText(e.target.value)}
              placeholder={
                bulkOrder === 'office-first'
                  ? 'National President: Bro. John Doe\nGeneral Secretary: Sis. Jane Smith\nFinancial Secretary: Bro. David Okonkwo'
                  : 'Bro. John Doe - National President\nSis. Jane Smith - General Secretary\nBro. David Okonkwo - Financial Secretary'
              }
              className="mt-1 w-full rounded-lg border border-slate-500 bg-white p-3 text-sm text-[var(--text-primary)] placeholder:text-slate-500"
            />
          </div>

          <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-ivory)] p-3">
            <p className="text-xs font-bold uppercase tracking-wider text-[var(--brand-navy)]">
              Preview ({parsedPreview.length} recognized)
            </p>
            {parsedPreview.length === 0 ? (
              <p className="mt-1 text-xs text-[var(--text-secondary)]">
                Paste lines with a separator (like <code>-</code> or <code>:</code>) to preview how they will import.
              </p>
            ) : (
              <ul className="mt-2 max-h-36 space-y-1 overflow-y-auto text-xs">
                {parsedPreview.map((item, i) => (
                  <li key={`${item.name}-${item.office}-${i}`} className="flex justify-between gap-2">
                    <span className="font-semibold text-[var(--text-primary)]">{item.name}</span>
                    <span className="text-[var(--brand-amber)]">{item.office}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="secondary"
              className="min-h-10 px-4 text-xs"
              onClick={() => setBulkOpen(false)}
            >
              Cancel
            </Button>
            <Button
              type="button"
              className="min-h-10 px-4 text-xs"
              disabled={parsedPreview.length === 0}
              onClick={applyBulkImport}
            >
              Import {parsedPreview.length}{' '}
              {parsedPreview.length === 1 ? 'Executive' : 'Executives'}
            </Button>
          </div>
        </div>
      </ModalDialog>
    </div>
  );
}
