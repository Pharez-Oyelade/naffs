import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { AudioPlayerProvider } from '@/components/media/AudioPlayerContext';
import { SermonCollectionClient } from '@/components/media/SermonCollectionClient';
import { StickyAudioPlayerBar } from '@/components/media/StickyAudioPlayerBar';
import { getPublicSermonCollectionBySlug } from '@/lib/publicApi';

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const data = await getPublicSermonCollectionBySlug(slug);
  if (!data) {
    return { title: 'Collection Not Found · NaFFS Media Hub' };
  }
  return {
    title: `${data.collection.title} — Messages · NaFFS Media Hub`,
    description: `Listen to all ${data.collection.sermonCount} messages from ${data.collection.title}.`,
  };
}

export default async function SermonCollectionPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const data = await getPublicSermonCollectionBySlug(slug);
  if (!data) {
    notFound();
  }

  return (
    <AudioPlayerProvider>
      <SermonCollectionClient collection={data.collection} sermons={data.sermons} />
      <StickyAudioPlayerBar />
    </AudioPlayerProvider>
  );
}
