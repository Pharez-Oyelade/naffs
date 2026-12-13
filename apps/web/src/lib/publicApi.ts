import {
  DEFAULT_ABOUT_BLOCKS,
  DEFAULT_HERO_CONFIG,
  DEFAULT_HOME_BLOCKS,
  DEFAULT_LEADERSHIP_BLOCKS,
  DEFAULT_SITE_SETTINGS,
  NIGERIAN_STATES,
  type AttendeeRole,
  type CmsBlock,
  type CloudinaryAsset,
  type EventStatus,
  type EventType,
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

export interface PublicStateCoverageItem {
  id: string | null;
  name: string;
  slug: string;
  code: string;
  zone: string | null;
  fellowshipCount: number;
  verifiedCount: number;
}

export interface PublicInstitutionOption {
  id: string;
  name: string;
  slug: string;
  abbreviation?: string | null;
  stateSlug: string;
  stateName: string;
  stateCode: string;
  type: string;
  verified: boolean;
  activeFellowshipCount?: number;
  primaryFellowshipId?: string | null;
}

export interface PublicOrgsCoveragePayload {
  states: PublicStateCoverageItem[];
  totals: {
    totalStates: number;
    coveredStates: number;
    activeFellowships: number;
    verifiedFellowships: number;
  };
}

export interface PublicFellowshipScheduleItem {
  label?: string | null;
  day: string;
  time: string;
  venue?: string | null;
}

export interface PublicFellowshipItem {
  _id: string;
  slug: string;
  campusName?: string | null;
  about?: string | null;
  verified: boolean;
  status: string;
  stateId?: {
    _id: string;
    name: string;
    slug: string;
    code: string;
  } | null;
  institutionId?: {
    _id: string;
    name: string;
    slug: string;
    abbreviation?: string | null;
    type: string;
    verified: boolean;
  } | null;
  meetingInfo?: {
    days?: string | null;
    time?: string | null;
    venue?: string | null;
    notes?: string | null;
    schedules?: PublicFellowshipScheduleItem[] | null;
  } | null;
  publicChannels?: {
    whatsappUrl?: string | null;
    phone?: string | null;
    email?: string | null;
    instagram?: string | null;
    facebook?: string | null;
    telegram?: string | null;
  } | null;
}

export interface PublicFellowshipsPayload {
  items: PublicFellowshipItem[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    pages: number;
  };
}

export interface PublicTicketCategory {
  id: string;
  name: string;
  description?: string | null;
  priceKobo: number;
  capacity: number | null;
  sold: number;
  remaining: number | null;
  allowedRoles: AttendeeRole[];
}

export interface PublicEventBankDetails {
  bankName: string;
  accountName: string;
  accountNumber: string;
  instructions?: string;
}

export interface PublicEventItem {
  id: string;
  slug: string;
  shortCode: string;
  title: string;
  theme?: string | null;
  type: EventType;
  startDate: string;
  endDate: string;
  validDateRange: string;
  venue: string;
  overview?: string | null;
  accommodationInfo?: string | null;
  travelInfo?: string | null;
  coverImage?: CloudinaryAsset | null;
  ticketCategories: PublicTicketCategory[];
  status: EventStatus;
  registrationOpen: boolean;
  popupEnabled: boolean;
  popupDelaySeconds: number;
  allowManualTransfer: boolean;
  bankDetails?: PublicEventBankDetails | null;
}

function getApiOrigin(): string {
  return (process.env.API_INTERNAL_URL ?? 'http://127.0.0.1:4000').replace(/\/$/, '');
}

async function fetchApiJson<T>(
  apiPath: string,
  tags: string[],
  revalidateSeconds = 60,
): Promise<T | null> {
  try {
    const res = await fetch(`${getApiOrigin()}/api/v1${apiPath}`, {
      next: { revalidate: revalidateSeconds, tags },
      signal: AbortSignal.timeout(4000),
    });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  }
}

async function fetchPublicJson<T>(
  path: string,
  tags: string[],
  revalidateSeconds = 60,
): Promise<T | null> {
  return fetchApiJson<T>(`/public${path}`, tags, revalidateSeconds);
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

const FALLBACK_ORGS_COVERAGE: PublicOrgsCoveragePayload = {
  states: NIGERIAN_STATES.map((s) => ({
    id: null,
    name: s.name,
    slug: s.slug,
    code: s.code,
    zone: s.zone,
    fellowshipCount: 0,
    verifiedCount: 0,
  })),
  totals: {
    totalStates: NIGERIAN_STATES.length,
    coveredStates: 0,
    activeFellowships: 0,
    verifiedFellowships: 0,
  },
};

export async function getPublicOrgsCoverage(): Promise<PublicOrgsCoveragePayload> {
  const data = await fetchApiJson<PublicOrgsCoveragePayload>(
    '/orgs/coverage',
    ['public-orgs'],
    60,
  );
  return data ?? FALLBACK_ORGS_COVERAGE;
}

export async function getPublicInstitutionsIndex(): Promise<PublicInstitutionOption[]> {
  const data = await fetchApiJson<{ items: PublicInstitutionOption[] }>(
    '/orgs/institutions/index',
    ['public-orgs'],
    60,
  );
  return data?.items ?? [];
}

export async function getPublicFellowships(params: {
  stateSlug?: string;
  q?: string;
  verified?: boolean;
  page?: number;
  limit?: number;
}): Promise<PublicFellowshipsPayload> {
  const qs = new URLSearchParams();
  if (params.stateSlug?.trim()) qs.set('stateSlug', params.stateSlug.trim().toLowerCase());
  if (params.q?.trim()) qs.set('q', params.q.trim());
  if (params.verified !== undefined) qs.set('verified', String(params.verified));
  if (params.page && params.page > 1) qs.set('page', String(params.page));
  if (params.limit) qs.set('limit', String(params.limit));

  const suffix = qs.toString() ? `?${qs.toString()}` : '';
  const data = await fetchApiJson<PublicFellowshipsPayload>(
    `/orgs/fellowships${suffix}`,
    ['public-orgs'],
    30,
  );

  return (
    data ?? {
      items: [],
      pagination: { page: params.page ?? 1, limit: params.limit ?? 24, total: 0, pages: 1 },
    }
  );
}

export async function getPublicFellowshipById(id: string): Promise<PublicFellowshipItem | null> {
  const data = await fetchApiJson<{ fellowship: PublicFellowshipItem }>(
    `/orgs/fellowships/${encodeURIComponent(id)}`,
    ['public-orgs'],
    30,
  );
  return data?.fellowship ?? null;
}

export async function getPublicEvents(): Promise<PublicEventItem[]> {
  const data = await fetchPublicJson<{ items: PublicEventItem[] }>(
    '/events',
    ['public-events'],
    30,
  );
  return data?.items ?? [];
}

export async function getPublicEventBySlug(slug: string): Promise<PublicEventItem | null> {
  const data = await fetchPublicJson<{ event: PublicEventItem }>(
    `/events/${encodeURIComponent(slug)}`,
    ['public-events'],
    30,
  );
  return data?.event ?? null;
}

export async function getPublicActivePopupEvent(): Promise<PublicEventItem | null> {
  const data = await fetchPublicJson<{ event: PublicEventItem | null }>(
    '/events/active-popup',
    ['public-events'],
    30,
  );
  return data?.event ?? null;
}
