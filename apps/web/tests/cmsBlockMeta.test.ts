import { describe, expect, it } from 'vitest';
import { CmsBlockSchema, TipTapDocSchema } from '@naffs/shared';
import {
  CMS_BLOCK_CATALOG,
  buildStarterBlocks,
  getPublicPathForSlug,
  parseExecutiveRosterText,
  plainTextToTipTap,
  slugifyPageTitle,
  tipTapToPlainText,
} from '@/components/admin/cms/cmsBlockMeta';

describe('cmsBlockMeta helpers', () => {
  it('parses bulk executive lists in office-first and name-first formats', () => {
    const raw = `
      1. National President: Bro. John Doe
      2. General Secretary - Sis. Jane Smith
      - Financial Secretary | Bro. David Okonkwo
    `;

    const officeFirst = parseExecutiveRosterText(raw, 'office-first', '2025/2026');
    expect(officeFirst).toEqual([
      { name: 'Bro. John Doe', office: 'National President', tenure: '2025/2026' },
      { name: 'Sis. Jane Smith', office: 'General Secretary', tenure: '2025/2026' },
      { name: 'Bro. David Okonkwo', office: 'Financial Secretary', tenure: '2025/2026' },
    ]);

    const nameFirst = parseExecutiveRosterText('Bro. Samuel Adeyemi - National President', 'name-first');
    expect(nameFirst).toEqual([{ name: 'Bro. Samuel Adeyemi', office: 'National President' }]);
  });

  it('converts plain text with headings, bullets, and quotes to valid TipTap JSON and back', () => {
    const source = [
      '## Our Mission',
      'Connecting Foursquare students nationwide.',
      '- Campus fellowships\n- Annual congress',
      '> Jesus Christ the Same Yesterday, Today, and Forever.',
    ].join('\n\n');

    const doc = plainTextToTipTap(source);
    expect(TipTapDocSchema.safeParse(doc).success).toBe(true);
    expect(tipTapToPlainText(doc)).toBe(source);
  });

  it('generates clean URL slugs and public paths', () => {
    expect(slugifyPageTitle('National Constitution & Bye-Laws!')).toBe(
      'national-constitution-bye-laws',
    );
    expect(getPublicPathForSlug('home')).toBe('/');
    expect(getPublicPathForSlug('about')).toBe('/about');
    expect(getPublicPathForSlug('leadership')).toBe('/leadership');
    expect(getPublicPathForSlug('constitution')).toBe('/p/constitution');
  });

  it('produces schema-valid starter blocks for non-empty templates', () => {
    for (const template of ['content-faq', 'campaign'] as const) {
      const blocks = buildStarterBlocks(template, 'Sample Page');
      expect(blocks.length).toBeGreaterThan(0);
      for (const block of blocks) {
        expect(CmsBlockSchema.safeParse(block).success).toBe(true);
      }
    }
    expect(buildStarterBlocks('blank', 'Empty')).toEqual([]);
  });

  it('covers all 13 CMS block types in the catalog', () => {
    expect(CMS_BLOCK_CATALOG).toHaveLength(13);
  });
});
