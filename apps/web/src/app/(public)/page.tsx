import type { Metadata } from 'next';
import { buildCloudinaryImageUrl } from '@naffs/shared';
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
import { PLACEHOLDER_GALLERY_PHOTOS, type PublicGalleryPhoto } from '@/lib/galleryCatalog';
import { PLACEHOLDER_SERMON_MESSAGES, type PublicMessageItem } from '@/lib/mediaCatalog';
import {
  getPublicActivePopupEvent,
  getPublicCmsPageData,
  getPublicEvents,
  getPublicHeroData,
  getPublicHomeMediaBundle,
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
  const [hero, homePage, orgsCoverage, institutions, publicEvents, activePopupEvent, homeMedia] =
    await Promise.all([
      getPublicHeroData(),
      getPublicCmsPageData('home'),
      getPublicOrgsCoverage(),
      getPublicInstitutionsIndex(),
      getPublicEvents(),
      getPublicActivePopupEvent(),
      getPublicHomeMediaBundle(),
    ]);

  const cloudName = process.env.NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME;

  const liveMessages: PublicMessageItem[] =
    homeMedia.sermons.length > 0
      ? homeMedia.sermons.map((s, idx) => ({
          id: s.id,
          slug: s.slug,
          title: s.title,
          speaker: s.speaker,
          event: s.eventLabel || s.seriesTitle || 'NaFFS Teaching',
          dateLabel: new Date(s.preachedAt).toLocaleDateString('en-NG', {
            month: 'short',
            year: 'numeric',
          }),
          summary:
            s.summary ||
            `Sound scripture teaching by ${s.speaker} from ${s.eventLabel || 'NaFFS National Fellowship'}.`,
          mediaType: s.hasAudio ? 'audio' : 'video',
          coverImage: {
            src: s.coverImage?.publicId
              ? buildCloudinaryImageUrl(cloudName, s.coverImage.publicId, { width: 1100 })
              : PLACEHOLDER_SERMON_MESSAGES[idx % PLACEHOLDER_SERMON_MESSAGES.length]!.coverImage.src,
            alt: s.coverImage?.altText || s.title,
            objectPosition: 'center 20%',
          },
          isFeatured: s.featured || idx === 0,
          isPlaceholder: false,
          audioUrl: s.audioStreamUrl,
          videoUrl: s.videoEmbedUrl,
        }))
      : [...PLACEHOLDER_SERMON_MESSAGES];

  const liveGalleryPhotos: PublicGalleryPhoto[] =
    homeMedia.galleryPhotos.length > 0
      ? PLACEHOLDER_GALLERY_PHOTOS.map((slot, idx) => {
          const live = homeMedia.galleryPhotos[idx];
          if (!live) return slot;
          return {
            ...slot,
            id: live.id,
            src: buildCloudinaryImageUrl(cloudName, live.asset.publicId, { width: 960 }),
            alt: live.asset.altText,
            caption: live.caption || live.asset.altText,
            eventLabel: live.eventLabel || live.albumTitle || 'NaFFS Gallery',
            objectPosition: 'center 24%',
          };
        })
      : [...PLACEHOLDER_GALLERY_PHOTOS];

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

      <MessagesSermonsSection messages={liveMessages} />

      <StoriesSection />

      <GallerySection photos={liveGalleryPhotos} />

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
