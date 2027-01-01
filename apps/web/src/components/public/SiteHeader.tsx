'use client';

import Image from 'next/image';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useId, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react';
import type { SiteSettingsInput } from '@naffs/shared';

function NaFFSEmblem() {
  return (
    <Image
      src="/naffs-logo.png"
      alt=""
      width={162}
      height={193}
      priority
      className="brand-emblem relative z-[1] h-8 w-auto shrink-0 object-contain drop-shadow-[0_2px_6px_rgba(54,7,12,0.18)] sm:h-9"
    />
  );
}

type HeaderScrollMode = 'top' | 'scrolled-expanded' | 'scrolled-compact';

const SCROLL_PILL_THRESHOLD = 24;
const BRAND_COMPACT_THRESHOLD = 200;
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

function subscribeLocationNoop(): () => void {
  return () => {};
}

function getClientLocationPathname(): string | null {
  if (typeof window === 'undefined') return null;
  return window.location.pathname || '/';
}

export function isNavLinkActive(pathname: string | null | undefined, href: string): boolean {
  if (pathname == null) return false;
  const cleanHref = href.split(/[?#]/)[0]?.replace(/\/+$/, '').toLowerCase() || '/';
  const strippedPath = pathname.split(/[?#]/)[0]?.replace(/\/+$/, '').toLowerCase() || '/';
  const cleanPath =
    strippedPath === '/index' || strippedPath === '/index.html' ? '/' : strippedPath;
  if (cleanHref === '/') return cleanPath === '/';
  return cleanPath === cleanHref || cleanPath.startsWith(`${cleanHref}/`);
}

export function SiteHeader({ settings }: { settings: SiteSettingsInput }) {
  const routerPathname = usePathname();
  const clientFallbackPathname = useSyncExternalStore(
    subscribeLocationNoop,
    getClientLocationPathname,
    () => null,
  );
  const pathname =
    routerPathname !== null && routerPathname !== ''
      ? routerPathname
      : (clientFallbackPathname ?? routerPathname);
  const menuId = useId();
  const headerRef = useRef<HTMLElement>(null);
  const innerRef = useRef<HTMLDivElement>(null);
  const menuRef = useRef<HTMLUListElement>(null);
  const menuCollapseRef = useRef<HTMLDivElement>(null);
  const menuShellRef = useRef<HTMLDivElement>(null);
  const menuButtonRef = useRef<HTMLButtonElement>(null);
  const lastCollapsedWidthRef = useRef(0);
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const scrollMode = useSyncExternalStore(
    subscribeHeaderScrollMode,
    getHeaderScrollModeSnapshot,
    () => 'top',
  );
  const isScrolled = scrollMode !== 'top';
  const isBrandCompact = scrollMode === 'scrolled-compact';
  const isOverDarkHero = Boolean(pathname === '/media' || pathname?.startsWith('/media/'));
  const useLightBrand = isOverDarkHero && !isScrolled;

  // Keep inert attribute synced on mobile menu panel so hidden links are unreachable by keyboard
  useEffect(() => {
    const header = headerRef.current;
    const collapse = menuCollapseRef.current;
    if (!header || !collapse) return;
    const collapsed = header.classList.contains('is-collapsed');
    collapse.inert = collapsed && !isMenuOpen;
  }, [isMenuOpen]);

  // Escape & outside-pointer dismiss when mobile menu is expanded
  useEffect(() => {
    if (!isMenuOpen) return;

    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        e.preventDefault();
        setIsMenuOpen(false);
        menuButtonRef.current?.focus();
      }
    }

    function handlePointerDown(e: PointerEvent) {
      const shell = menuShellRef.current;
      if (shell && !shell.contains(e.target as Node)) {
        setIsMenuOpen(false);
      }
    }

    document.addEventListener('keydown', handleKeyDown);
    document.addEventListener('pointerdown', handlePointerDown);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      document.removeEventListener('pointerdown', handlePointerDown);
    };
  }, [isMenuOpen]);

  useLayoutEffect(() => {
    const header = headerRef.current;
    const inner = innerRef.current;
    const menu = menuRef.current;
    const collapse = menuCollapseRef.current;
    if (!header || !inner || !menu) return;

    function measureAndSync(forceMeasure = false) {
      if (!header || !inner || !menu) return;
      const currentlyWide = header.classList.contains('is-wide');
      const currentWidth = header.clientWidth;

      // Avoid layout thrashing by only remeasuring from collapsed when width grows
      if (!forceMeasure && !currentlyWide && currentWidth <= lastCollapsedWidthRef.current) {
        return;
      }

      header.classList.add('is-measuring');
      header.classList.remove('is-collapsed');
      header.classList.add('is-wide');

      const fitsInline = inner.scrollWidth <= inner.clientWidth;

      if (fitsInline) {
        header.classList.add('is-wide');
        header.classList.remove('is-collapsed');
        if (collapse) collapse.inert = false;
        if (!forceMeasure && header.dataset.menuOpen === 'true') {
          setIsMenuOpen(false);
        }
      } else {
        header.classList.remove('is-wide');
        header.classList.add('is-collapsed');
        lastCollapsedWidthRef.current = currentWidth;
        if (collapse) {
          collapse.inert = header.dataset.menuOpen !== 'true';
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
  const withFellowships = withEvents.some((l) => l.href === '/fellowships')
    ? withEvents
    : [
        withEvents[0],
        withEvents[1],
        { label: 'Fellowships', href: '/fellowships' },
        ...withEvents.slice(2),
      ];
  const links = withFellowships.some((l) => l.href === '/media')
    ? withFellowships
    : [
        ...withFellowships.slice(0, 3),
        { label: 'Media', href: '/media' },
        ...withFellowships.slice(3),
      ];

  return (
    <header
      ref={headerRef}
      data-scrolled={isScrolled ? 'true' : undefined}
      data-over-dark={isOverDarkHero ? 'true' : undefined}
      data-brand-compact={isBrandCompact ? 'true' : undefined}
      data-menu-open={isMenuOpen ? 'true' : undefined}
      className="site-header pointer-events-none fixed inset-x-0 top-0 z-40"
    >
      <div aria-hidden="true" className="site-menu-backdrop" onClick={() => setIsMenuOpen(false)} />

      <div
        ref={innerRef}
        className="header-inner relative z-10 mx-auto flex max-w-7xl items-center justify-between gap-6 px-4 py-3.5 sm:px-5 sm:py-4"
      >
        <Link
          href="/"
          aria-label={`${settings.shortName} — ${settings.organizationName}`}
          onClick={() => setIsMenuOpen(false)}
          className={`brand-link pointer-events-auto group inline-flex items-center rounded-full py-1.5 pl-3 pr-4 ${
            useLightBrand ? 'text-[var(--surface-ivory)]' : 'text-[var(--brand-navy)]'
          }`}
        >
          <NaFFSEmblem />
          <span className="brand-wordmark-slot">
            <span className="brand-wordmark-clip inline-flex overflow-hidden">
              <span className="brand-wordmark-text text-lg font-extrabold tracking-tight text-current">
                {settings.shortName}
              </span>
            </span>
          </span>
        </Link>

        <nav className="site-nav pointer-events-auto flex items-center" aria-label="Primary">
          <div ref={menuShellRef} className="site-menu-shell">
            <div className="site-menu-bar">
              {/* <span className="site-menu-eyebrow" aria-hidden="true">
                Navigation
              </span> */}
              <button
                ref={menuButtonRef}
                type="button"
                className="menu-button inline-flex min-h-11 items-center gap-2 rounded-full px-4 py-2 text-sm font-semibold text-[var(--brand-navy)]"
                aria-expanded={isMenuOpen}
                aria-controls={menuId}
                aria-label={isMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
                onClick={() => setIsMenuOpen((prev) => !prev)}
              >
                <span className="menu-icon" aria-hidden="true">
                  <span className="menu-icon-bar menu-icon-bar--top" />
                  <span className="menu-icon-bar menu-icon-bar--mid" />
                  <span className="menu-icon-bar menu-icon-bar--bot" />
                </span>
                <span className="menu-label-slot">
                  <span className="menu-label-text menu-label-text--open" aria-hidden={isMenuOpen}>
                    Menu
                  </span>
                  <span
                    className="menu-label-text menu-label-text--close"
                    aria-hidden={!isMenuOpen}
                  >
                    Close
                  </span>
                </span>
              </button>
            </div>

            <div ref={menuCollapseRef} className="site-menu-collapse">
              <div className="site-menu-collapse-inner">
                <ul ref={menuRef} id={menuId} className="site-menu space-y-1 sm:space-y-0">
                  {links.map((item, idx) => {
                    const isCurrent = isNavLinkActive(pathname, item.href);
                    return (
                      <li
                        key={item.href}
                        className="site-menu-item"
                        style={{ '--menu-item-index': idx } as React.CSSProperties}
                      >
                        <Link
                          href={item.href}
                          aria-current={isCurrent ? 'page' : undefined}
                          data-active={isCurrent ? 'true' : undefined}
                          onClick={() => setIsMenuOpen(false)}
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
              </div>
            </div>
          </div>
        </nav>
      </div>
    </header>
  );
}
