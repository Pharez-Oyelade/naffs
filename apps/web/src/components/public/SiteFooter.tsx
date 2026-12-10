import Link from 'next/link';
import type { SiteSettingsInput } from '@naffs/shared';

export function SiteFooter({ settings }: { settings: SiteSettingsInput }) {
  return (
    <footer className="mt-16 border-t border-[var(--border-subtle)] bg-white">
      <div className="mx-auto grid max-w-6xl gap-8 px-4 py-10 sm:grid-cols-2 sm:px-6 lg:grid-cols-3">
        <div>
          <p className="text-base font-bold text-[var(--brand-navy)]">
            {settings.organizationName}
          </p>
          {settings.tagline ? (
            <p className="mt-2 text-sm text-[var(--text-secondary)]">{settings.tagline}</p>
          ) : null}
        </div>

        <nav aria-label="Footer" className="space-y-2">
          <p className="text-xs font-bold uppercase tracking-wider text-[var(--brand-navy)]">
            Quick Links
          </p>
          <ul className="space-y-1.5 text-sm">
            {settings.footerLinks.map((link) => (
              <li key={link.href}>
                <Link
                  href={link.href}
                  className="text-[var(--text-secondary)] hover:text-[var(--brand-navy)] hover:underline"
                >
                  {link.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>

        <div className="space-y-2 text-sm text-[var(--text-secondary)]">
          <p className="text-xs font-bold uppercase tracking-wider text-[var(--brand-navy)]">
            Contact
          </p>
          {settings.contactEmail ? <p>Email: {settings.contactEmail}</p> : null}
          {settings.contactPhone ? <p>Phone: {settings.contactPhone}</p> : null}
          {!settings.contactEmail && !settings.contactPhone ? (
            <p>Configure official secretariat contacts in /admin/cms.</p>
          ) : null}
        </div>
      </div>

      <div className="border-t border-slate-200 py-4 text-center text-xs text-[var(--text-secondary)]">
        © {new Date().getFullYear()} {settings.shortName} · Digital Platform
      </div>
    </footer>
  );
}
