import type { Metadata } from 'next';
import { AudioPlayerProvider } from '@/components/media/AudioPlayerContext';
import { MediaHubClient } from '@/components/media/MediaHubClient';
import { StickyAudioPlayerBar } from '@/components/media/StickyAudioPlayerBar';
import {
  getPublicAlbumsPage,
  getPublicHighlightsPage,
  getPublicSermonCollections,
  getPublicSermons,
} from '@/lib/publicApi';

export const metadata: Metadata = {
  title: 'Media Hub — Sermons, Gallery & Highlights · NaFFS',
  description:
    'Stream and download NaFFS congress sermons, browse fellowship photo albums, and explore national event highlights.',
};

const VALID_SORTS = new Set(['newest', 'oldest', 'event', 'most_played']);

export default async function MediaPage({
  searchParams,
}: {
  searchParams: Promise<{
    tab?: string;
    page?: string;
    q?: string;
    speaker?: string;
    event?: string;
    sort?: string;
  }>;
}) {
  const params = await searchParams;
  const initialTab =
    params.tab === 'gallery' || params.tab === 'highlights' ? params.tab : 'sermons';
  const page = Math.max(1, Number.parseInt(params.page ?? '1', 10) || 1);
  const q = params.q?.trim() || '';
  const speaker = params.speaker?.trim() || '';
  const event = params.event?.trim() || '';
  const sort = (VALID_SORTS.has(params.sort ?? '') ? params.sort : 'newest') as
    | 'newest'
    | 'oldest'
    | 'event'
    | 'most_played';

  const [sermonsPayload, collections, albumsPayload, highlightsPayload] = await Promise.all([
    getPublicSermons({
      q: q || undefined,
      speaker: speaker || undefined,
      event: event || undefined,
      sort,
      page: initialTab === 'sermons' ? page : 1,
      limit: 12,
    }),
    getPublicSermonCollections(),
    getPublicAlbumsPage({
      page: initialTab === 'gallery' ? page : 1,
      limit: 12,
    }),
    getPublicHighlightsPage({
      page: initialTab === 'highlights' ? page : 1,
      limit: 12,
    }),
  ]);

  return (
    <AudioPlayerProvider>
      <MediaHubClient
        initialTab={initialTab}
        sermons={sermonsPayload.items}
        sermonsPagination={sermonsPayload.pagination}
        collections={collections}
        speakers={sermonsPayload.facets.speakers}
        eventsList={sermonsPayload.facets.events ?? []}
        initialFilters={{ q, speaker, event, sort }}
        albums={albumsPayload.items}
        albumsPagination={albumsPayload.pagination}
        highlights={highlightsPayload.items}
        highlightsPagination={highlightsPayload.pagination}
      />
      <StickyAudioPlayerBar />
    </AudioPlayerProvider>
  );
}
