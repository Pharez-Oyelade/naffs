'use client';

import { Menu } from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useId, useRef, useSyncExternalStore } from 'react';
import type { SiteSettingsInput } from '@naffs/shared';

function NaFFSEmblem() {
  return (
    <span
      className="brand-emblem relative z-10 inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] bg-[var(--brand-navy)] text-[var(--surface-ivory)] shadow-xs"
      aria-hidden="true"
    >
      <svg
        width="20"
        height="20"
        viewBox="0 0 24 24"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        <rect
          x="3.25"
          y="3.25"
          width="17.5"
          height="17.5"
          rx="4.25"
          stroke="currentColor"
          strokeOpacity="0.28"
          strokeWidth="1.5"
        />
        <path
          d="M7.5 16.75V7.25L14.5 16.75V7.25"
          stroke="currentColor"
          strokeWidth="2.1"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <circle cx="17.5" cy="7.5" r="2.1" fill="var(--brand-amber-bright)" />
      </svg>
    </span>
  );
}

function subscribeWindowScroll(onStoreChange: () => void): () => void {
  if (typeof window === 'undefined') return () => {};
  window.addEventListener('scroll', onStoreChange, { passive: true });
  return () => window.removeEventListener('scroll', onStoreChange);
}

function getIsScrolledSnapshot(): boolean {
  return typeof window !== 'undefined' && window.scrollY > 24;
}

export function SiteHeader({ settings }: { settings: SiteSettingsInput }) {
  const pathname = usePathname();
  const menuId = useId();
  const headerRef = useRef<HTMLElement>(null);
  const innerRef = useRef<HTMLDivElement>(null);
  const menuRef = useRef<HTMLUListElement>(null);
  const lastCollapsedWidthRef = useRef(0);
  const isScrolled = useSyncExternalStore(
    subscribeWindowScroll,
    getIsScrolledSnapshot,
    () => false,
  );

  useEffect(() => {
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
      header.classList.add('is-wide');
      menu.removeAttribute('popover');

      const fitsInline = inner.scrollWidth <= inner.clientWidth;

      if (fitsInline) {
        header.classList.add('is-wide');
        menu.removeAttribute('popover');
      } else {
        header.classList.remove('is-wide');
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

  const links = settings.navLinks.length > 0 ? settings.navLinks : [{ label: 'Home', href: '/' }];

  return (
    <header
      ref={headerRef}
      data-scrolled={isScrolled ? 'true' : undefined}
      className="site-header pointer-events-none fixed inset-x-0 top-0 z-40"
    >
      <div
        ref={innerRef}
        className="header-inner mx-auto flex max-w-6xl items-center justify-between gap-6 px-4 py-3.5 sm:px-6 sm:py-4"
      >
        <Link
          href="/"
          aria-label={`${settings.shortName} — ${settings.organizationName}`}
          className="brand-link pointer-events-auto group inline-flex items-center gap-2.5 rounded-full py-1 pl-1 pr-3 text-[var(--brand-navy)] transition-[background-color,border-color,box-shadow] duration-200"
        >
          <NaFFSEmblem />
          <span className="brand-wordmark-clip inline-flex overflow-hidden">
            <span className="brand-wordmark-text text-lg font-extrabold tracking-tight text-[var(--brand-navy)]">
              {settings.shortName}
            </span>
          </span>
        </Link>

        <nav className="site-nav pointer-events-auto flex items-center" aria-label="Primary">
          <button
            type="button"
            className="menu-button naffs-interactive-btn inline-flex min-h-11 items-center gap-2 rounded-full border border-[var(--brand-navy)]/14 bg-white/95 px-4 py-2 text-sm font-semibold text-[var(--brand-navy)] shadow-[0_8px_22px_-12px_rgba(11,31,58,0.22)] backdrop-blur-md hover:border-[var(--brand-navy)]/35 hover:bg-white"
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
              const isCurrent =
                item.href === '/' ? pathname === '/' : pathname.startsWith(item.href);
              return (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    aria-current={isCurrent ? 'page' : undefined}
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
                    className="site-nav-link block rounded-full px-4 py-2 text-sm font-medium text-[var(--text-secondary)] transition-colors duration-150 hover:bg-[var(--surface-muted)] hover:text-[var(--brand-navy)]"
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
