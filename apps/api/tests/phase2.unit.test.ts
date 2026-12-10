import request from 'supertest';
import { describe, expect, it } from 'vitest';
import {
  buildCloudinaryImageUrl,
  buildCloudinarySrcSet,
  DEFAULT_HERO_CONFIG,
  DEFAULT_HOME_BLOCKS,
  DEFAULT_SITE_SETTINGS,
  hasPermission,
  HeroConfigSchema,
} from '@naffs/shared';
import { createApp } from '../src/app.js';
import { intervalsOverlap, isSpotlightActiveAt } from '../src/modules/hero/hero.service.js';

describe('Phase 2 CMS & Hero Manager v2 Logic & Security Guardrails', () => {
  it('evaluates half-open spotlight schedule intervals accurately (back-to-back allowed, overlap rejected)', () => {
    const first = {
      startAt: new Date('2026-12-10T08:00:00Z'),
      endAt: new Date('2026-12-15T08:00:00Z'),
    };
    const backToBack = {
      startAt: new Date('2026-12-15T08:00:00Z'),
      endAt: new Date('2026-12-20T08:00:00Z'),
    };
    const overlapping = {
      startAt: new Date('2026-12-14T23:59:00Z'),
      endAt: new Date('2026-12-18T00:00:00Z'),
    };

    expect(intervalsOverlap(first, backToBack)).toBe(false);
    expect(intervalsOverlap(first, overlapping)).toBe(true);
    expect(intervalsOverlap(overlapping, first)).toBe(true);
  });

  it('determines active spotlight strictly at read time for approved items only', () => {
    const startAt = new Date('2026-12-10T10:00:00Z');
    const endAt = new Date('2026-12-10T12:00:00Z');

    expect(isSpotlightActiveAt({ status: 'approved', startAt, endAt }, new Date('2026-12-10T09:59:59Z'))).toBe(false);
    expect(isSpotlightActiveAt({ status: 'approved', startAt, endAt }, new Date('2026-12-10T10:00:00Z'))).toBe(true);
    expect(isSpotlightActiveAt({ status: 'approved', startAt, endAt }, new Date('2026-12-10T11:59:59Z'))).toBe(true);
    expect(isSpotlightActiveAt({ status: 'approved', startAt, endAt }, new Date('2026-12-10T12:00:00Z'))).toBe(false);
    expect(isSpotlightActiveAt({ status: 'draft', startAt, endAt }, new Date('2026-12-10T11:00:00Z'))).toBe(false);
    expect(isSpotlightActiveAt({ status: 'archived', startAt, endAt }, new Date('2026-12-10T11:00:00Z'))).toBe(false);
  });

  it('allows content_editor to draft hero/CMS content while restricting hero:activate and cms:publish', () => {
    const editorRoles = [{ role: 'content_editor' as const, scope: 'national' as const }];
    const nationalRoles = [{ role: 'national_admin' as const, scope: 'national' as const }];

    expect(hasPermission(editorRoles, 'hero:write')).toBe(true);
    expect(hasPermission(editorRoles, 'hero:activate')).toBe(false);
    expect(hasPermission(editorRoles, 'cms:write')).toBe(true);
    expect(hasPermission(editorRoles, 'cms:publish')).toBe(false);

    expect(hasPermission(nationalRoles, 'hero:activate')).toBe(true);
    expect(hasPermission(nationalRoles, 'cms:publish')).toBe(true);
  });

  it('builds responsive Cloudinary f_auto,q_auto delivery URLs and preserves external/local paths', () => {
    const url = buildCloudinaryImageUrl('naffs-cloud', 'naffs/hero/camp2026', { width: 1200 });
    expect(url).toBe('https://res.cloudinary.com/naffs-cloud/image/upload/f_auto,q_auto,w_1200,c_limit/naffs/hero/camp2026');

    const srcSet = buildCloudinarySrcSet('naffs-cloud', 'naffs/hero/camp2026', [480, 1200]);
    expect(srcSet).toContain('w_480,c_limit/naffs/hero/camp2026 480w');
    expect(srcSet).toContain('w_1200,c_limit/naffs/hero/camp2026 1200w');

    expect(buildCloudinaryImageUrl('naffs-cloud', 'https://example.com/img.webp')).toBe(
      'https://example.com/img.webp',
    );
    expect(buildCloudinaryImageUrl('naffs-cloud', '/local/banner.svg')).toBe('/local/banner.svg');
  });

  it('protects admin CMS and Hero endpoints from unauthenticated access', async () => {
    const { app } = createApp();

    const cmsPagesRes = await request(app).get('/api/v1/admin/cms/pages');
    expect(cmsPagesRes.status).toBe(401);

    const cmsPublishRes = await request(app).post('/api/v1/admin/cms/pages/home/publish').send({});
    expect(cmsPublishRes.status).toBe(401);

    const heroConfigRes = await request(app).get('/api/v1/admin/hero/config');
    expect(heroConfigRes.status).toBe(401);

    const heroApproveRes = await request(app)
      .post('/api/v1/admin/hero/spotlights/507f1f77bcf86cd799439011/approve')
      .send({});
    expect(heroApproveRes.status).toBe(401);

    expect(DEFAULT_SITE_SETTINGS.shortName).toBe('NaFFS');
    expect(DEFAULT_HERO_CONFIG.primaryCta.href).toBe('/about');
    expect(DEFAULT_HOME_BLOCKS.length).toBeGreaterThan(0);
  });

  it('validates hero slides count (0 or 4-8) and aspect-ratio bounds (0.55-2.0)', () => {
    const makeSlide = (idx: number, width = 1200, height = 800) => ({
      id: `slide-${idx}`,
      image: {
        publicId: `naffs/hero/photo-${idx}`,
        width,
        height,
        altText: `Fellowship moment ${idx}`,
      },
    });

    // 0 slides (uses built-in defaults) is valid
    expect(HeroConfigSchema.safeParse({ ...DEFAULT_HERO_CONFIG, slides: [] }).success).toBe(true);

    // 1-3 slides are rejected
    expect(
      HeroConfigSchema.safeParse({
        ...DEFAULT_HERO_CONFIG,
        slides: [makeSlide(1), makeSlide(2), makeSlide(3)],
      }).success,
    ).toBe(false);

    // 4-8 slides with mixed landscape (3:2) & portrait (2:3) ratios are valid
    expect(
      HeroConfigSchema.safeParse({
        ...DEFAULT_HERO_CONFIG,
        slides: [
          makeSlide(1, 6000, 4000),
          makeSlide(2, 5000, 4000),
          makeSlide(3, 4000, 6000),
          makeSlide(4, 6000, 4000),
        ],
      }).success,
    ).toBe(true);

    // 9 slides exceed max cap
    expect(
      HeroConfigSchema.safeParse({
        ...DEFAULT_HERO_CONFIG,
        slides: Array.from({ length: 9 }, (_, i) => makeSlide(i + 1)),
      }).success,
    ).toBe(false);

    // Extreme aspect ratio (> 2.0 or < 0.55) is rejected
    expect(
      HeroConfigSchema.safeParse({
        ...DEFAULT_HERO_CONFIG,
        slides: [makeSlide(1, 3000, 500), makeSlide(2), makeSlide(3), makeSlide(4)],
      }).success,
    ).toBe(false);
  });
});
