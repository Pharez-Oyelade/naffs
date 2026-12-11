import type { Metadata } from 'next';
import { CmsBlockRenderer } from '@/components/public/CmsBlockRenderer';
import { HeroSection } from '@/components/public/HeroSection';
import { UpcomingEventsSection } from '@/components/public/UpcomingEventsSection';
import { WhoWeAreSection } from '@/components/public/WhoWeAreSection';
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

  const blocks = (homePage?.blocks ?? []).filter(
    (b) => b.blockType !== 'hero_structured' && b.blockType !== 'featured_events',
  );

  return (
    <div>
      <HeroSection hero={hero} />

      <UpcomingEventsSection />

      <WhoWeAreSection />

      {blocks.length > 0 ? (
        <div className="mx-auto max-w-7xl px-4 py-12 sm:px-5 sm:py-16">
          <CmsBlockRenderer blocks={blocks} hero={hero} />
        </div>
      ) : null}
    </div>
  );
}
