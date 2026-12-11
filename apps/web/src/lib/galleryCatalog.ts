export interface PublicGalleryPhoto {
  readonly id: string;
  readonly src: string;
  readonly alt: string;
  readonly caption: string;
  readonly eventLabel: string;
  readonly objectPosition: string;
  /** Responsive irregular bento grid spans for desktop (12-col x 3-row) and mobile (2-col zero-orphan) */
  readonly gridClass: string;
  /** Mobile aspect ratio class when not driven by desktop row-span */
  readonly mobileAspectClass: string;
}

/**
 * 7-photo irregular editorial gallery using existing NaFFS photography.
 * Drop new images into `public/images/gallery/` and update `src` / captions here to swap seamlessly.
 */
export const PLACEHOLDER_GALLERY_PHOTOS: readonly PublicGalleryPhoto[] = [
  {
    id: 'gallery-1',
    src: '/images/hero/Day 2 Morning -38.webp',
    alt: 'Student taking notes with an open Bible during a morning teaching session',
    caption: 'Grounded in the Word during morning exposition.',
    eventLabel: 'Global Students’ Congress ’25',
    objectPosition: 'center 24%',
    gridClass: 'col-span-2 lg:col-span-5 lg:row-span-2',
    mobileAspectClass: 'aspect-[4/3] lg:aspect-auto',
  },
  {
    id: 'gallery-2',
    src: '/images/hero/Day 1 Night -10.webp',
    alt: 'NaFFS choir members singing joyfully during evening worship',
    caption: 'Voices lifted together in evening worship.',
    eventLabel: 'Day One · Worship Night',
    objectPosition: 'center 22%',
    gridClass: 'col-span-1 lg:col-span-3 lg:row-span-1',
    mobileAspectClass: 'aspect-[4/5] lg:aspect-auto',
  },
  {
    id: 'gallery-3',
    src: '/images/hero/JSC_1789.webp',
    alt: 'Students walking and smiling together across camp grounds',
    caption: 'Brotherhood and joy between sessions.',
    eventLabel: 'Campus Fellowship',
    objectPosition: 'center 25%',
    gridClass: 'col-span-1 lg:col-span-4 lg:row-span-1',
    mobileAspectClass: 'aspect-[4/5] lg:aspect-auto',
  },
  {
    id: 'gallery-4',
    src: '/images/hero/Day 3 Morning-10.webp',
    alt: 'Students praying fervently during a morning intercession session',
    caption: 'Moments of deep intercession for Nigerian campuses.',
    eventLabel: 'Day Three · Morning Prayer',
    objectPosition: 'center 20%',
    gridClass: 'col-span-2 lg:col-span-4 lg:row-span-1',
    mobileAspectClass: 'aspect-[16/10] lg:aspect-auto',
  },
  {
    id: 'gallery-5',
    src: '/images/gallery/Day 2 Morning -41.webp',
    alt: 'Minister smiling warmly with microphone during a joyful morning teaching session',
    caption: 'Joyful, Spirit-filled ministry on stage.',
    eventLabel: 'Day Two · Morning Session',
    objectPosition: 'center 28%',
    gridClass: 'col-span-1 lg:col-span-3 lg:row-span-2',
    mobileAspectClass: 'aspect-[4/5] lg:aspect-auto',
  },
  {
    id: 'gallery-6',
    src: '/images/gallery/Kitchen-25.webp',
    alt: 'Student volunteers in red aprons serving meals together behind the scenes during congress',
    caption: 'Kitchen volunteers caring for the family behind the scenes.',
    eventLabel: 'Day Three · Service & Welfare',
    objectPosition: 'center 32%',
    gridClass: 'col-span-1 lg:col-span-4 lg:row-span-1',
    mobileAspectClass: 'aspect-[4/5] lg:aspect-auto',
  },
  {
    id: 'gallery-7',
    src: '/images/gallery/JSC_1838.webp',
    alt: 'Joyful Foursquare students smiling and waving together outdoors during Day Two of congress',
    caption: 'Warm smiles and friendships across every campus.',
    eventLabel: 'Day Two · Global Students’ Congress ’25',
    objectPosition: 'center 24%',
    gridClass: 'col-span-2 lg:col-span-5 lg:row-span-1',
    mobileAspectClass: 'aspect-[16/10] lg:aspect-auto',
  },
];
