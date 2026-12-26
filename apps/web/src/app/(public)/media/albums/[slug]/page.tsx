import { ArrowLeft, Calendar, Images } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { AlbumLightboxGrid } from '@/components/media/AlbumLightboxGrid';
import { getPublicAlbumBySlug } from '@/lib/publicApi';

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const data = await getPublicAlbumBySlug(slug);
  if (!data) {
    return { title: 'Album Not Found · NaFFS Gallery' };
  }
  return {
    title: `${data.album.title} · NaFFS Photo Gallery`,
    description: data.album.description ?? `Photo album from ${data.album.title}.`,
  };
}

export default async function AlbumDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const data = await getPublicAlbumBySlug(slug);
  if (!data) {
    notFound();
  }

  const { album, photos } = data;

  return (
    <div className="pb-20">
      <section className="bg-[var(--brand-navy)] pb-12 pt-28 text-[var(--surface-ivory)] sm:pt-32">
        <div className="mx-auto max-w-7xl px-4 sm:px-5">
          <Link
            href="/media?tab=gallery"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--brand-amber-light)] hover:underline"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Back to Photo Gallery</span>
          </Link>

          <p className="mt-5 text-xs font-bold uppercase tracking-[0.2em] text-[var(--brand-amber-light)]">
            {album.eventLabel || 'NaFFS Gallery Album'}
          </p>
          <h1 className="mt-2 font-serif text-3xl font-semibold text-white sm:text-4xl">
            {album.title}
          </h1>
          {album.description ? (
            <p className="mt-3 max-w-2xl text-sm leading-relaxed text-white/80">
              {album.description}
            </p>
          ) : null}

          <div className="mt-4 flex flex-wrap items-center gap-4 text-xs text-white/75">
            {album.date ? (
              <span className="inline-flex items-center gap-1.5">
                <Calendar className="h-3.5 w-3.5 text-[var(--brand-amber-bright)]" />
                {new Date(album.date).toLocaleDateString('en-NG', {
                  day: 'numeric',
                  month: 'long',
                  year: 'numeric',
                })}
              </span>
            ) : null}
            <span className="inline-flex items-center gap-1.5">
              <Images className="h-3.5 w-3.5 text-[var(--brand-amber-bright)]" />
              {photos.length} {photos.length === 1 ? 'Photograph' : 'Photographs'}
              {(album.sections?.length ?? 0) > 0
                ? ` · ${album.sections.length} ${album.sections.length === 1 ? 'Section' : 'Sections'}`
                : ''}
            </span>
          </div>
        </div>
      </section>

      <div className="mx-auto max-w-7xl px-4 pt-10 sm:px-5">
        <AlbumLightboxGrid albumSections={album.sections ?? []} photos={photos} />
      </div>
    </div>
  );
}
