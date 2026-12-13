'use client';

import { Menu } from 'lucide-react';
import Image from 'next/image';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useId, useLayoutEffect, useRef, useSyncExternalStore } from 'react';
import type { SiteSettingsInput } from '@naffs/shared';

function NaFFSEmblem() {
  return (
    <Image
      src="/naffs-logo.png"
      alt=""
      width={162}
      height={193}
      priority
      className="brand-emblem relative z-10 h-8 w-auto shrink-0 object-contain drop-shadow-[0_2px_6px_rgba(54,7,12,0.18)] sm:h-9"
    />
  );
}

type HeaderScrollMode = 'top' | 'scrolled-expanded' | 'scrolled-compact';

const SCROLL_PILL_THRESHOLD = 24;
const BRAND_COMPACT_THRESHOLD = 260;
const DIRECTION_DEADBAND = 24;

let currentScrollMode: HeaderScrollMode = 'top';
let scrollAnchorY = 0;
let scrollListenersCount = 0;
const scrollSubscribers = new Set<() => void>();

function evaluateScrollMode(): HeaderScrollMode {
  if (typeof window === 'undefined') return 'top';
  const y = Math.max(0, window.scrollY);

  if (y <= SCROLL_PILL_THRESHOLD) {
    scrollAnchorY = y;
    return 'top';
  }

  if (y <= BRAND_COMPACT_THRESHOLD) {
    scrollAnchorY = y;
    return 'scrolled-expanded';
  }

  if (currentScrollMode === 'scrolled-compact') {
    if (y > scrollAnchorY) {
      scrollAnchorY = y;
      return 'scrolled-compact';
    }
    if (scrollAnchorY - y >= DIRECTION_DEADBAND) {
      scrollAnchorY = y;
      return 'scrolled-expanded';
    }
    return 'scrolled-compact';
  }

  // Currently expanded (or entering from top)
  if (y < scrollAnchorY) {
    scrollAnchorY = y;
    return 'scrolled-expanded';
  }
  if (y - scrollAnchorY >= DIRECTION_DEADBAND) {
    scrollAnchorY = y;
    return 'scrolled-compact';
  }
  return 'scrolled-expanded';
}

function handleGlobalScroll() {
  const next = evaluateScrollMode();
  if (next !== currentScrollMode) {
    currentScrollMode = next;
    scrollSubscribers.forEach((cb) => cb());
  }
}

function subscribeHeaderScrollMode(onStoreChange: () => void): () => void {
  if (typeof window === 'undefined') return () => {};
  scrollSubscribers.add(onStoreChange);
  if (scrollListenersCount === 0) {
    scrollAnchorY = Math.max(0, window.scrollY);
    currentScrollMode = evaluateScrollMode();
    window.addEventListener('scroll', handleGlobalScroll, { passive: true });
  }
  scrollListenersCount += 1;

  return () => {
    scrollSubscribers.delete(onStoreChange);
    scrollListenersCount = Math.max(0, scrollListenersCount - 1);
    if (scrollListenersCount === 0) {
      window.removeEventListener('scroll', handleGlobalScroll);
    }
  };
}

function getHeaderScrollModeSnapshot(): HeaderScrollMode {
  return currentScrollMode;
}

function isNavLinkActive(pathname: string | null, href: string): boolean {
  if (!pathname) return false;
  const cleanHref = href.split(/[?#]/)[0]?.replace(/\/+$/, '') || '/';
  const cleanPath = pathname.replace(/\/+$/, '') || '/';
  if (cleanHref === '/') return cleanPath === '/';
  return cleanPath === cleanHref || cleanPath.startsWith(`${cleanHref}/`);
}

export function SiteHeader({ settings }: { settings: SiteSettingsInput }) {
  const pathname = usePathname();
  const menuId = useId();
  const headerRef = useRef<HTMLElement>(null);
  const innerRef = useRef<HTMLDivElement>(null);
  const menuRef = useRef<HTMLUListElement>(null);
  const lastCollapsedWidthRef = useRef(0);
  const scrollMode = useSyncExternalStore(
    subscribeHeaderScrollMode,
    getHeaderScrollModeSnapshot,
    () => 'top',
  );
  const isScrolled = scrollMode !== 'top';
  const isBrandCompact = scrollMode === 'scrolled-compact';

  useLayoutEffect(() => {
    const header = headerRef.current;
    const inner = innerRef.current;
    const menu = menuRef.current;
    if (!header || !inner || !menu) return;

    function measureAndSync(forceMeasure = false) {
      if (!header || !inner || !menu) return;
      const currentlyWide = header.classList.contains('is-wide');
      const currentWidth = header.clientWidth;

      // Avoid layout thrashing by only remeasuring from collapsed when width grows
      if (!forceMeasure && !currentlyWide && currentWidth <= lastCollapsedWidthRef.current) {
        return;
      }

      const wasOpen =
        !currentlyWide &&
        menu.hasAttribute('popover') &&
        typeof menu.matches === 'function' &&
        menu.matches(':popover-open');

      header.classList.add('is-measuring');
      header.classList.remove('is-collapsed');
      header.classList.add('is-wide');
      menu.removeAttribute('popover');

      const fitsInline = inner.scrollWidth <= inner.clientWidth;

      if (fitsInline) {
        header.classList.add('is-wide');
        header.classList.remove('is-collapsed');
        menu.removeAttribute('popover');
      } else {
        header.classList.remove('is-wide');
        header.classList.add('is-collapsed');
        menu.setAttribute('popover', 'auto');
        lastCollapsedWidthRef.current = currentWidth;
        if (wasOpen && typeof menu.showPopover === 'function') {
          try {
            menu.showPopover();
          } catch {
            // Ignore if browser rejects re-open during rapid resize
          }
        }
      }

      requestAnimationFrame(() => {
        header.classList.remove('is-measuring');
      });
    }

    measureAndSync(true);

    const observer = new ResizeObserver(() => measureAndSync(false));
    observer.observe(header);
    observer.observe(menu);

    return () => observer.disconnect();
  }, [settings.navLinks]);

  const rawLinks =
    settings.navLinks.length > 0 ? settings.navLinks : [{ label: 'Home', href: '/' }];
  const withEvents = rawLinks.some((l) => l.href === '/events')
    ? rawLinks
    : [rawLinks[0], { label: 'Events', href: '/events' }, ...rawLinks.slice(1)];
  const links = withEvents.some((l) => l.href === '/fellowships')
    ? withEvents
    : [
        withEvents[0],
        withEvents[1],
        { label: 'Fellowships', href: '/fellowships' },
        ...withEvents.slice(2),
      ];

  return (
    <header
      ref={headerRef}
      data-scrolled={isScrolled ? 'true' : undefined}
      data-brand-compact={isBrandCompact ? 'true' : undefined}
      className="site-header pointer-events-none fixed inset-x-0 top-0 z-40"
    >
      <div
        ref={innerRef}
        className="header-inner mx-auto flex max-w-7xl items-center justify-between gap-6 px-4 py-3.5 sm:px-5 sm:py-4"
      >
        <Link
          href="/"
          aria-label={`${settings.shortName} — ${settings.organizationName}`}
          className="brand-link pointer-events-auto group inline-flex items-center rounded-full py-1.5 pl-3 pr-4 text-[var(--brand-navy)]"
        >
          <NaFFSEmblem />
          <span className="brand-wordmark-slot">
            <span className="brand-wordmark-clip inline-flex overflow-hidden">
              <span className="brand-wordmark-text text-lg font-extrabold tracking-tight text-[var(--brand-navy)]">
                {settings.shortName}
              </span>
            </span>
          </span>
        </Link>

        <nav className="site-nav pointer-events-auto flex items-center" aria-label="Primary">
          <button
            type="button"
            className="menu-button naffs-interactive-btn inline-flex min-h-11 items-center gap-2 rounded-full border border-[var(--brand-navy)]/15 bg-white/95 px-4 py-2 text-sm font-semibold text-[var(--brand-navy)] shadow-[0_8px_22px_-12px_rgb(var(--brand-shadow-rgb)/0.24)] backdrop-blur-md hover:border-[var(--brand-navy)]/35 hover:bg-white"
            popoverTarget={menuId}
            popoverTargetAction="toggle"
            aria-controls={menuId}
          >
            <Menu className="h-4 w-4" aria-hidden="true" />
            <span>Menu</span>
          </button>

          <ul
            ref={menuRef}
            id={menuId}
            className="site-menu space-y-1 sm:space-y-0"
            {...({ popover: 'auto' } as Record<string, string>)}
          >
            {links.map((item) => {
              const isCurrent = isNavLinkActive(pathname, item.href);
              return (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    aria-current={isCurrent ? 'page' : undefined}
                    data-active={isCurrent ? 'true' : undefined}
                    onClick={() => {
                      const menu = menuRef.current;
                      if (menu?.hasAttribute('popover') && typeof menu.hidePopover === 'function') {
                        try {
                          menu.hidePopover();
                        } catch {
                          // No-op if already closed
                        }
                      }
                    }}
                    className={`site-nav-link block rounded-full px-4 py-2 text-sm transition-colors duration-150 ${
                      isCurrent
                        ? 'bg-[var(--brand-navy)] font-semibold text-white shadow-[0_4px_12px_-6px_rgb(var(--brand-shadow-rgb)/0.45)]'
                        : 'font-medium text-[var(--text-secondary)] hover:bg-[var(--surface-muted)] hover:text-[var(--brand-navy)]'
                    }`}
                  >
                    {item.label}
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>
      </div>
    </header>
  );
}
