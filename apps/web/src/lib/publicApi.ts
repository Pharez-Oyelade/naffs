import {
  DEFAULT_ABOUT_BLOCKS,
  DEFAULT_HERO_CONFIG,
  DEFAULT_HOME_BLOCKS,
  DEFAULT_LEADERSHIP_BLOCKS,
  DEFAULT_SITE_SETTINGS,
  type CmsBlock,
  type CloudinaryAsset,
  type HeroConfig,
  type SiteSettingsInput,
} from '@naffs/shared';

export interface PublicSpotlight {
  id: string;
  title: string;
  badge?: string;
  summary?: string;
  posterImage: CloudinaryAsset;
  mobilePosterImage?: CloudinaryAsset;
  announcementBarText?: string;
  cta: { label: string; href: string };
  linkedEventId?: string;
  startAt: string;
  endAt: string;
}

export interface PublicHeroPayload {
  config: HeroConfig;
  activeSpotlight: PublicSpotlight | null;
  evaluatedAt: string;
}

export interface PublicCmsPagePayload {
  slug: string;
  title: string;
  description?: string;
  blocks: CmsBlock[];
  isPlaceholderSample: boolean;
  publishedAt?: string | null;
}

function getApiOrigin(): string {
  return (process.env.API_INTERNAL_URL ?? 'http://127.0.0.1:4000').replace(/\/$/, '');
}

async function fetchPublicJson<T>(
  path: string,
  tags: string[],
  revalidateSeconds = 60,
): Promise<T | null> {
  try {
    const res = await fetch(`${getApiOrigin()}/api/v1/public${path}`, {
      next: { revalidate: revalidateSeconds, tags },
      signal: AbortSignal.timeout(4000),
    });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  }
}

export async function getPublicSiteSettings(): Promise<SiteSettingsInput> {
  const data = await fetchPublicJson<{ settings: SiteSettingsInput }>(
    '/site-settings',
    ['cms-settings'],
    120,
  );
  return data?.settings ?? DEFAULT_SITE_SETTINGS;
}

export async function getPublicHeroData(): Promise<PublicHeroPayload> {
  const data = await fetchPublicJson<PublicHeroPayload>('/hero', ['cms-hero'], 30);
  return (
    data ?? {
      config: DEFAULT_HERO_CONFIG,
      activeSpotlight: null,
      evaluatedAt: new Date().toISOString(),
    }
  );
}

const LOCAL_PAGE_FALLBACKS: Record<string, PublicCmsPagePayload> = {
  home: {
    slug: 'home',
    title: 'Home',
    description: DEFAULT_SITE_SETTINGS.tagline,
    blocks: DEFAULT_HOME_BLOCKS,
    isPlaceholderSample: true,
    publishedAt: null,
  },
  about: {
    slug: 'about',
    title: 'About NaFFS',
    description: 'About the National Fellowship of Foursquare Students.',
    blocks: DEFAULT_ABOUT_BLOCKS,
    isPlaceholderSample: true,
    publishedAt: null,
  },
  leadership: {
    slug: 'leadership',
    title: 'National Leadership',
    description: 'National Executive Council and Secretariat leadership profiles.',
    blocks: DEFAULT_LEADERSHIP_BLOCKS,
    isPlaceholderSample: true,
    publishedAt: null,
  },
};

export async function getPublicCmsPageData(slug: string): Promise<PublicCmsPagePayload | null> {
  const data = await fetchPublicJson<{ page: PublicCmsPagePayload }>(
    `/pages/${encodeURIComponent(slug)}`,
    [`cms-page-${slug}`],
    60,
  );
  if (data?.page) {
    return data.page;
  }
  return LOCAL_PAGE_FALLBACKS[slug] ?? null;
}

export async function getPublishedCmsSlugs(): Promise<Array<{ slug: string; updatedAt?: string }>> {
  const data = await fetchPublicJson<{ items: Array<{ slug: string; updatedAt?: string }> }>(
    '/pages',
    ['cms-settings'],
    120,
  );
  return data?.items ?? [];
}
