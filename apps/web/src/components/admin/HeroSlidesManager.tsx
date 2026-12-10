'use client';

import { ArrowLeft, ArrowRight, Pencil, Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import {
  buildCloudinaryImageUrl,
  HERO_SLIDE_MAX_RATIO,
  HERO_SLIDE_MIN_RATIO,
  HERO_SLIDES_MAX,
  HERO_SLIDES_MIN,
  type CloudinaryAsset,
  type HeroSlide,
} from '@naffs/shared';
import { CloudinaryImageField } from '@/components/admin/CloudinaryImageField';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { ModalDialog } from '@/components/ui/dialog';

interface HeroSlidesManagerProps {
  slides: HeroSlide[];
  onChange: (next: HeroSlide[]) => void;
}

function generateSlideId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `slide-${crypto.randomUUID().slice(0, 8)}`;
  }
  return `slide-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

export function HeroSlidesManager({ slides, onChange }: HeroSlidesManagerProps) {
  const cloudName = process.env.NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME;
  const [modalMode, setModalMode] = useState<'closed' | 'add' | 'edit'>('closed');
  const [editingIndex, setEditingIndex] = useState<number | null>(null);
  const [draftImage, setDraftImage] = useState<CloudinaryAsset | undefined>(undefined);
  const [modalError, setModalError] = useState<string | null>(null);

  const count = slides.length;
  const isUnderMinimum = count > 0 && count < HERO_SLIDES_MIN;
  const isAtMax = count >= HERO_SLIDES_MAX;
  const centerIndex = count > 0 ? Math.floor((count - 1) / 2) : -1;

  function openAddModal() {
    setModalMode('add');
    setEditingIndex(null);
    setDraftImage({
      publicId: '',
      width: 1200,
      height: 800,
      altText: '',
    });
    setModalError(null);
  }

  function openEditModal(index: number) {
    const existing = slides[index];
    if (!existing) return;
    setModalMode('edit');
    setEditingIndex(index);
    setDraftImage({ ...existing.image });
    setModalError(null);
  }

  function closeModal() {
    setModalMode('closed');
    setEditingIndex(null);
    setDraftImage(undefined);
    setModalError(null);
  }

  function handleSaveSlide() {
    if (!draftImage?.publicId?.trim()) {
      setModalError('Upload an image or provide a Cloudinary Public ID / URL.');
      return;
    }
    if (!draftImage.altText?.trim()) {
      setModalError('Provide accessible alt text describing this photo.');
      return;
    }
    const width = Number(draftImage.width);
    const height = Number(draftImage.height);
    if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) {
      setModalError('Image width and height must be positive numbers.');
      return;
    }
    const ratio = width / height;
    if (ratio < HERO_SLIDE_MIN_RATIO || ratio > HERO_SLIDE_MAX_RATIO) {
      setModalError(
        `Aspect ratio (${ratio.toFixed(2)}) is outside the supported range (${HERO_SLIDE_MIN_RATIO} portrait to ${HERO_SLIDE_MAX_RATIO} landscape).`,
      );
      return;
    }

    const cleanedAsset: CloudinaryAsset = {
      publicId: draftImage.publicId.trim(),
      width: Math.round(width),
      height: Math.round(height),
      altText: draftImage.altText.trim(),
      caption: draftImage.caption?.trim() || undefined,
    };

    if (modalMode === 'edit' && editingIndex !== null && slides[editingIndex]) {
      const updated = slides.map((slide, idx) =>
        idx === editingIndex ? { ...slide, image: cleanedAsset } : slide,
      );
      onChange(updated);
    } else if (modalMode === 'add' && slides.length < HERO_SLIDES_MAX) {
      onChange([...slides, { id: generateSlideId(), image: cleanedAsset }]);
    }

    closeModal();
  }

  function moveSlide(index: number, direction: -1 | 1) {
    const target = index + direction;
    if (target < 0 || target >= slides.length) return;
    const next = [...slides];
    const [moved] = next.splice(index, 1);
    next.splice(target, 0, moved);
    onChange(next);
  }

  function removeSlide(index: number) {
    onChange(slides.filter((_, idx) => idx !== index));
  }

  return (
    <fieldset className="space-y-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-ivory)] p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <legend className="text-sm font-bold text-[var(--brand-navy)]">
            Homepage Hero Photo Strip Slides
          </legend>
          <p className="mt-1 text-xs text-[var(--text-secondary)]">
            Configure {HERO_SLIDES_MIN}–{HERO_SLIDES_MAX} photos (recommended 4–6) for the overflowing
            hero gallery, or leave empty to use the built-in default congress photos. Natural
            landscape and portrait aspect ratios ({HERO_SLIDE_MIN_RATIO}–{HERO_SLIDE_MAX_RATIO}) are
            preserved uncropped.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Badge
            tone={
              isUnderMinimum ? 'warning' : count >= HERO_SLIDES_MIN ? 'success' : 'neutral'
            }
          >
            {count === 0 ? 'Using Defaults' : `${count} / ${HERO_SLIDES_MAX} slides`}
          </Badge>
          {count > 0 ? (
            <Button
              type="button"
              variant="secondary"
              className="min-h-9 px-3 py-1.5 text-xs"
              onClick={() => onChange([])}
            >
              Reset to Defaults
            </Button>
          ) : null}
          <Button
            type="button"
            variant="primary"
            className="min-h-9 px-3 py-1.5 text-xs"
            disabled={isAtMax}
            onClick={openAddModal}
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            Add Slide
          </Button>
        </div>
      </div>

      {isUnderMinimum ? (
        <div
          role="alert"
          className="rounded-lg border border-amber-300 bg-amber-50 px-3.5 py-2.5 text-xs font-medium text-amber-950"
        >
          Add at least {HERO_SLIDES_MIN - count} more slide{HERO_SLIDES_MIN - count === 1 ? '' : 's'}{' '}
          (minimum {HERO_SLIDES_MIN}) so the strip overflows cleanly on wide screens, or click{' '}
          <strong>Reset to Defaults</strong> to revert to the built-in photos.
        </div>
      ) : null}

      {count === 0 ? (
        <div className="rounded-lg border border-dashed border-slate-300 bg-white/75 p-5 text-center text-xs text-[var(--text-secondary)]">
          No custom slides saved yet. The public homepage is currently rendering the bundled default
          congress photos. Click <strong>Add Slide</strong> to curate your own hero strip.
        </div>
      ) : (
        <>
          {/* Compact visual order strip preview */}
          <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white p-3">
            <p className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
              Order Preview (middle slides sit dead-center above the fold)
            </p>
            <div className="flex items-center gap-2.5">
              {slides.map((slide, idx) => {
                const thumbUrl = buildCloudinaryImageUrl(cloudName, slide.image.publicId, {
                  width: 360,
                });
                const isFocal = idx === centerIndex || idx === centerIndex + 1;
                return (
                  <div
                    key={slide.id}
                    className="relative h-24 shrink-0 overflow-hidden rounded-lg border border-slate-200 bg-slate-100"
                    style={{ aspectRatio: `${slide.image.width} / ${slide.image.height}` }}
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={thumbUrl}
                      alt={slide.image.altText}
                      width={slide.image.width}
                      height={slide.image.height}
                      className="h-full w-full object-cover"
                    />
                    <span className="absolute left-1.5 top-1.5 rounded bg-[var(--brand-navy)]/85 px-1.5 py-0.5 text-[10px] font-bold text-white">
                      #{idx + 1}
                      {isFocal ? ' · Center' : ''}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Manageable slide cards */}
          <ol className="grid gap-3 sm:grid-cols-2">
            {slides.map((slide, idx) => {
              const previewUrl = buildCloudinaryImageUrl(cloudName, slide.image.publicId, {
                width: 400,
              });
              const isFocal = idx === centerIndex || idx === centerIndex + 1;

              return (
                <li
                  key={slide.id}
                  className="flex flex-col justify-between gap-3 rounded-lg border border-[var(--border-subtle)] bg-white p-3"
                >
                  <div className="flex items-start gap-3">
                    <div className="h-16 w-20 shrink-0 overflow-hidden rounded-md border border-slate-200 bg-slate-100">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={previewUrl}
                        alt={slide.image.altText}
                        width={slide.image.width}
                        height={slide.image.height}
                        className="h-full w-full object-cover"
                      />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-xs font-bold text-[var(--brand-navy)]">
                          Slide #{idx + 1}
                        </span>
                        {isFocal ? <Badge tone="navy">Focal Center</Badge> : null}
                      </div>
                      <p className="mt-1 line-clamp-2 text-xs text-[var(--text-primary)]">
                        {slide.image.altText}
                      </p>
                      <p className="mt-0.5 truncate text-[11px] text-[var(--text-secondary)]">
                        {slide.image.width}×{slide.image.height} · {slide.image.publicId}
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2">
                    <div className="flex items-center gap-1">
                      <Button
                        type="button"
                        variant="secondary"
                        className="min-h-9 px-2.5 py-1.5 text-xs"
                        disabled={idx === 0}
                        aria-label={`Move slide ${idx + 1} left`}
                        onClick={() => moveSlide(idx, -1)}
                      >
                        <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                      </Button>
                      <Button
                        type="button"
                        variant="secondary"
                        className="min-h-9 px-2.5 py-1.5 text-xs"
                        disabled={idx === slides.length - 1}
                        aria-label={`Move slide ${idx + 1} right`}
                        onClick={() => moveSlide(idx, 1)}
                      >
                        <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                      </Button>
                    </div>

                    <div className="flex items-center gap-1.5">
                      <Button
                        type="button"
                        variant="secondary"
                        className="min-h-9 px-3 py-1.5 text-xs"
                        onClick={() => openEditModal(idx)}
                      >
                        <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                        Replace
                      </Button>
                      <Button
                        type="button"
                        variant="secondary"
                        className="min-h-9 border-red-300 px-2.5 py-1.5 text-xs text-red-800 hover:bg-red-50"
                        aria-label={`Remove slide ${idx + 1}`}
                        onClick={() => removeSlide(idx)}
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      </Button>
                    </div>
                  </div>
                </li>
              );
            })}
          </ol>
        </>
      )}

      <ModalDialog
        open={modalMode !== 'closed'}
        onClose={closeModal}
        title={
          modalMode === 'edit' && editingIndex !== null
            ? `Replace / Edit Slide #${editingIndex + 1}`
            : `Add Hero Slide (${count + 1} of ${HERO_SLIDES_MAX})`
        }
        description="Upload a signed Cloudinary image or enter an existing Cloudinary Public ID / URL. Keep files under 5 MB."
      >
        <div className="space-y-4">
          {modalError ? (
            <div
              role="alert"
              className="rounded-lg border border-red-300 bg-red-50 px-3 py-2 text-xs font-medium text-red-900"
            >
              {modalError}
            </div>
          ) : null}

          <CloudinaryImageField
            label="Hero Slide Photograph"
            folder="hero"
            required
            value={draftImage}
            onChange={(next) => {
              setDraftImage(next);
              setModalError(null);
            }}
            aspectHint={`Supports portrait (2:3) through landscape (3:2 / 16:9), aspect ratio ${HERO_SLIDE_MIN_RATIO}–${HERO_SLIDE_MAX_RATIO}.`}
          />

          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={closeModal}>
              Cancel
            </Button>
            <Button type="button" onClick={handleSaveSlide}>
              {modalMode === 'edit' ? 'Update Slide' : 'Add Slide'}
            </Button>
          </div>
        </div>
      </ModalDialog>
    </fieldset>
  );
}
