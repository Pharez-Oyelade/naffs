import type { Metadata } from 'next';
import { CmsBlockRenderer } from '@/components/public/CmsBlockRenderer';
import { Badge } from '@/components/ui/badge';
import { getPublicCmsPageData } from '@/lib/publicApi';

export async function generateMetadata(): Promise<Metadata> {
  const page = await getPublicCmsPageData('leadership');
  return {
    title: page?.title ?? 'National Leadership',
    description: page?.description,
  };
}

export default async function LeadershipPage() {
  const page = await getPublicCmsPageData('leadership');

  return (
    <div className="mx-auto max-w-6xl space-y-8 px-4 pb-10 pt-24 sm:px-6 sm:pb-12 sm:pt-28">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 tabIndex={-1} className="text-3xl font-bold text-[var(--brand-navy)] sm:text-4xl">
            {page?.title ?? 'National Leadership'}
          </h1>
          {page?.description ? (
            <p className="mt-2 max-w-2xl text-base text-[var(--text-secondary)]">
              {page.description}
            </p>
          ) : null}
        </div>
        {page?.isPlaceholderSample ? <Badge tone="warning">Sample Content</Badge> : null}
      </div>

      <CmsBlockRenderer blocks={page?.blocks ?? []} />
    </div>
  );
}
