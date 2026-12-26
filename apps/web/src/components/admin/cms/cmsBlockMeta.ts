import type { CmsBlock, TipTapDoc, TipTapNode } from '@naffs/shared';

export type CmsBlockCategory = 'content' | 'dynamic';

export interface CmsBlockMeta {
  type: CmsBlock['blockType'];
  label: string;
  shortDescription: string;
  category: CmsBlockCategory;
  createDefault: () => CmsBlock;
}

function makeBlockId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

export const CMS_BLOCK_CATALOG: readonly CmsBlockMeta[] = [
  {
    type: 'leadership_grid',
    label: 'Leadership Roster',
    shortDescription: 'Display national executives or team members with office, tenure, optional bio, and photo.',
    category: 'content',
    createDefault: () => ({
      id: makeBlockId('leadership'),
      blockType: 'leadership_grid',
      heading: 'National Executive Council',
      subtitle: 'Current national officers serving across campuses.',
      members: [{ name: '', office: '', tenure: '' }],
    }),
  },
  {
    type: 'rich_text',
    label: 'Rich Text Section',
    shortDescription: 'Multi-paragraph copy with optional subheadings, bullet lists, and pull quotes.',
    category: 'content',
    createDefault: () => ({
      id: makeBlockId('text'),
      blockType: 'rich_text',
      heading: 'Section Heading',
      body: {
        type: 'doc',
        content: [
          {
            type: 'paragraph',
            content: [{ type: 'text', text: '' }],
          },
        ],
      },
    }),
  },
  {
    type: 'stats_band',
    label: 'Key Numbers Band',
    shortDescription: 'Highlight 1 to 6 key figures such as states covered, campuses, or attendance.',
    category: 'content',
    createDefault: () => ({
      id: makeBlockId('stats'),
      blockType: 'stats_band',
      heading: 'Key Numbers',
      items: [{ value: '37', label: 'States & FCT Covered', note: 'Nationwide presence' }],
    }),
  },
  {
    type: 'milestone_timeline',
    label: 'History & Milestones',
    shortDescription: 'Chronological list of years, eras, and defining fellowship milestones.',
    category: 'content',
    createDefault: () => ({
      id: makeBlockId('timeline'),
      blockType: 'milestone_timeline',
      heading: 'Our History',
      items: [{ year: '2026', title: 'Milestone Title', description: 'Short summary of this milestone.' }],
    }),
  },
  {
    type: 'faq_accordion',
    label: 'FAQ Accordion',
    shortDescription: 'Expandable list of frequently asked questions and answers.',
    category: 'content',
    createDefault: () => ({
      id: makeBlockId('faq'),
      blockType: 'faq_accordion',
      heading: 'Frequently Asked Questions',
      items: [{ question: '', answer: '' }],
    }),
  },
  {
    type: 'cta_banner',
    label: 'Call-to-Action Banner',
    shortDescription: 'Highlighted band with headline, short body copy, and up to two action buttons.',
    category: 'content',
    createDefault: () => ({
      id: makeBlockId('cta'),
      blockType: 'cta_banner',
      eyebrow: '',
      heading: 'Get Involved',
      body: '',
      primaryCta: { label: 'Find a Fellowship', href: '/fellowships' },
      tone: 'navy',
    }),
  },
  {
    type: 'hero_structured',
    label: 'Hero Banner Slot',
    shortDescription: 'Displays the main hero configured in Hero Manager, with optional spotlight overlay.',
    category: 'dynamic',
    createDefault: () => ({
      id: makeBlockId('hero'),
      blockType: 'hero_structured',
      variant: 'default',
      showSpotlightSlot: true,
    }),
  },
  {
    type: 'fellowship_finder_strip',
    label: 'Fellowship Finder Strip',
    shortDescription: 'Interactive prompt helping visitors search for a campus fellowship by state.',
    category: 'dynamic',
    createDefault: () => ({
      id: makeBlockId('finder'),
      blockType: 'fellowship_finder_strip',
      heading: 'Find a Fellowship on Your Campus',
      subheading: 'Search by state and institution to view meeting times and contacts.',
      showMissingCampusLink: true,
    }),
  },
  {
    type: 'featured_events',
    label: 'Upcoming Events Feed',
    shortDescription: 'Automatically displays upcoming published national and zonal events.',
    category: 'dynamic',
    createDefault: () => ({
      id: makeBlockId('events'),
      blockType: 'featured_events',
      heading: 'Upcoming National & Zonal Events',
      maxItems: 3,
    }),
  },
  {
    type: 'media_highlights',
    label: 'Media Highlights Feed',
    shortDescription: 'Automatically pulls featured video clips, spotlights, and recaps from Media Hub.',
    category: 'dynamic',
    createDefault: () => ({
      id: makeBlockId('media'),
      blockType: 'media_highlights',
      heading: 'Media Highlights',
      maxItems: 4,
    }),
  },
  {
    type: 'latest_sermons',
    label: 'Latest Messages Feed',
    shortDescription: 'Automatically lists the newest published audio sermons from Media Hub.',
    category: 'dynamic',
    createDefault: () => ({
      id: makeBlockId('sermons'),
      blockType: 'latest_sermons',
      heading: 'Latest Messages',
      maxItems: 3,
    }),
  },
  {
    type: 'gallery_preview',
    label: 'Photo Gallery Preview',
    shortDescription: 'Automatically previews featured photos from published Media Hub albums.',
    category: 'dynamic',
    createDefault: () => ({
      id: makeBlockId('gallery'),
      blockType: 'gallery_preview',
      heading: 'Photo Gallery',
      maxItems: 4,
    }),
  },
  {
    type: 'journal_strip',
    label: 'Journal Articles Strip',
    shortDescription: 'Automatically showcases recent published articles from the NaFFS Journal.',
    category: 'dynamic',
    createDefault: () => ({
      id: makeBlockId('journal'),
      blockType: 'journal_strip',
      heading: 'From the NaFFS Journal',
      maxItems: 3,
    }),
  },
] as const;

export const CMS_BLOCK_META_BY_TYPE: Record<CmsBlock['blockType'], CmsBlockMeta> =
  CMS_BLOCK_CATALOG.reduce(
    (acc, item) => {
      acc[item.type] = item;
      return acc;
    },
    {} as Record<CmsBlock['blockType'], CmsBlockMeta>,
  );

export function getBlockSummary(block: CmsBlock): string {
  switch (block.blockType) {
    case 'leadership_grid': {
      const count = block.members.length;
      const withPhotos = block.members.filter((m) => Boolean(m.photo?.publicId)).length;
      if (count === 0) return 'No executives added yet';
      const base = `${count} ${count === 1 ? 'executive' : 'executives'}`;
      return withPhotos > 0 ? `${base} · ${withPhotos} with photos` : base;
    }
    case 'stats_band':
      return `${block.items.length} ${block.items.length === 1 ? 'metric' : 'metrics'}`;
    case 'milestone_timeline':
      return `${block.items.length} ${block.items.length === 1 ? 'milestone' : 'milestones'}`;
    case 'faq_accordion':
      return `${block.items.length} ${block.items.length === 1 ? 'question' : 'questions'}`;
    case 'cta_banner':
      return `Primary button: ${block.primaryCta.label || 'Untitled'}`;
    case 'rich_text': {
      const text = tipTapToPlainText(block.body).trim();
      if (!text) return 'Empty text section';
      return text.length > 72 ? `${text.slice(0, 72)}…` : text;
    }
    case 'hero_structured':
      return `${block.variant === 'compact' ? 'Compact' : 'Default'} hero${block.showSpotlightSlot ? ' · Spotlight enabled' : ''}`;
    case 'fellowship_finder_strip':
      return block.showMissingCampusLink ? 'Includes missing-campus prompt' : 'Campus directory search';
    case 'featured_events':
    case 'media_highlights':
    case 'latest_sermons':
    case 'gallery_preview':
    case 'journal_strip':
      return `Dynamic feed · up to ${block.maxItems} items`;
  }
}

export function getBlockDisplayTitle(block: CmsBlock): string {
  if ('heading' in block && block.heading && block.heading.trim()) {
    return block.heading.trim();
  }
  return CMS_BLOCK_META_BY_TYPE[block.blockType].label;
}

export function getPublicPathForSlug(slug: string): string {
  if (slug === 'home') return '/';
  if (slug === 'about' || slug === 'leadership') return `/${slug}`;
  return `/p/${slug}`;
}

export function getFriendlyPageLabel(slug: string, title?: string): string {
  if (title && title.trim()) return title.trim();
  if (slug === 'home') return 'Home';
  if (slug === 'about') return 'About NaFFS';
  if (slug === 'leadership') return 'National Leadership';
  return slug
    .split('-')
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');
}

export function slugifyPageTitle(raw: string): string {
  return raw
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64);
}

/**
 * Extracts plain text (with simple markdown-like markers for headings, bullets, and quotes)
 * from a TipTap document for straightforward form editing.
 */
function extractInlineText(nodes: TipTapNode[] | undefined): string {
  if (!nodes) return '';
  return nodes
    .map((node) => {
      if (node.type === 'text') return node.text ?? '';
      if (node.type === 'hardBreak') return '\n';
      return extractInlineText(node.content);
    })
    .join('');
}

export function tipTapToPlainText(doc: TipTapDoc): string {
  const blocks: string[] = [];
  for (const node of doc.content ?? []) {
    if (node.type === 'heading') {
      const level = Number(node.attrs?.level ?? 2);
      const prefix = level <= 2 ? '## ' : '### ';
      blocks.push(`${prefix}${extractInlineText(node.content)}`);
    } else if (node.type === 'bulletList') {
      const lines = (node.content ?? []).map((li) => `- ${extractInlineText(li.content).trim()}`);
      if (lines.length > 0) blocks.push(lines.join('\n'));
    } else if (node.type === 'orderedList') {
      const lines = (node.content ?? []).map(
        (li, idx) => `${idx + 1}. ${extractInlineText(li.content).trim()}`,
      );
      if (lines.length > 0) blocks.push(lines.join('\n'));
    } else if (node.type === 'blockquote') {
      const lines = extractInlineText(node.content)
        .split('\n')
        .map((line) => `> ${line}`);
      blocks.push(lines.join('\n'));
    } else {
      blocks.push(extractInlineText(node.content));
    }
  }
  return blocks.join('\n\n');
}

export function plainTextToTipTap(text: string): TipTapDoc {
  const rawChunks = text
    .replace(/\r\n/g, '\n')
    .split(/\n{2,}/)
    .map((chunk) => chunk.trim())
    .filter(Boolean);

  if (rawChunks.length === 0) {
    return { type: 'doc', content: [] };
  }

  const content: TipTapNode[] = rawChunks.map((chunk) => {
    const lines = chunk.split('\n').map((l) => l.trimEnd());

    if (lines.length === 1 && lines[0]?.startsWith('### ')) {
      return {
        type: 'heading',
        attrs: { level: 3 },
        content: [{ type: 'text', text: lines[0].slice(4).trim() }],
      };
    }

    if (lines.length === 1 && lines[0]?.startsWith('## ')) {
      return {
        type: 'heading',
        attrs: { level: 2 },
        content: [{ type: 'text', text: lines[0].slice(3).trim() }],
      };
    }

    if (lines.every((l) => /^[-*]\s+/.test(l))) {
      return {
        type: 'bulletList',
        content: lines.map((l) => ({
          type: 'listItem',
          content: [
            {
              type: 'paragraph',
              content: [{ type: 'text', text: l.replace(/^[-*]\s+/, '').trim() }],
            },
          ],
        })),
      };
    }

    if (lines.every((l) => /^\d+\.\s+/.test(l))) {
      return {
        type: 'orderedList',
        content: lines.map((l) => ({
          type: 'listItem',
          content: [
            {
              type: 'paragraph',
              content: [{ type: 'text', text: l.replace(/^\d+\.\s+/, '').trim() }],
            },
          ],
        })),
      };
    }

    if (lines.every((l) => l.startsWith('> '))) {
      return {
        type: 'blockquote',
        content: [
          {
            type: 'paragraph',
            content: [
              {
                type: 'text',
                text: lines.map((l) => l.slice(2).trim()).join(' '),
              },
            ],
          },
        ],
      };
    }

    const inlineNodes: TipTapNode[] = [];
    lines.forEach((line, idx) => {
      if (idx > 0) inlineNodes.push({ type: 'hardBreak' });
      if (line) inlineNodes.push({ type: 'text', text: line });
    });

    return {
      type: 'paragraph',
      content: inlineNodes.length > 0 ? inlineNodes : [{ type: 'text', text: chunk }],
    };
  });

  return { type: 'doc', content };
}

export type BulkImportOrder = 'name-first' | 'office-first';

export interface ParsedExecutiveEntry {
  name: string;
  office: string;
  tenure?: string;
}

/**
 * Parses lines like "John Doe - National President" or "National President: John Doe"
 * into structured executive roster entries.
 */
export function parseExecutiveRosterText(
  rawText: string,
  order: BulkImportOrder,
  defaultTenure?: string,
): ParsedExecutiveEntry[] {
  const tenure = defaultTenure?.trim() || undefined;
  const entries: ParsedExecutiveEntry[] = [];

  for (const rawLine of rawText.replace(/\r\n/g, '\n').split('\n')) {
    const cleaned = rawLine
      .trim()
      .replace(/^[-*•]\s*/, '')
      .replace(/^\d+[.)]\s*/, '')
      .trim();
    if (!cleaned) continue;

    // Split on tab, pipe, em/en dash, colon, or " - "
    const sepMatch = cleaned.match(/\t|\s*\|\s*|\s+[–—-]\s+|\s*:\s*/);
    if (!sepMatch || sepMatch.index === undefined) continue;

    const left = cleaned.slice(0, sepMatch.index).trim();
    const right = cleaned.slice(sepMatch.index + sepMatch[0].length).trim();
    if (!left || !right) continue;

    const name = order === 'name-first' ? left : right;
    const office = order === 'name-first' ? right : left;

    entries.push({
      name: name.slice(0, 100),
      office: office.slice(0, 100),
      ...(tenure ? { tenure: tenure.slice(0, 40) } : {}),
    });
  }

  return entries;
}

export type PageStarterTemplate = 'blank' | 'leadership' | 'content-faq' | 'campaign';

export function buildStarterBlocks(template: PageStarterTemplate, pageTitle: string): CmsBlock[] {
  switch (template) {
    case 'leadership':
      return [
        {
          id: makeBlockId('leadership'),
          blockType: 'leadership_grid',
          heading: pageTitle || 'National Executive Council',
          subtitle: 'Current national officers serving across campuses.',
          members: [{ name: '', office: '', tenure: '' }],
        },
      ];
    case 'content-faq':
      return [
        {
          id: makeBlockId('text'),
          blockType: 'rich_text',
          heading: pageTitle || 'Overview',
          body: plainTextToTipTap('Write your page overview here.'),
        },
        {
          id: makeBlockId('faq'),
          blockType: 'faq_accordion',
          heading: 'Frequently Asked Questions',
          items: [{ question: 'Sample question?', answer: 'Add a clear answer here.' }],
        },
      ];
    case 'campaign':
      return [
        {
          id: makeBlockId('cta'),
          blockType: 'cta_banner',
          eyebrow: 'Featured Initiative',
          heading: pageTitle || 'Join the Mission',
          body: 'Share a short summary and invite visitors to take action.',
          primaryCta: { label: 'Learn More', href: '/events' },
          tone: 'navy',
        },
        {
          id: makeBlockId('stats'),
          blockType: 'stats_band',
          heading: 'Impact Snapshot',
          items: [{ value: '37', label: 'States & FCT', note: 'Nationwide fellowship network' }],
        },
      ];
    case 'blank':
    default:
      return [];
  }
}
