'use client';

import { Menu } from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useId, useRef } from 'react';
import type { SiteSettingsInput } from '@naffs/shared';

export function SiteHeader({ settings }: { settings: SiteSettingsInput }) {
  const pathname = usePathname();
  const menuId = useId();
  const headerRef = useRef<HTMLElement>(null);
  const innerRef = useRef<HTMLDivElement>(null);
  const menuRef = useRef<HTMLUListElement>(null);
  const lastCollapsedWidthRef = useRef(0);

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
    <header ref={headerRef} className="site-header border-b border-[var(--border-subtle)] bg-white">
      <div
        ref={innerRef}
        className="header-inner mx-auto flex max-w-6xl items-center justify-between gap-6 px-4 py-4 sm:px-6"
      >
        <Link
          href="/"
          className="text-lg font-extrabold tracking-tight text-[var(--brand-navy)]"
        >
          {settings.shortName}
        </Link>

        <nav className="site-nav flex items-center" aria-label="Primary">
          <button
            type="button"
            className="menu-button inline-flex min-h-11 items-center gap-2 rounded-lg border border-slate-400 bg-white px-3.5 py-2 text-sm font-semibold text-[var(--brand-navy)] hover:bg-[var(--surface-muted)]"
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
                    className="site-nav-link block rounded-lg px-3 py-2 text-sm font-medium text-[var(--text-secondary)] hover:bg-[var(--surface-muted)] hover:text-[var(--brand-navy)]"
                  >
                    {item.label}
                  </Link>
                </li>
              );
            })}
            <li>
              <Link
                href="/admin"
                className="inline-flex min-h-10 items-center rounded-lg bg-[var(--brand-navy)] px-4 py-2 text-sm font-semibold text-white hover:bg-[var(--brand-navy-soft)]"
              >
                Admin Portal
              </Link>
            </li>
          </ul>
        </nav>
      </div>
    </header>
  );
}
