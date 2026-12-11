'use client';

import { ArrowRight } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react';

export interface WhoWeAreTabItem {
  id: 'identity' | 'mission' | 'vision-values';
  label: string;
  lead: string;
  body?: string;
  highlights: Array<{
    title: string;
    detail: string;
  }>;
}

const DEFAULT_WHO_WE_ARE_TABS: WhoWeAreTabItem[] = [
  {
    id: 'identity',
    label: 'Identity',
    lead: 'A nationwide family of Foursquare students on campus.',
    body: 'The National Fellowship of Foursquare Students (NaFFS) unites local campus chapters across Nigeria’s universities, polytechnics, and colleges, giving every student a trusted spiritual home for belonging, mentorship, and growth.',
    highlights: [
      {
        title: 'Nationwide Campus Presence',
        detail: 'Connecting student chapters across all 36 states and the FCT.',
      },
      {
        title: 'Rooted in the Foursquare Gospel',
        detail: 'Centered on Jesus Christ. Saviour, Baptizer, Healer, and Coming King.',
      },
    ],
  },
  {
    id: 'mission',
    label: 'Mission',
    lead: 'Reaching campuses, grounding believers, and raising servant leaders.',
    body: 'We exist to win students to Christ, disciple them through sound scripture and prayer, and equip them to carry their faith with integrity and excellence into the church, marketplace, and nation.',
    highlights: [
      {
        title: 'Discipleship & Fellowship',
        detail: 'Weekly Bible study, prayer gatherings, and freshers’ welcome care.',
      },
      {
        title: 'Leadership Formation',
        detail: 'Hands-on training that prepares student leaders for lifelong service.',
      },
    ],
  },
  {
    id: 'vision-values',
    label: 'Vision & Values',
    lead: 'Raising Christ-centered graduates who transform every sphere.',
    highlights: [
      {
        title: 'Word & Prayer',
        detail: 'Anchored in sound scripture and dependent on the Holy Spirit.',
      },
      {
        title: 'Authentic Family',
        detail: 'Welcoming every student into warm, accountable community.',
      },
      {
        title: 'Servant Leadership',
        detail: 'Leading with humility, stewardship, and moral courage.',
      },
      {
        title: 'Excellence & Impact',
        detail: 'Honouring God through diligent scholarship and campus service.',
      },
    ],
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
              className="mt-3 font-serif text-[clamp(1.65rem,2.65vw,2.25rem)] font-semibold leading-[1.18] tracking-[-0.02em] text-[var(--brand-navy)] text-balance"
            >
              “For the perfecting of the saints, the work of the ministry, and the edifying of the
              body of Christ.”
            </h2>
            <p className="mt-4 max-w-md text-sm leading-relaxed text-[var(--text-secondary)] sm:text-base">
              The national student arm of the Foursquare Gospel Church in Nigeria, discipling young
              believers across tertiary institutions for purposeful living and service.
            </p>
          </div>

          {/* Compact tabbed editorial card (right column on desktop, middle on mobile) */}
          <div className="overflow-hidden rounded-[1.5rem] border border-[var(--brand-navy)]/12 bg-white shadow-[0_22px_52px_-30px_rgb(var(--brand-shadow-rgb)/0.22)] lg:col-span-7 lg:col-start-6 lg:row-span-2 lg:row-start-1">
            {/* Single-row accessible tablist */}
            <div
              role="tablist"
              aria-label="About NaFFS: Identity, Mission, Vision and Values"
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
                          <p className="mt-3 text-sm leading-relaxed text-[var(--text-secondary)] sm:text-[15px]">
                            {tab.body}
                          </p>
                        ) : null}
                      </div>

                      <dl className="grid gap-4 border-t border-slate-100 pt-5 sm:grid-cols-2">
                        {tab.highlights.map((item) => (
                          <div key={item.title}>
                            <dt className="text-xs font-bold tracking-wide text-[var(--brand-navy)]">
                              {item.title}
                            </dt>
                            <dd className="mt-1 text-xs leading-relaxed text-[var(--text-secondary)] sm:text-[13px]">
                              {item.detail}
                            </dd>
                          </div>
                        ))}
                      </dl>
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
