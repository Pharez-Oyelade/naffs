export type StoryCategoryId =
  'national-gatherings' | 'testimonies' | 'campus-life' | 'leadership' | 'alumni-impact';

export interface StoryCategoryMeta {
  readonly id: 'all' | StoryCategoryId;
  readonly label: string;
}

export interface PublicStoryItem {
  readonly id: string;
  readonly slug: string;
  readonly category: StoryCategoryId;
  readonly categoryLabel: string;
  readonly quote: string;
  readonly summary: string;
  readonly body: readonly string[];
  readonly storyteller: string;
  readonly campus: string;
  readonly state: string;
  readonly layoutVariant: 'lead-photo' | 'light-quote' | 'photo-card' | 'oxblood-quote';
  readonly image?: {
    readonly src: string;
    readonly alt: string;
    readonly objectPosition: string;
  };
  readonly isPlaceholder: boolean;
}

export const STORY_CATEGORIES: readonly StoryCategoryMeta[] = [
  { id: 'all', label: 'All Stories' },
  { id: 'national-gatherings', label: 'National Gatherings' },
  { id: 'testimonies', label: 'Testimonies' },
  { id: 'campus-life', label: 'Campus Life' },
  { id: 'leadership', label: 'Leadership' },
  { id: 'alumni-impact', label: 'Alumni Impact' },
];

/**
 * Placeholder community stories spanning all five fellowship story streams.
 * Designed to swap cleanly onto the future CMS / Stories API without UI rework.
 */
export const PLACEHOLDER_COMMUNITY_STORIES: readonly PublicStoryItem[] = [
  {
    id: 'story-congress-highlight',
    slug: 'four-days-at-global-students-congress',
    category: 'national-gatherings',
    categoryLabel: 'National Gathering Highlight',
    quote: 'Four days at Global Students’ Congress felt like a glimpse of heaven',
    summary:
      'Students travelled across states to worship, pray, and return to their campuses carrying fresh fire and lifelong friendships.',
    body: [
      'Arriving at the national camp grounds after hours on the road with members from our fellowship, the atmosphere of worship immediately washed away every trace of tiredness.',
      'Between the morning scripture expositions, late-night intercession, and conversations with fellow students from other states, God reshaped how we saw our campuses not merely as lecture halls to survive, but as mission fields entrusted to us.',
      'During the Day Two evening altar call, our entire fellowship knelt together praying for coursemattes who did not yet know Christ. Watching students who had never met before join arms in prayer reminded me how much larger the Foursquare family is than any single campus.',
      'Even the quiet moments between sessions mattered, sharing meals, swapping study and ministration notes with others and encouraging freshers who were attending their very first national gathering.',
      'We returned to school with stronger bonds in our fellowship and a renewed hunger to welcome every incoming fresher into this same family.',
    ],
    storyteller: 'Congress Delegate Highlight',
    campus: 'Global Students’ Congress ’25',
    state: 'National Camp Grounds',
    layoutVariant: 'lead-photo',
    image: {
      src: '/images/hero/Day 3 Morning-105.webp',
      alt: 'Smiling NaFFS delegates standing together outdoors during the Global Students Congress',
      objectPosition: 'center 22%',
    },
    isPlaceholder: true,
  },
  {
    id: 'story-freshers-testimony',
    slug: 'first-midweek-bible-study-testimony',
    category: 'testimonies',
    categoryLabel: 'Testimony',
    quote:
      'Walking into my first midweek Bible study changed the entire course of my 100-level year.',
    summary:
      'What began as a hesitant invitation during registration week became the spiritual anchor that carried me through academic pressure and doubt.',
    body: [
      'Moving to a new state for university felt overwhelming. During my first week of clearance, a senior student from the Foursquare fellowship helped me navigate faculty registration and invited me to midweek Bible study.',
      'That evening, studying Scripture with other students who genuinely cared about my faith and studies broke the loneliness I had been carrying. Over the next two semesters, consistent prayer partners and honest discipleship helped me find peace with God and discipline in my coursework.',
      'Today I get to welcome new 100-level students the exact same way someone welcomed me.',
    ],
    storyteller: '300-Level Undergraduate',
    campus: 'University of Ibadan',
    state: 'Oyo State',
    layoutVariant: 'light-quote',
    isPlaceholder: true,
  },
  {
    id: 'story-campus-community',
    slug: 'family-away-from-home-in-zaria',
    category: 'campus-life',
    categoryLabel: 'Campus Experience',
    quote:
      'Every Friday fellowship reminded me I had a real family hundreds of kilometres from home.',
    summary:
      'From exam-season prayers to sharing meals after Sunday service, campus fellowship turned a huge university into home.',
    body: [
      'Being far from home during intense engineering semesters can quickly make you withdraw into yourself. Inside our campus chapter, older students checked in before tests, organized night study tutorials, and prayed with us whenever family or financial burdens felt heavy.',
      'I still remember my first harmattan exam period when power outages made reading exhausting. Three seniors from fellowship invited our 200-level group to study together, shared past questions, and closed every night with a short prayer.',
      'Some of my closest friendships were formed from setting up chairs before service, rehearsals on Saturday afternoons, and singing together during worship.',
      'Year after year, watching new students walk in shyly and leave confident in Christ has shown me what genuine biblical community looks like on a Nigerian campus.',
      'Fellowship gave campus life warmth, laughter, and accountability I will carry after graduation.',
    ],
    storyteller: 'Engineering Student',
    campus: 'Ahmadu Bello University, Zaria',
    state: 'Kaduna State',
    layoutVariant: 'photo-card',
    image: {
      src: '/images/hero/Day 3 Morning-33.webp',
      alt: 'Students worshipping joyfully together in the fellowship auditorium',
      objectPosition: 'center 22%',
    },
    isPlaceholder: true,
  },
  {
    id: 'story-leadership-formation',
    slug: 'leadership-begins-in-quiet-faithfulness',
    category: 'leadership',
    categoryLabel: 'Leadership Experience',
    quote:
      'Serving in my chapter taught me that leadership begins on your knees and in quiet faithfulness.',
    summary:
      'Coordinating prayer units and outreach teams stretched my character, patience, and dependence on the Holy Spirit.',
    body: [
      'When I was called to serve as a fellowhip executive, I felt underqualified. Balancing final-year projects with caring for new believers forced me to learn true stewardship, how to listen well, delegate with trust, and lead by serving first.',
      'Attending the NaFFS Leadership Summit gave me practical mentors and a broader vision of what God is doing across Nigerian campuses. Those lessons still guide how I lead teams today.',
    ],
    storyteller: 'Former Fellowship Executive',
    campus: 'University of Lagos',
    state: 'Lagos State',
    layoutVariant: 'oxblood-quote',
    isPlaceholder: true,
  },
  {
    id: 'story-alumni-impact',
    slug: 'habits-built-in-naffs-anchor-my-career',
    category: 'alumni-impact',
    categoryLabel: 'Alumni Impact',
    quote:
      'The habits of scripture, integrity, and service I built in NaFFS still anchor my career today.',
    summary:
      'Years after graduation, campus discipleship continues to bear fruit in hospital wards, boardrooms, and local churches.',
    body: [
      'People often think student fellowship is just for university days, but the convictions planted in me during NaFFS prayer and leadership trainings are what steady me in medical practice today.',
      'Back at Nsukka, juggling clinical postings with Bible study preparation taught me how to guard quiet time with God even when schedules feel impossible. My mentors never separated excellence in class from devotion in prayer.',
      'Standing for honesty under pressure, showing genuine compassion to patients during exhausting overnight call shifts, and mentoring younger house officers all trace back to what the Lord formed in us on campus.',
      'Whenever I visit my alma mater chapter or join alumni calls with current undergraduates, I am reminded that investing in students is investing in the future of the church and the nation.',
    ],
    storyteller: 'NaFFS Alumnus · Resident Doctor',
    campus: 'University of Nigeria, Nsukka',
    state: 'Enugu State',
    layoutVariant: 'photo-card',
    image: {
      src: '/images/hero/Day 1 Night -6.webp',
      alt: 'Fellowship delegates listening attentively together during an evening session',
      objectPosition: 'center 22%',
    },
    isPlaceholder: true,
  },
];
