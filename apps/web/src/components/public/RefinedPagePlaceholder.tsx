import { UserRound } from 'lucide-react';
import Image from 'next/image';

interface RefinedPagePlaceholderProps {
  eyebrow: string;
  title: string;
  description?: string;
  variant: 'about' | 'leadership';
}

export function RefinedPagePlaceholder({
  eyebrow,
  title,
  description,
  variant,
}: RefinedPagePlaceholderProps) {
  return (
    <div className="mx-auto max-w-7xl space-y-10 px-4 pb-14 pt-24 sm:px-5 sm:pb-16 sm:pt-28">
      <header className="border-b border-[var(--border-subtle)] pb-8">
        <div className="flex flex-wrap items-center gap-3">
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[var(--brand-amber)]">
            {eyebrow}
          </p>
          <span className="inline-flex items-center rounded-full border border-[var(--border-subtle)] bg-white/80 px-3 py-0.5 text-xs font-medium text-[var(--text-secondary)]">
            Coming Soon
          </span>
        </div>
        <h1
          tabIndex={-1}
          className="mt-3 text-3xl font-bold tracking-tight text-[var(--brand-navy)] sm:text-4xl"
        >
          {title}
        </h1>
        {description ? (
          <p className="mt-3 max-w-2xl text-base text-[var(--text-secondary)]">{description}</p>
        ) : null}
      </header>

      {variant === 'about' ? <AboutPlaceholderLayout /> : <LeadershipPlaceholderLayout />}
    </div>
  );
}

function AboutPlaceholderLayout() {
  return (
    <div className="space-y-10" aria-hidden="true">
      <div className="grid gap-6 rounded-2xl border border-[var(--border-subtle)] bg-white/85 p-6 shadow-xs sm:p-8 lg:grid-cols-12 lg:items-center">
        <div className="flex aspect-[4/3] items-center justify-center rounded-xl border border-[var(--border-subtle)]/70 bg-gradient-to-br from-[var(--surface-ivory)] via-[var(--surface-muted)]/60 to-white lg:col-span-5">
          <Image
            src="/naffs-logo.png"
            alt=""
            width={162}
            height={193}
            className="h-24 w-auto object-contain opacity-25 grayscale-[20%]"
          />
        </div>
        <div className="space-y-4 lg:col-span-7">
          <div className="h-3 w-28 rounded-full bg-[var(--brand-amber-bright)]/25" />
          <div className="h-7 w-3/4 rounded-lg bg-[var(--surface-muted)]" />
          <div className="space-y-2.5 pt-2">
            <div className="h-3.5 w-full rounded-full bg-[var(--surface-muted)]/85" />
            <div className="h-3.5 w-11/12 rounded-full bg-[var(--surface-muted)]/85" />
            <div className="h-3.5 w-4/5 rounded-full bg-[var(--surface-muted)]/85" />
            <div className="h-3.5 w-2/3 rounded-full bg-[var(--surface-muted)]/70" />
          </div>
        </div>
      </div>

      <div className="grid gap-5 sm:grid-cols-3">
        {[0, 1, 2].map((idx) => (
          <div
            key={idx}
            className="rounded-xl border border-[var(--border-subtle)] bg-white/80 p-6 shadow-xs"
          >
            <div className="h-5 w-16 rounded-full bg-[var(--surface-muted)]" />
            <div className="mt-4 h-5 w-2/3 rounded-md bg-[var(--surface-muted)]" />
            <div className="mt-3 space-y-2">
              <div className="h-3 w-full rounded-full bg-[var(--surface-muted)]/80" />
              <div className="h-3 w-5/6 rounded-full bg-[var(--surface-muted)]/70" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function LeadershipPlaceholderLayout() {
  return (
    <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3" aria-hidden="true">
      {[0, 1, 2, 3, 4, 5].map((idx) => (
        <div
          key={idx}
          className="rounded-xl border border-[var(--border-subtle)] bg-white/85 p-5 shadow-xs"
        >
          <div className="flex aspect-[4/3] items-center justify-center rounded-lg border border-[var(--border-subtle)]/70 bg-gradient-to-b from-[var(--surface-ivory)] to-[var(--surface-muted)]/75">
            <UserRound className="h-12 w-12 text-[var(--brand-navy)]/18" strokeWidth={1.5} />
          </div>
          <div className="mt-4 space-y-2.5">
            <div className="h-5 w-3/5 rounded-md bg-[var(--surface-muted)]" />
            <div className="h-3.5 w-2/5 rounded-full bg-[var(--brand-amber-bright)]/25" />
            <div className="space-y-1.5 pt-2">
              <div className="h-3 w-full rounded-full bg-[var(--surface-muted)]/80" />
              <div className="h-3 w-4/5 rounded-full bg-[var(--surface-muted)]/70" />
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}
