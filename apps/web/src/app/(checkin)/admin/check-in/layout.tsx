import type { Metadata, Viewport } from 'next';

export const metadata: Metadata = {
  title: 'Gate Check-In PWA',
  manifest: '/manifest.webmanifest',
};

export const viewport: Viewport = {
  themeColor: '#36070c',
};

export default function CheckInLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen bg-[#220307] text-white">
      <main id="main-content" className="mx-auto max-w-xl px-4 py-5">
        {children}
      </main>
    </div>
  );
}
