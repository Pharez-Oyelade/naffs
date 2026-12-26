import type { Metadata } from 'next';
import { AudioPlayerProvider } from '@/components/media/AudioPlayerContext';
import { MediaHubClient } from '@/components/media/MediaHubClient';
import { StickyAudioPlayerBar } from '@/components/media/StickyAudioPlayerBar';
import { getPublicAlbums, getPublicHighlights, getPublicSermons } from '@/lib/publicApi';

export const metadata: Metadata = {
  title: 'Media Hub — Sermons, Gallery & Highlights · NaFFS',
  description:
    'Stream and download NaFFS congress sermons, browse fellowship photo albums, and explore national event highlights.',
};

export default async function MediaPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string }>;
}) {
  const params = await searchParams;
  const initialTab =
    params.tab === 'gallery' || params.tab === 'highlights' ? params.tab : 'sermons';

  const [sermonsPayload, albums, highlights] = await Promise.all([
    getPublicSermons({ limit: 50 }),
    getPublicAlbums(24),
    getPublicHighlights(24),
  ]);

  return (
    <AudioPlayerProvider>
      <MediaHubClient
        initialTab={initialTab}
        sermons={sermonsPayload.items}
        speakers={sermonsPayload.facets.speakers}
        eventsList={sermonsPayload.facets.events ?? []}
        seriesList={sermonsPayload.facets.series}
        albums={albums}
        highlights={highlights}
      />
      <StickyAudioPlayerBar />
    </AudioPlayerProvider>
  );
}
