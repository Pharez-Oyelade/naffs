import type { CmsBlock, HeroConfig, SiteSettingsInput } from '../schemas/cms.js';

export const DEFAULT_SITE_SETTINGS: SiteSettingsInput = {
  organizationName: 'National Fellowship of Foursquare Students',
  shortName: 'NaFFS',
  tagline: 'Connecting Foursquare student fellowships across campuses in Nigeria.',
  navLinks: [
    { label: 'Home', href: '/' },
    { label: 'Events', href: '/events' },
    { label: 'Fellowships', href: '/fellowships' },
    { label: 'Media', href: '/media' },
    { label: 'About', href: '/about' },
    { label: 'Leadership', href: '/leadership' },
  ],
  footerLinks: [
    { label: 'Events', href: '/events' },
    { label: 'Find a Fellowship', href: '/fellowships' },
    { label: 'Message Library', href: '/media' },
    { label: 'About NaFFS', href: '/about' },
    { label: 'Leadership', href: '/leadership' },
    { label: 'Admin Portal', href: '/admin' },
  ],
  socials: {},
};

export const DEFAULT_HERO_CONFIG: HeroConfig = {
  eyebrow: 'National Fellowship of Foursquare Students',
  headline: 'Find Your Place. Develop your gifts. Become part of the mission.',
  subheadline:
    'The national fellowship of Foursquare students, connecting campuses across Nigeria through faith, leadership and service.',
  primaryCta: { label: 'About NaFFS', href: '/about' },
  secondaryCta: { label: 'National Leadership', href: '/leadership' },
};

export const DEFAULT_HOME_BLOCKS: CmsBlock[] = [
  {
    id: 'home-stats',
    blockType: 'stats_band',
    heading: 'National Reach (Provisional Sample)',
    items: [
      { label: 'States & FCT Covered', value: '37', note: 'Seeded nationwide directory' },
      { label: 'Check-In Verification', value: '<100ms', note: 'Offline-first Ed25519 QR' },
      { label: 'Core Modules', value: '4', note: 'Fellowships · Events · Media · Journal' },
    ],
  },
  {
    id: 'home-finder-strip',
    blockType: 'fellowship_finder_strip',
    heading: 'Find a Fellowship on Your Campus',
    subheading:
      'Search by state and institution to view verified meeting times, venues, and direct fellowship contacts.',
    showMissingCampusLink: true,
  },
  {
    id: 'home-events',
    blockType: 'featured_events',
    heading: 'Upcoming National & Zonal Events',
    maxItems: 3,
  },
  {
    id: 'home-media',
    blockType: 'media_highlights',
    heading: 'Media Highlights & Messages',
    maxItems: 4,
  },
  {
    id: 'home-journal',
    blockType: 'journal_strip',
    heading: 'From the NaFFS Journal',
    maxItems: 3,
  },
  {
    id: 'home-cta',
    blockType: 'cta_banner',
    eyebrow: 'Campus Coordination',
    heading: 'Is Your Campus Fellowship Listed?',
    body: 'Admins can verify campus details, import verified lists, and schedule upcoming campaign spotlights from the NaFFS Admin Console.',
    primaryCta: { label: 'Open Admin Portal', href: '/admin' },
    secondaryCta: { label: 'Learn More', href: '/about' },
    tone: 'navy',
  },
];

export const DEFAULT_ABOUT_BLOCKS: CmsBlock[] = [
  {
    id: 'about-intro',
    blockType: 'rich_text',
    heading: 'About the National Fellowship (Sample Content)',
    body: {
      type: 'doc',
      content: [
        {
          type: 'paragraph',
          content: [
            {
              type: 'text',
              text: 'This page is powered by the NaFFS Typed Section-Block CMS. Replace this provisional overview from /admin/cms once leadership approves official historical and mission copy.',
            },
          ],
        },
      ],
    },
  },
  {
    id: 'about-milestones',
    blockType: 'milestone_timeline',
    heading: 'Key Milestones (Sample)',
    items: [
      {
        year: 'Foundation',
        title: 'Campus Fellowships Across Institutions',
        description:
          'Establishing student fellowships across Nigerian universities, polytechnics, and colleges.',
      },
      {
        year: 'Digital Platform',
        title: 'Unified Directory, Ticketing & Media Archive',
        description:
          'Connecting new students to local chapters and supporting low-bandwidth event coordination.',
      },
    ],
  },
  {
    id: 'about-faq',
    blockType: 'faq_accordion',
    heading: 'Frequently Asked Questions',
    items: [
      {
        question: 'How do I find a fellowship in my institution?',
        answer:
          'Use the Find Your Fellowship directory to filter by state and institution, view meeting venues, and reach approved fellowship channels directly.',
      },
      {
        question: 'How do event tickets work at venues with weak mobile network?',
        answer:
          'Event QR tickets carry compact Ed25519 signatures verified offline by check-in officers, ensuring fast gate entry even when mobile networks are congested.',
      },
    ],
  },
];

export const DEFAULT_LEADERSHIP_BLOCKS: CmsBlock[] = [
  {
    id: 'leadership-grid',
    blockType: 'leadership_grid',
    heading: 'National Leadership (Sample Placeholder)',
    subtitle:
      'Update official executive profiles and portraits from the CMS module once confirmed.',
    members: [
      {
        name: 'National President (Sample)',
        office: 'National Executive Council',
        tenure: 'Current Tenure',
        bio: 'Provisional placeholder entry awaiting leadership-approved bio and portrait.',
      },
      {
        name: 'National Secretary (Sample)',
        office: 'National Secretariat',
        tenure: 'Current Tenure',
        bio: 'Provisional placeholder entry awaiting leadership-approved bio and portrait.',
      },
    ],
  },
];
