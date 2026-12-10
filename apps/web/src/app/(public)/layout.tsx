import type { ReactNode } from 'react';
import { SiteFooter } from '@/components/public/SiteFooter';
import { SiteHeader } from '@/components/public/SiteHeader';
import { getPublicSiteSettings } from '@/lib/publicApi';

export default async function PublicLayout({ children }: { children: ReactNode }) {
  const settings = await getPublicSiteSettings();

  return (
    <div className="flex min-h-screen flex-col bg-[var(--surface-ivory)]">
      <SiteHeader settings={settings} />
      <main id="main-content" className="w-full flex-1 overflow-x-clip">
        {children}
      </main>
      <SiteFooter settings={settings} />
    </div>
  );
}
