'use client';

import { ChevronDown } from 'lucide-react';
import { useId, useState } from 'react';
import { cn } from '@/lib/utils';

export function FaqAccordion({
  heading,
  items,
}: {
  heading: string;
  items: Array<{ question: string; answer: string }>;
}) {
  const baseId = useId();
  const [openIndex, setOpenIndex] = useState<number | null>(0);

  return (
    <section aria-labelledby={`${baseId}-heading`} className="space-y-4">
      <h2 id={`${baseId}-heading`} className="text-2xl font-bold text-[var(--brand-navy)]">
        {heading}
      </h2>
      <div className="divide-y divide-[var(--border-subtle)] rounded-xl border border-[var(--border-subtle)] bg-white">
        {items.map((item, idx) => {
          const isOpen = openIndex === idx;
          const panelId = `${baseId}-panel-${idx}`;
          return (
            <div key={`${item.question}-${idx}`} className="p-4 sm:p-5">
              {/* Heading wraps native button instead of heading inside <summary> per accessibility guidance */}
              <h3>
                <button
                  type="button"
                  aria-expanded={isOpen}
                  aria-controls={panelId}
                  onClick={() => setOpenIndex(isOpen ? null : idx)}
                  className="flex min-h-11 w-full items-center justify-between gap-4 text-left text-base font-bold text-[var(--brand-navy)]"
                >
                  <span>{item.question}</span>
                  <ChevronDown
                    className={cn(
                      'h-5 w-5 shrink-0 transition-transform',
                      isOpen && 'rotate-180',
                    )}
                    aria-hidden="true"
                  />
                </button>
              </h3>
              <div id={panelId} hidden={!isOpen} className="pt-3 text-sm leading-6 text-[var(--text-secondary)]">
                {item.answer}
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
