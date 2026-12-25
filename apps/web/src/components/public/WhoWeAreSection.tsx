'use client';

import { ArrowRight } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react';
import { NAFFS_ABOUT_CONTENT } from '@/lib/aboutContent';

export interface WhoWeAreTabItem {
  id: 'identity' | 'vision' | 'mission';
  label: string;
  lead: string;
  body?: string;
  orderedPoints?: ReadonlyArray<{
    number: string;
    title: string;
    detail: string;
  }>;
  highlights?: ReadonlyArray<{
    title: string;
    detail: string;
  }>;
}

const DEFAULT_WHO_WE_ARE_TABS: WhoWeAreTabItem[] = [
  {
    id: 'identity',
    label: 'Identity',
    lead: 'The National Fellowship of Foursquare Students',
    body: NAFFS_ABOUT_CONTENT.whoWeAreSummary,
    highlights: [
      {
        title: `Established ${NAFFS_ABOUT_CONTENT.establishedYear}`,
        detail: 'Coordinating Foursquare Students’ Fellowships nationwide and holding Congress annually.',
      },
      {
        title: 'Corporate Slogan / Motto',
        detail: NAFFS_ABOUT_CONTENT.motto.statement,
      },
    ],
  },
  {
    id: 'vision',
    label: 'Vision',
    lead: NAFFS_ABOUT_CONTENT.vision.heading,
    body: NAFFS_ABOUT_CONTENT.vision.statement,
    highlights: [
      {
        title: 'Spiritually Vibrant',
        detail: 'Raising totally committed, Christ-like youths to build the future of the church today.',
      },
      {
        title: 'Academically Sound',
        detail: 'Thorough-bred students across post-secondary and tertiary institutions in Nigeria.',
      },
    ],
  },
  {
    id: 'mission',
    label: 'Mission',
    lead: NAFFS_ABOUT_CONTENT.mission.heading,
    body: NAFFS_ABOUT_CONTENT.mission.intro,
    orderedPoints: NAFFS_ABOUT_CONTENT.mission.pillars.map((pillar) => ({
      number: pillar.number,
      title: pillar.title,
      detail: pillar.statement,
    })),
  },
];

export function WhoWeAreSection({ tabs = DEFAULT_WHO_WE_ARE_TABS }: { tabs?: WhoWeAreTabItem[] }) {
  const uid = useId();
  const [activeIndex, setActiveIndex] = useState(0);
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const panelRefs = useRef<Array<HTMLDivElement | null>>([]);

  // Sync hidden="until-found" on inactive panels and listen for native Find-in-Page `beforematch`
  useEffect(() => {
    const cleanups: Array<() => void> = [];

    panelRefs.current.forEach((panel, idx) => {
      if (!panel) return;
      const isSelected = idx === activeIndex;
      if (isSelected) {
        panel.removeAttribute('hidden');
      } else {
        panel.setAttribute('hidden', 'until-found');
      }

      const handleBeforeMatch = () => {
        setActiveIndex(idx);
        tabRefs.current[idx]?.scrollIntoView({
          block: 'nearest',
          inline: 'nearest',
        });
      };

      panel.addEventListener('beforematch', handleBeforeMatch);
      cleanups.push(() => panel.removeEventListener('beforematch', handleBeforeMatch));
    });

    return () => {
      cleanups.forEach((fn) => fn());
    };
  }, [activeIndex, tabs.length]);

  function selectTab(nextIndex: number, moveFocus: boolean) {
    const bounded = (nextIndex + tabs.length) % tabs.length;
    setActiveIndex(bounded);
    const targetBtn = tabRefs.current[bounded];
    if (targetBtn) {
      if (moveFocus) {
        targetBtn.focus();
      }
      targetBtn.scrollIntoView({
        block: 'nearest',
        inline: 'nearest',
      });
    }
  }

  function handleTabKeyDown(event: KeyboardEvent<HTMLButtonElement>, idx: number) {
    switch (event.key) {
      case 'ArrowRight':
        event.preventDefault();
        selectTab(idx + 1, true);
        break;
      case 'ArrowLeft':
        event.preventDefault();
        selectTab(idx - 1, true);
        break;
      case 'Home':
        event.preventDefault();
        selectTab(0, true);
        break;
      case 'End':
        event.preventDefault();
        selectTab(tabs.length - 1, true);
        break;
      default:
        break;
    }
  }

  return (
    <section
      id="who-we-are"
      aria-labelledby="who-we-are-heading"
      className="relative w-full bg-[var(--surface-ivory)] py-16 sm:py-20 lg:py-24"
    >
      <div className="mx-auto max-w-7xl px-4 sm:px-5">
        <div className="grid gap-8 lg:grid-cols-12 lg:gap-x-12 lg:gap-y-6">
          {/* Intro header (left column on desktop, top on mobile) */}
          <div className="lg:col-span-5 lg:col-start-1 lg:row-start-1">
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[var(--brand-amber)]">
              Who We Are
            </p>
            <h2
              id="who-we-are-heading"
              className="mt-3 font-serif text-[clamp(1.65rem,1.15rem+1.4vw,2.25rem)] font-semibold leading-[1.18] tracking-[-0.02em] text-[var(--brand-navy)] text-balance"
            >
              “For the perfecting of the saints, the work of the ministry, and the edifying of the
              body of Christ.”
            </h2>
            <p className="mt-4 max-w-md text-sm leading-relaxed text-[var(--text-secondary)] text-pretty sm:text-base">
              The national umbrella body coordinating Foursquare Students’ Fellowships across
              post-secondary and tertiary institutions in Nigeria since 1994.
            </p>
            <p className="mt-4 inline-flex items-center gap-2 border-l-2 border-[var(--brand-amber-bright)] pl-3 text-xs font-semibold tracking-wide text-[var(--brand-navy)] sm:text-sm">
              <span className="uppercase tracking-[0.12em] text-[var(--brand-amber)]">Motto:</span>
              <span>{NAFFS_ABOUT_CONTENT.motto.statement}</span>
            </p>
          </div>

          {/* Compact tabbed editorial card (right column on desktop, middle on mobile) */}
          <div className="overflow-hidden rounded-[1.5rem] border border-[var(--brand-navy)]/12 bg-white shadow-[0_22px_52px_-30px_rgb(var(--brand-shadow-rgb)/0.22)] lg:col-span-7 lg:col-start-6 lg:row-span-2 lg:row-start-1">
            {/* Single-row accessible tablist */}
            <div
              role="tablist"
              aria-label="About NaFFS: Identity, Vision, and Mission"
              className="who-tablist flex overflow-x-auto border-b border-slate-200/90 px-4 sm:px-7"
            >
              {tabs.map((tab, idx) => {
                const isSelected = idx === activeIndex;
                const tabId = `${uid}-tab-${tab.id}`;
                return (
                  <button
                    key={tab.id}
                    ref={(el) => {
                      tabRefs.current[idx] = el;
                    }}
                    id={tabId}
                    type="button"
                    role="tab"
                    aria-selected={isSelected}
                    tabIndex={isSelected ? 0 : -1}
                    onClick={() => selectTab(idx, false)}
                    onKeyDown={(e) => handleTabKeyDown(e, idx)}
                    className="who-tab relative flex-none cursor-pointer whitespace-nowrap px-4 py-4 text-sm font-semibold text-[var(--text-secondary)] transition-colors duration-150 hover:text-[var(--brand-navy)] sm:px-5"
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>

            {/* Shared single grid cell so hidden="until-found" panels never add gap or empty strips */}
            <div className="who-panels-grid grid">
              {tabs.map((tab, idx) => {
                const isSelected = idx === activeIndex;
                const tabId = `${uid}-tab-${tab.id}`;
                return (
                  <div
                    key={tab.id}
                    ref={(el) => {
                      panelRefs.current[idx] = el;
                    }}
                    role="tabpanel"
                    aria-labelledby={tabId}
                    tabIndex={isSelected ? 0 : undefined}
                    hidden={isSelected ? undefined : ('until-found' as unknown as boolean)}
                    className="who-tabpanel col-start-1 row-start-1"
                  >
                    {/* Padding lives strictly on inner wrapper (never directly on hidden="until-found" panel) */}
                    <div className="space-y-5 p-6 sm:p-8">
                      <div>
                        <h3 className="font-serif text-xl font-semibold leading-snug tracking-[-0.015em] text-[var(--brand-navy)] sm:text-2xl">
                          {tab.lead}
                        </h3>
                        {tab.body ? (
                          <p className="mt-3 text-sm leading-relaxed text-[var(--text-secondary)] text-pretty sm:text-[15px]">
                            {tab.body}
                          </p>
                        ) : null}
                      </div>

                      {tab.orderedPoints && tab.orderedPoints.length > 0 ? (
                        <ol
                          role="list"
                          className="grid gap-4 border-t border-slate-100 pt-5 sm:grid-cols-2"
                        >
                          {tab.orderedPoints.map((point) => (
                            <li key={point.number} className="space-y-1">
                              <p className="flex items-center gap-2 text-xs font-bold tracking-wide text-[var(--brand-navy)]">
                                <span className="font-mono text-[11px] font-semibold text-[var(--brand-amber)]">
                                  {point.number}
                                </span>
                                <span>{point.title}</span>
                              </p>
                              <p className="text-xs leading-relaxed text-[var(--text-secondary)] text-pretty sm:text-[13px]">
                                {point.detail}
                              </p>
                            </li>
                          ))}
                        </ol>
                      ) : null}

                      {tab.highlights && tab.highlights.length > 0 ? (
                        <dl className="grid gap-4 border-t border-slate-100 pt-5 sm:grid-cols-2">
                          {tab.highlights.map((item) => (
                            <div key={item.title}>
                              <dt className="text-xs font-bold tracking-wide text-[var(--brand-navy)]">
                                {item.title}
                              </dt>
                              <dd className="mt-1 text-xs leading-relaxed text-[var(--text-secondary)] text-pretty sm:text-[13px]">
                                {item.detail}
                              </dd>
                            </div>
                          ))}
                        </dl>
                      ) : null}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Single Learn More CTA: sits cleanly under intro on desktop, and after the panel on mobile */}
          <div className="lg:col-span-5 lg:col-start-1 lg:row-start-2 lg:self-end">
            <Link
              href="/about"
              className="naffs-interactive-btn group inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-[var(--brand-navy)] px-6 py-3 text-sm font-semibold text-white hover:bg-[var(--brand-navy-soft)] sm:w-auto"
            >
              <span>Learn More About NaFFS</span>
              <ArrowRight
                className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-0.5"
                aria-hidden="true"
              />
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}
