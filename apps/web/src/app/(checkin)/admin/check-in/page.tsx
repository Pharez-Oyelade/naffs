import Link from 'next/link';
import { QR_TOKEN_PREFIX } from '@naffs/shared';

export default function CheckInPage() {
  return (
    <section aria-labelledby="checkin-title" className="space-y-6">
      <div className="flex items-center justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-[#fbbf24]">
            Offline-First Gate Scanner · Phase 4 Target
          </p>
          <h1 id="checkin-title" tabIndex={-1} className="mt-1 text-2xl font-bold">
            NaFFS Check-In PWA Shell
          </h1>
        </div>
        <Link
          href="/admin"
          className="rounded-lg border border-slate-500 px-3 py-2 text-xs font-semibold text-white hover:bg-white/10"
        >
          Admin
        </Link>
      </div>

      <div className="rounded-xl border border-slate-700 bg-slate-900/70 p-5 text-sm text-slate-200">
        <p>
          Configured for compact Ed25519 QR verification (<code>{QR_TOKEN_PREFIX}.*</code>), IndexedDB
          local roster caching, and idempotent earliest-scan-wins batch sync.
        </p>
      </div>
    </section>
  );
}
