import type { Metadata } from 'next';
import { CmsBlockRenderer } from '@/components/public/CmsBlockRenderer';
import { EventRegistrationPopup } from '@/components/public/EventRegistrationPopup';
import { FinalCtaSection } from '@/components/public/FinalCtaSection';
import { FindFellowshipSection } from '@/components/public/FindFellowshipSection';
import { GallerySection } from '@/components/public/GallerySection';
import { HeroSection } from '@/components/public/HeroSection';
import { LifeOfImpactSection } from '@/components/public/LifeOfImpactSection';
import { MessagesSermonsSection } from '@/components/public/MessagesSermonsSection';
import { StoriesSection } from '@/components/public/StoriesSection';
import { UpcomingEventsSection } from '@/components/public/UpcomingEventsSection';
import { WhoWeAreSection } from '@/components/public/WhoWeAreSection';
import {
  getPublicActivePopupEvent,
  getPublicCmsPageData,
  getPublicEvents,
  getPublicHeroData,
  getPublicInstitutionsIndex,
  getPublicOrgsCoverage,
} from '@/lib/publicApi';

export async function generateMetadata(): Promise<Metadata> {
  const page = await getPublicCmsPageData('home');
  return {
    title: page?.title === 'Home' ? 'NaFFS Digital Platform' : page?.title ?? 'NaFFS Digital Platform',
    description: page?.description,
  };
}

export default async function HomePage() {
  const [hero, homePage, orgsCoverage, institutions, publicEvents, activePopupEvent] =
    await Promise.all([
      getPublicHeroData(),
      getPublicCmsPageData('home'),
      getPublicOrgsCoverage(),
      getPublicInstitutionsIndex(),
      getPublicEvents(),
      getPublicActivePopupEvent(),
    ]);

  // Render only non-placeholder custom CMS blocks; bespoke homepage sections replace the legacy provisional defaults
  const LEGACY_HOME_BLOCK_IDS = new Set([
    'home-stats',
    'home-finder-strip',
    'home-events',
    'home-media',
    'home-journal',
    'home-cta',
  ]);
  const blocks = (homePage?.blocks ?? []).filter(
    (b) =>
      !LEGACY_HOME_BLOCK_IDS.has(b.id) &&
      b.blockType !== 'hero_structured' &&
      b.blockType !== 'featured_events' &&
      b.blockType !== 'fellowship_finder_strip' &&
      b.blockType !== 'media_highlights',
  );

  return (
    <div>
      <HeroSection hero={hero} />

      <UpcomingEventsSection liveEvents={publicEvents} />

      <WhoWeAreSection />

      <FindFellowshipSection coverage={orgsCoverage} institutions={institutions} />

      <LifeOfImpactSection />

      <MessagesSermonsSection />

      <StoriesSection />

      <GallerySection />

      {blocks.length > 0 ? (
        <div className="mx-auto max-w-7xl px-4 py-12 sm:px-5 sm:py-16">
          <CmsBlockRenderer blocks={blocks} hero={hero} />
        </div>
      ) : null}

      <FinalCtaSection />

      <EventRegistrationPopup event={activePopupEvent} />
    </div>
  );
}
