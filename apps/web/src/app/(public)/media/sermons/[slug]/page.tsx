import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { SermonDetailClient } from '@/components/media/SermonDetailClient';
import {
  getPublicSermonBySlug,
  getPublicSermons,
  type PublicSermonItem,
} from '@/lib/publicApi';

function pickRelatedSermons(
  current: PublicSermonItem,
  candidates: PublicSermonItem[],
  limit = 3,
): PublicSermonItem[] {
  const norm = (value: string | null | undefined) => value?.trim().toLowerCase() ?? '';
  const currentSeries = norm(current.seriesTitle);
  const currentEvent = norm(current.eventLabel);
  const currentSpeaker = norm(current.speaker);

  return candidates
    .filter((item) => item.id !== current.id && item.slug !== current.slug)
    .map((item) => {
      let score = 0;
      if (currentSeries && norm(item.seriesTitle) === currentSeries) score += 4;
      if (currentEvent && norm(item.eventLabel) === currentEvent) score += 2;
      if (currentSpeaker && norm(item.speaker) === currentSpeaker) score += 1;
      const dateMs = new Date(item.preachedAt).getTime() || 0;
      return { item, score, dateMs };
    })
    .sort((a, b) => b.score - a.score || b.dateMs - a.dateMs)
    .slice(0, limit)
    .map((entry) => entry.item);
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const sermon = await getPublicSermonBySlug(slug);
  if (!sermon) {
    return { title: 'Sermon Not Found · NaFFS Media Hub' };
  }
  return {
    title: `${sermon.title} — ${sermon.speaker} · NaFFS Media Hub`,
    description: sermon.summary ?? `Listen to ${sermon.title} by ${sermon.speaker}.`,
  };
}

export default async function SermonDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const [sermon, catalog] = await Promise.all([
    getPublicSermonBySlug(slug),
    getPublicSermons({ limit: 12 }),
  ]);
  if (!sermon) {
    notFound();
  }

  const relatedSermons = pickRelatedSermons(sermon, catalog.items, 3);

  return <SermonDetailClient sermon={sermon} relatedSermons={relatedSermons} />;
}
