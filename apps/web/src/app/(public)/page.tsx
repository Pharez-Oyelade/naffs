import type { Metadata } from 'next';
import { CmsBlockRenderer } from '@/components/public/CmsBlockRenderer';
import { HeroSection } from '@/components/public/HeroSection';
import { Badge } from '@/components/ui/badge';
import { getPublicCmsPageData, getPublicHeroData } from '@/lib/publicApi';

export async function generateMetadata(): Promise<Metadata> {
  const page = await getPublicCmsPageData('home');
  return {
    title: page?.title === 'Home' ? 'NaFFS Digital Platform' : page?.title ?? 'NaFFS Digital Platform',
    description: page?.description,
  };
}

export default async function HomePage() {
  const [hero, homePage] = await Promise.all([
    getPublicHeroData(),
    getPublicCmsPageData('home'),
  ]);

  const blocks = homePage?.blocks ?? [];
  const hasExplicitHeroBlock = blocks.some((b) => b.blockType === 'hero_structured');

  return (
    <div className="space-y-12">
      {homePage?.isPlaceholderSample ? (
        <div className="flex items-center justify-between gap-2 rounded-lg border border-amber-300 bg-amber-50 px-4 py-2 text-xs font-medium text-amber-950">
          <span>Provisional sample layout — edit or replace sections via /admin/cms and /admin/hero.</span>
          <Badge tone="warning">Sample</Badge>
        </div>
      ) : null}

      {!hasExplicitHeroBlock ? <HeroSection hero={hero} /> : null}

      <CmsBlockRenderer blocks={blocks} hero={hero} />
    </div>
  );
}
