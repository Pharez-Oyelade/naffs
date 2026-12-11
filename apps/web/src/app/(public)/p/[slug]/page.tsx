import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { CmsBlockRenderer } from '@/components/public/CmsBlockRenderer';
import { Badge } from '@/components/ui/badge';
import { getPublicCmsPageData } from '@/lib/publicApi';

interface PageProps {
  params: Promise<{ slug: string }>;
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { slug } = await params;
  const page = await getPublicCmsPageData(slug);
  if (!page) {
    return { title: 'Page Not Found' };
  }
  return {
    title: page.title,
    description: page.description,
  };
}

export default async function DynamicCmsPage({ params }: PageProps) {
  const { slug } = await params;
  const page = await getPublicCmsPageData(slug);
  if (!page) {
    notFound();
  }

  return (
    <div className="mx-auto max-w-7xl space-y-8 px-4 pb-10 pt-24 sm:px-5 sm:pb-12 sm:pt-28">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 tabIndex={-1} className="text-3xl font-bold text-[var(--brand-navy)] sm:text-4xl">
            {page.title}
          </h1>
          {page.description ? (
            <p className="mt-2 max-w-2xl text-base text-[var(--text-secondary)]">
              {page.description}
            </p>
          ) : null}
        </div>
        {page.isPlaceholderSample ? <Badge tone="warning">Sample Content</Badge> : null}
      </div>

      <CmsBlockRenderer blocks={page.blocks} />
    </div>
  );
}
