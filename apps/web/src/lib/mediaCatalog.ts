export interface PublicMessageItem {
  id: string;
  slug: string;
  title: string;
  speaker: string;
  event: string;
  dateLabel: string;
  summary: string;
  mediaType: 'audio' | 'video';
  coverImage: {
    src: string;
    alt: string;
    objectPosition: string;
  };
  isFeatured?: boolean;
  isPlaceholder?: boolean;
  audioUrl?: string | null;
  videoUrl?: string | null;
}

/**
 * Placeholder sermon previews backed by real NaFFS Global Students' Congress photography.
 * Matches the Phase 4 Media API contract so live uploaded sermons can swap in cleanly.
 */
export const PLACEHOLDER_SERMON_MESSAGES: readonly PublicMessageItem[] = [
  {
    id: 'gsc-25-eclipsing-glory',
    slug: 'the-carrier-of-gods-greater-glory',
    title: 'The Carrier of God’s Greater Glory',
    speaker: 'Apostle Tolu Agboola · Day Three',
    event: 'Global Students’ Congress ’25',
    dateLabel: 'May 2025',
    summary:
      'A clarion call for Foursquare students across Nigeria to carry the presence, holiness, and transforming power of Christ into every campus and sphere of influence.',
    mediaType: 'audio',
    coverImage: {
      src: '/images/sermon/Day 3 Morning-1.webp',
      alt: 'Minister preaching behind the pulpit during Day Three morning session at Global Students Congress 2025',
      objectPosition: 'center 16%',
    },
    isFeatured: true,
    isPlaceholder: true,
    audioUrl: null,
    videoUrl: null,
  },
  {
    id: 'gsc-25-campus-arena',
    slug: 'leading-your-way-out-of-challenges-to-glory',
    title: 'Leading Your Way Out of Challenges to Glory',
    speaker: 'Pst Mrs Funmi Adekunle',
    event: 'Global Students’ Congress ’25',
    dateLabel: 'May 2025',
    summary:
      'Practical biblical wisdom for staying anchored in faith, integrity, and prayer amid the pressures of university life.',
    mediaType: 'audio',
    coverImage: {
      src: '/images/sermon/Day 2 Morning -34.webp',
      alt: 'Speaker ministering with raised hand during Day Two morning teaching at Global Students Congress 2025',
      objectPosition: 'center 14%',
    },
    isPlaceholder: true,
    audioUrl: null,
    videoUrl: null,
  },
  {
    id: 'gsc-25-charge-generation',
    slug: 'from-glory-to-greater-glory',
    title: 'From Glory to Greater Glory',
    speaker: 'Rev. Sam Aboyeji',
    event: 'Global Students’ Congress ’25',
    dateLabel: 'May 2025',
    summary:
      'An evening exhortation summoning student believers to bold witness, surrendered obedience, and lasting spiritual impact.',
    mediaType: 'audio',
    coverImage: {
      src: '/images/sermon/GSC EVE DAY 3 (6).webp',
      alt: 'Guest pastor preaching with microphone during Day Three evening session at Global Students Congress 2025',
      objectPosition: 'center 18%',
    },
    isPlaceholder: true,
    audioUrl: null,
    videoUrl: null,
  },
  {
    id: 'gsc-25-kingdom-service',
    slug: 'bring-down-the-glory-in-worship',
    title: 'Bring Down the Glory in Worship',
    speaker: 'Pst. Anjolajesu Omotosho',
    event: 'Global Students’ Congress ’25',
    dateLabel: 'May 2025',
    summary:
      'Discovering the power of Spirit-led worship to usher in God’s presence, breakthrough, and revival on campus.',
    mediaType: 'audio',
    coverImage: {
      src: '/images/sermon/Day 3 Morning-35.webp',
      alt: 'Minister teaching intently during Day Three morning session at Global Students Congress 2025',
      objectPosition: 'center 14%',
    },
    isPlaceholder: true,
    audioUrl: null,
    videoUrl: null,
  },
  {
    id: 'gsc-25-stewards-grace',
    slug: 'manifestation-of-gods-glory',
    title: 'Manifestation of God’s Glory',
    speaker: 'Rev. Tunde Oyediran',
    event: 'Global Students’ Congress ’25',
    dateLabel: 'May 2025',
    summary:
      'A powerful message on stewarding God’s grace and anointing to impact your campus, community, and nation for Christ.',
    mediaType: 'audio',
    coverImage: {
      src: '/images/sermon/JSC_1710.webp',
      alt: 'Speaker sharing the Word during Day Two session at Global Students Congress 2025',
      objectPosition: 'center 16%',
    },
    isPlaceholder: true,
    audioUrl: null,
    videoUrl: null,
  },
];
