import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Gate Check-In PWA',
  manifest: '/manifest.webmanifest',
};

export default function CheckInLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen bg-[#0b1f3a] text-white">
      <main id="main-content" className="mx-auto max-w-xl px-4 py-6">
        {children}
      </main>
    </div>
  );
}
