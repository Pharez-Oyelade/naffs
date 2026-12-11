'use client';

import { ArrowLeft, ArrowRight, MapPin, Quote, X } from 'lucide-react';
import Image from 'next/image';
import { useEffect, useId, useRef, useState } from 'react';
import {
  PLACEHOLDER_COMMUNITY_STORIES,
  STORY_CATEGORIES,
  type PublicStoryItem,
  type StoryCategoryId,
} from '@/lib/storiesCatalog';

export function StoriesSection({
  stories = PLACEHOLDER_COMMUNITY_STORIES,
}: {
  stories?: readonly PublicStoryItem[];
}) {
  const headingId = useId();
  const dialogTitleId = useId();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const dialogScrollRef = useRef<HTMLDivElement>(null);

  const [activeCategory, setActiveCategory] = useState<'all' | StoryCategoryId>('all');
  const [openStoryId, setOpenStoryId] = useState<string | null>(null);

  const filteredStories =
    activeCategory === 'all' ? stories : stories.filter((s) => s.category === activeCategory);

  const openStoryIndex = openStoryId ? stories.findIndex((s) => s.id === openStoryId) : -1;
  const openStory: PublicStoryItem | null = openStoryIndex >= 0 ? stories[openStoryIndex] : null;
  const hasPlaceholders = stories.some((s) => s.isPlaceholder);

  // Sync React open state with native <dialog>.showModal() top-layer lifecycle
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (openStory && !dialog.open) {
      dialog.showModal();
    } else if (!openStory && dialog.open) {
      dialog.close();
    }

    if (openStory && dialogScrollRef.current) {
      dialogScrollRef.current.scrollTop = 0;
    }
  }, [openStory]);

  // Mandatory light-dismiss backdrop fallback for Safari / browsers lacking <dialog closedby="any">
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (typeof HTMLDialogElement !== 'undefined' && 'closedBy' in HTMLDialogElement.prototype) {
      return;
    }

    const handleBackdropClick = (event: MouseEvent) => {
      if (event.target !== dialog) return;
      const rect = dialog.getBoundingClientRect();
      const clickedInside =
        rect.top <= event.clientY &&
        event.clientY <= rect.top + rect.height &&
        rect.left <= event.clientX &&
        event.clientX <= rect.left + rect.width;

      if (!clickedInside) {
        dialog.close();
      }
    };

    dialog.addEventListener('click', handleBackdropClick);
    return () => dialog.removeEventListener('click', handleBackdropClick);
  }, []);

  function navigateDialogStory(delta: -1 | 1) {
    if (openStoryIndex < 0 || stories.length === 0) return;
    const nextIdx = (openStoryIndex + delta + stories.length) % stories.length;
    setOpenStoryId(stories[nextIdx].id);
  }

  return (
    <section
      id="stories"
      aria-labelledby={headingId}
      className="relative w-full scroll-mt-24 bg-[var(--surface-ivory)] py-16 sm:py-20 lg:py-24"
    >
      <div className="mx-auto max-w-7xl px-4 sm:px-5">
        {/* Editorial Header + Single-Row Category Filter Strip */}
        <div className="max-w-2xl">
          <p className="text-xs font-bold uppercase tracking-[0.2em] text-[var(--brand-amber)]">
            Stories &amp; Voices
          </p>
          <h2
            id={headingId}
            className="mt-2.5 font-serif text-3xl font-semibold tracking-tight text-[var(--brand-navy)] sm:text-4xl lg:text-[2.65rem] lg:leading-[1.1]"
          >
            Lives shaped across campuses.
          </h2>
          <p className="mt-3 text-base leading-relaxed text-[var(--text-secondary)]">
            Testimonies, campus journeys, leadership lessons, and alumni impact from Foursquare
            students across Nigeria.
          </p>
        </div>

        {/* Interactive Story Stream Filters */}
        <div
          role="group"
          aria-label="Filter stories by category"
          className="stories-filter-strip mt-6 flex gap-2 overflow-x-auto pb-1 sm:flex-wrap sm:overflow-visible sm:pb-0"
        >
          {STORY_CATEGORIES.map((cat) => {
            const isSelected = activeCategory === cat.id;
            return (
              <button
                key={cat.id}
                type="button"
                aria-pressed={isSelected}
                onClick={() => setActiveCategory(cat.id)}
                className={`inline-flex min-h-10 shrink-0 touch-manipulation items-center rounded-full border px-4 py-2 text-xs font-semibold transition-colors ${
                  isSelected
                    ? 'border-[var(--brand-navy)] bg-[var(--brand-navy)] text-white shadow-2xs'
                    : 'border-[var(--border-subtle)] bg-white text-[var(--text-secondary)] hover:border-[var(--brand-navy)]/35 hover:text-[var(--brand-navy)]'
                }`}
              >
                {cat.label}
              </button>
            );
          })}
        </div>

        {/* Editorial Bento Story Collage (All Stories) or Focused Spotlight (Filtered Category) */}
        {activeCategory === 'all' ? (
          <div className="mt-9 grid grid-cols-1 gap-5 sm:mt-10 lg:grid-cols-12 lg:gap-6">
            {filteredStories.map((story) => {
              // 1. Lead Photographic Gathering Highlight (7 cols on Row 1)
              if (story.layoutVariant === 'lead-photo' && story.image) {
                return (
                  <article
                    key={story.id}
                    className="story-card group relative flex flex-col overflow-hidden rounded-[1.5rem] border border-[var(--brand-navy)]/12 bg-[var(--brand-navy-deep)] shadow-[0_24px_56px_-26px_rgba(54,7,12,0.45)] sm:min-h-[450px] sm:justify-end sm:rounded-[1.75rem] lg:col-span-7"
                  >
                    <span className="absolute left-5 top-5 z-20 inline-flex rounded-full bg-[var(--brand-amber-bright)] px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-[var(--brand-navy-deep)] shadow-sm sm:left-7 sm:top-6">
                      {story.categoryLabel}
                    </span>

                    <div className="relative aspect-[16/11] w-full overflow-hidden sm:absolute sm:inset-0 sm:aspect-auto sm:h-full">
                      <Image
                        src={story.image.src}
                        alt={story.image.alt}
                        fill
                        sizes="(max-width: 1023px) 100vw, 58vw"
                        style={{ objectPosition: story.image.objectPosition }}
                        className="story-card-img h-full w-full object-cover"
                      />
                      <div
                        aria-hidden="true"
                        className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[var(--brand-navy-deep)] via-[var(--brand-navy-deep)]/65 via-25% to-transparent sm:via-[var(--brand-navy-deep)]/82 sm:via-42%"
                      />
                    </div>

                    <div className="relative z-10 -mt-6 px-6 pb-6 pt-2 sm:mt-0 sm:p-8 sm:pt-56">
                      <h3 className="max-w-xl font-serif text-2xl font-semibold leading-snug text-white sm:text-[1.85rem]">
                        “{story.quote}”
                      </h3>

                      <p className="mt-2.5 max-w-xl text-sm leading-relaxed text-stone-200/90">
                        {story.summary}
                      </p>

                      <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-white/15 pt-4">
                        <div className="text-xs text-stone-200/90">
                          <p className="font-semibold text-white">{story.storyteller}</p>
                          <p className="mt-0.5 flex items-center gap-1 text-stone-300">
                            <MapPin
                              className="h-3 w-3 text-[var(--brand-amber-light)]"
                              aria-hidden="true"
                            />
                            <span>
                              {story.campus} · {story.state}
                            </span>
                          </p>
                        </div>

                        <button
                          type="button"
                          onClick={() => setOpenStoryId(story.id)}
                          className="inline-flex min-h-10 items-center gap-1.5 rounded-full border border-white/25 bg-white/10 px-4 py-2 text-xs font-semibold text-white backdrop-blur-xs transition-colors hover:border-[var(--brand-amber-light)] hover:bg-white/20"
                        >
                          <span>Read Story</span>
                          <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      </div>
                    </div>
                  </article>
                );
              }

              // 2. Crisp Light Editorial Pull-Quote Testimony Card (5 cols on Row 1)
              if (story.layoutVariant === 'light-quote') {
                return (
                  <article
                    key={story.id}
                    className="flex flex-col justify-between rounded-[1.5rem] border border-[var(--border-subtle)] bg-white p-6 shadow-[0_14px_38px_-24px_rgba(54,7,12,0.18)] sm:rounded-[1.75rem] sm:p-8 lg:col-span-5"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-3">
                        <span className="rounded-full border border-[var(--brand-amber)]/25 bg-[#fdf6e9] px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-[var(--brand-amber)]">
                          {story.categoryLabel}
                        </span>
                        <Quote
                          className="h-7 w-7 text-[var(--brand-amber-bright)]/55"
                          aria-hidden="true"
                        />
                      </div>

                      <blockquote className="mt-6">
                        <p className="font-serif text-2xl font-semibold leading-snug tracking-tight text-[var(--brand-navy)] sm:text-[1.65rem]">
                          “{story.quote}”
                        </p>
                      </blockquote>

                      <p className="mt-4 text-sm leading-relaxed text-[var(--text-secondary)]">
                        {story.summary}
                      </p>
                    </div>

                    <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border-subtle)] pt-4">
                      <div className="text-xs">
                        <p className="font-semibold text-[var(--brand-navy)]">
                          {story.storyteller}
                        </p>
                        <p className="mt-0.5 text-[var(--text-secondary)]">
                          {story.campus} · {story.state}
                        </p>
                      </div>

                      <button
                        type="button"
                        onClick={() => setOpenStoryId(story.id)}
                        className="inline-flex min-h-10 items-center gap-1.5 rounded-full bg-[var(--surface-muted)] px-4 py-2 text-xs font-semibold text-[var(--brand-navy)] transition-colors hover:bg-[var(--brand-navy)] hover:text-white"
                      >
                        <span>Read Testimony</span>
                        <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  </article>
                );
              }

              // 3. Rich Deep Crest Oxblood Leadership Reflection Card (4 cols on Row 2)
              if (story.layoutVariant === 'oxblood-quote') {
                return (
                  <article
                    key={story.id}
                    className="flex flex-col justify-between rounded-[1.5rem] border border-[var(--brand-navy)] bg-[var(--brand-navy)] p-6 text-white shadow-[0_20px_48px_-24px_rgba(54,7,12,0.45)] sm:rounded-[1.75rem] sm:p-7 lg:col-span-4"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="rounded-full border border-[var(--brand-amber-light)]/35 bg-white/8 px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-[var(--brand-amber-light)]">
                          {story.categoryLabel}
                        </span>
                        <Quote
                          className="h-6 w-6 text-[var(--brand-amber-light)]/45"
                          aria-hidden="true"
                        />
                      </div>

                      <blockquote className="mt-5">
                        <p className="font-serif text-xl font-semibold leading-snug text-white sm:text-[1.4rem]">
                          “{story.quote}”
                        </p>
                      </blockquote>

                      <p className="mt-3.5 text-sm leading-relaxed text-stone-200/85">
                        {story.summary}
                      </p>
                    </div>

                    <div className="mt-6 flex flex-wrap items-end justify-between gap-3 border-t border-white/14 pt-4">
                      <div className="text-xs">
                        <p className="font-semibold text-white">{story.storyteller}</p>
                        <p className="mt-0.5 text-stone-300">
                          {story.campus} · {story.state}
                        </p>
                      </div>

                      <button
                        type="button"
                        onClick={() => setOpenStoryId(story.id)}
                        className="inline-flex min-h-9 items-center gap-1.5 text-xs font-semibold text-[var(--brand-amber-light)] transition-colors hover:text-white"
                      >
                        <span>Read Story</span>
                        <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  </article>
                );
              }

              // 4. Photographic Campus Life & Alumni Impact Cards (4 cols each on Row 2)
              return (
                <article
                  key={story.id}
                  className="story-card group flex flex-col overflow-hidden rounded-[1.5rem] border border-[var(--border-subtle)] bg-white shadow-[0_14px_38px_-24px_rgba(54,7,12,0.18)] sm:rounded-[1.75rem] lg:col-span-4"
                >
                  {story.image ? (
                    <div className="relative aspect-[16/10] w-full overflow-hidden bg-[var(--surface-muted)]">
                      <Image
                        src={story.image.src}
                        alt={story.image.alt}
                        fill
                        sizes="(max-width: 1023px) 100vw, 33vw"
                        style={{ objectPosition: story.image.objectPosition }}
                        className="story-card-img object-cover"
                      />
                      <span className="absolute left-3.5 top-3.5 rounded-full border border-white/25 bg-[var(--brand-navy-deep)]/70 px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-[var(--brand-amber-light)] backdrop-blur-xs">
                        {story.categoryLabel}
                      </span>
                    </div>
                  ) : null}

                  <div className="flex flex-1 flex-col justify-between p-5 sm:p-6">
                    <div>
                      <h3 className="font-serif text-lg font-semibold leading-snug text-[var(--brand-navy)] sm:text-xl">
                        “{story.quote}”
                      </h3>
                      <p className="mt-2.5 text-sm leading-relaxed text-[var(--text-secondary)]">
                        {story.summary}
                      </p>
                    </div>

                    <div className="mt-5 flex flex-wrap items-end justify-between gap-2 border-t border-[var(--border-subtle)] pt-3.5">
                      <div className="text-xs">
                        <p className="font-semibold text-[var(--brand-navy)]">
                          {story.storyteller}
                        </p>
                        <p className="mt-0.5 text-[var(--text-secondary)]">
                          {story.campus} · {story.state}
                        </p>
                      </div>

                      <button
                        type="button"
                        onClick={() => setOpenStoryId(story.id)}
                        className="inline-flex min-h-9 items-center gap-1 text-xs font-semibold text-[var(--brand-navy)] underline decoration-[var(--brand-amber)]/60 underline-offset-4 transition-colors hover:text-[var(--brand-amber)]"
                      >
                        <span>Read Story</span>
                        <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        ) : (
          /* Filtered Single-Category Wide Editorial Feature View */
          <div className="mt-9 space-y-5 sm:mt-10">
            {filteredStories.map((story) => (
              <article
                key={story.id}
                className="overflow-hidden rounded-[1.5rem] border border-[var(--border-subtle)] bg-white shadow-[0_14px_38px_-24px_rgba(54,7,12,0.18)] sm:rounded-[1.75rem]"
              >
                <div className="grid grid-cols-1 lg:grid-cols-12">
                  {story.image ? (
                    <div className="relative aspect-[16/10] w-full overflow-hidden bg-[var(--surface-muted)] lg:col-span-5 lg:aspect-auto lg:min-h-[320px]">
                      <Image
                        src={story.image.src}
                        alt={story.image.alt}
                        fill
                        sizes="(max-width: 1023px) 100vw, 42vw"
                        style={{ objectPosition: story.image.objectPosition }}
                        className="object-cover"
                      />
                    </div>
                  ) : null}

                  <div
                    className={`flex flex-col justify-between p-6 sm:p-8 lg:p-10 ${
                      story.image ? 'lg:col-span-7' : 'lg:col-span-12'
                    }`}
                  >
                    <div>
                      <span className="inline-flex rounded-full border border-[var(--brand-amber)]/25 bg-[#fdf6e9] px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-[var(--brand-amber)]">
                        {story.categoryLabel}
                      </span>
                      <h3 className="mt-4 font-serif text-2xl font-semibold leading-snug text-[var(--brand-navy)] sm:text-3xl">
                        “{story.quote}”
                      </h3>
                      <p className="mt-3 max-w-2xl text-base leading-relaxed text-[var(--text-secondary)]">
                        {story.body[0]}
                      </p>
                    </div>

                    <div className="mt-6 flex flex-wrap items-center justify-between gap-4 border-t border-[var(--border-subtle)] pt-4">
                      <div className="text-xs">
                        <p className="font-semibold text-[var(--brand-navy)]">
                          {story.storyteller}
                        </p>
                        <p className="mt-0.5 text-[var(--text-secondary)]">
                          {story.campus} · {story.state}
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-2.5">
                        <button
                          type="button"
                          onClick={() => setActiveCategory('all')}
                          className="inline-flex min-h-10 items-center rounded-full border border-[var(--border-subtle)] bg-[#fbf8f3] px-4 py-2 text-xs font-semibold text-[var(--text-secondary)] transition-colors hover:border-[var(--brand-navy)]/30 hover:text-[var(--brand-navy)]"
                        >
                          Show All Stories
                        </button>
                        <button
                          type="button"
                          onClick={() => setOpenStoryId(story.id)}
                          className="inline-flex min-h-10 items-center gap-1.5 rounded-full bg-[var(--brand-navy)] px-5 py-2 text-xs font-semibold text-white transition-colors hover:bg-[var(--brand-navy-soft)]"
                        >
                          <span>Read Full Story</span>
                          <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}

        {/* {hasPlaceholders ? (
          <p className="mt-6 text-xs text-[var(--text-secondary)]">
            Preview stories — verified testimonies, campus highlights, and alumni journeys will be
            published directly from chapters across Nigeria.
          </p>
        ) : null} */}
      </div>

      {/* Native Top-Layer Story Reader Dialog (closedby="any" + Safari backdrop fallback) */}
      <dialog
        ref={dialogRef}
        {...({ closedby: 'any' } as Record<string, unknown>)}
        aria-labelledby={dialogTitleId}
        onClose={() => setOpenStoryId(null)}
        className="story-reader-dialog m-auto max-h-[86svh] w-[min(94vw,42rem)] overflow-hidden rounded-[1.5rem] border border-[var(--border-subtle)] bg-[var(--surface-ivory)] p-0 text-[var(--text-primary)] shadow-2xl"
      >
        {openStory ? (
          <div
            ref={dialogScrollRef}
            className="story-reader-scroll relative max-h-[86svh] overflow-y-auto overscroll-contain"
          >
            {openStory.image ? (
              <>
                {/* Floating sticky close button remains reachable as the story sheet scrolls over the photo */}
                <div className="pointer-events-none sticky top-0 z-30 flex h-0 justify-end">
                  <button
                    type="button"
                    onClick={() => dialogRef.current?.close()}
                    aria-label="Close story reader"
                    className="pointer-events-auto mr-4 mt-4 inline-flex h-10 w-10 items-center justify-center rounded-full border border-white/25 bg-[var(--brand-navy-deep)]/75 text-white shadow-md backdrop-blur-md transition-colors hover:bg-[var(--brand-navy)]"
                  >
                    <X className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>

                {/* Sticky pinned photograph — stays anchored while the story sheet glides smoothly over it */}
                <div className="story-reader-hero sticky top-0 z-0 h-[clamp(240px,38svh,340px)] w-full overflow-hidden bg-[var(--brand-navy-deep)]">
                  <Image
                    src={openStory.image.src}
                    alt={openStory.image.alt}
                    fill
                    sizes="(max-width: 768px) 94vw, 672px"
                    style={{ objectPosition: openStory.image.objectPosition }}
                    className="story-reader-hero-img h-full w-full object-cover"
                  />
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[var(--brand-navy-deep)]/65 via-transparent to-black/20"
                  />
                </div>
              </>
            ) : null}

            {/* Rising editorial story sheet */}
            <div
              className={
                openStory.image
                  ? 'story-reader-sheet relative z-10 -mt-7 rounded-t-[1.75rem] border-t border-[var(--border-subtle)]/70 bg-[var(--surface-ivory)] px-6 pb-7 pt-5 shadow-[0_-18px_42px_-12px_rgba(34,3,7,0.34)] sm:px-8 sm:pb-8 sm:pt-6'
                  : 'p-6 sm:p-8'
              }
            >
              {openStory.image ? (
                <div
                  aria-hidden="true"
                  className="mx-auto mb-5 h-1 w-10 rounded-full bg-[#d3c1b0]"
                />
              ) : null}

              <div className="flex items-start justify-between gap-4">
                <span className="inline-flex rounded-full border border-[var(--brand-amber)]/30 bg-[#fdf6e9] px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-[var(--brand-amber)]">
                  {openStory.categoryLabel}
                </span>

                {!openStory.image ? (
                  <button
                    type="button"
                    onClick={() => dialogRef.current?.close()}
                    aria-label="Close story reader"
                    className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-[var(--border-subtle)] bg-white text-[var(--brand-navy)] transition-colors hover:bg-[var(--surface-muted)]"
                  >
                    <X className="h-4 w-4" aria-hidden="true" />
                  </button>
                ) : null}
              </div>

              <h3
                id={dialogTitleId}
                className="mt-4 pr-10 font-serif text-2xl font-semibold leading-snug text-[var(--brand-navy)] sm:text-[1.75rem]"
              >
                “{openStory.quote}”
              </h3>

              <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-medium text-[var(--text-secondary)]">
                <span className="font-semibold text-[var(--brand-navy)]">
                  {openStory.storyteller}
                </span>
                <span aria-hidden="true">·</span>
                <span>
                  {openStory.campus}, {openStory.state}
                </span>
              </div>

              <div className="mt-6 space-y-4 border-t border-[var(--border-subtle)] pt-5 text-sm leading-relaxed text-[var(--text-secondary)] sm:text-base">
                {openStory.body.map((paragraph, idx) => (
                  <p key={`${openStory.id}-p-${idx}`}>{paragraph}</p>
                ))}
              </div>

              <div className="mt-7 flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border-subtle)] pt-5">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => navigateDialogStory(-1)}
                    className="inline-flex min-h-10 items-center gap-1.5 rounded-full border border-[var(--border-subtle)] bg-white px-4 py-2 text-xs font-semibold text-[var(--brand-navy)] transition-colors hover:border-[var(--brand-navy)]/35"
                  >
                    <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Previous</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => navigateDialogStory(1)}
                    className="inline-flex min-h-10 items-center gap-1.5 rounded-full border border-[var(--border-subtle)] bg-white px-4 py-2 text-xs font-semibold text-[var(--brand-navy)] transition-colors hover:border-[var(--brand-navy)]/35"
                  >
                    <span>Next Story</span>
                    <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => dialogRef.current?.close()}
                  className="inline-flex min-h-10 items-center rounded-full bg-[var(--brand-navy)] px-5 py-2 text-xs font-semibold text-white transition-colors hover:bg-[var(--brand-navy-soft)]"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        ) : null}
      </dialog>
    </section>
  );
}
