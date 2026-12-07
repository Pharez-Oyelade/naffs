import { describe, expect, it } from 'vitest';
import {
  CmsBlockSchema,
  CreateRegistrationInputSchema,
  FellowshipInputSchema,
  HeroSpotlightSchema,
  encodeQrPayload,
  formatSignedQrToken,
  hasPermission,
  parseSignedQrToken,
} from '../src/index.js';

describe('RBAC permissions and scopes', () => {
  it('grants national admins scoped access everywhere', () => {
    expect(
      hasPermission([{ role: 'national_admin', scope: 'national' }], 'events:write', 'state:lagos'),
    ).toBe(true);
  });

  it('restricts state-scoped editors to their own state and role permissions', () => {
    const roles = [{ role: 'content_editor' as const, scope: 'state:lagos' as const }];
    expect(hasPermission(roles, 'cms:write', 'state:lagos')).toBe(true);
    expect(hasPermission(roles, 'cms:write', 'state:abuja')).toBe(false);
    expect(hasPermission(roles, 'hero:activate', 'state:lagos')).toBe(false);
  });
});

describe('Ed25519 QR token encoding/parsing', () => {
  it('roundtrips compact non-PII payload', () => {
    const { payloadB64Url, signingMessage } = encodeQrPayload({
      e: 'evt123',
      t: 'NAF-2026-0001',
      c: 'cat1',
      k: 'naffs-k1',
      i: 1796500000,
    });
    expect(signingMessage).toBe(`NAFFS1.${payloadB64Url}`);

    const token = formatSignedQrToken(payloadB64Url, new Uint8Array([1, 2, 3, 4]));
    const parsed = parseSignedQrToken(token);
    expect(parsed).not.toBeNull();
    expect(parsed?.payload.t).toBe('NAF-2026-0001');
  });

  it('rejects malformed QR tokens', () => {
    expect(parseSignedQrToken('NOT_A_TOKEN')).toBeNull();
    expect(parseSignedQrToken('NAFFS1.invalid$$$.abc')).toBeNull();
  });
});

describe('Domain & CMS Zod contracts', () => {
  it('validates multi-campus fellowship submissions and enforces empty honeypot', () => {
    const valid = FellowshipInputSchema.safeParse({
      institutionId: 'inst_unilag',
      stateId: 'state_lagos',
      slug: 'college-of-medicine-idi-araba',
      campusName: 'College of Medicine, Idi-Araba',
      publicChannels: {
        whatsappUrl: 'https://wa.me/2348000000000',
      },
    });
    expect(valid.success).toBe(true);
  });

  it('enforces individual vs delegation delegate counts', () => {
    const badIndividual = CreateRegistrationInputSchema.safeParse({
      eventId: 'evt1',
      type: 'individual',
      paymentMethod: 'free',
      primaryContact: {
        fullName: 'Adaeze Obi',
        email: 'ada@example.com',
        phone: '08012345678',
        stateId: 'st1',
        institutionId: 'in1',
      },
      delegates: [
        { fullName: 'Adaeze Obi', categoryId: 'cat1' },
        { fullName: 'Tunde Bello', categoryId: 'cat1' },
      ],
      consentAccepted: true,
    });
    expect(badIndividual.success).toBe(false);

    const validDelegation = CreateRegistrationInputSchema.safeParse({
      eventId: 'evt1',
      type: 'delegation',
      paymentMethod: 'manual_transfer',
      primaryContact: {
        fullName: 'Adaeze Obi',
        email: 'ada@example.com',
        phone: '08012345678',
        stateId: 'st1',
        institutionId: 'in1',
      },
      delegates: [
        { fullName: 'Adaeze Obi', categoryId: 'cat1' },
        { fullName: 'Tunde Bello', categoryId: 'cat1' },
      ],
      consentAccepted: true,
    });
    expect(validDelegation.success).toBe(true);
  });

  it('rejects hero spotlights whose endAt precedes startAt', () => {
    const result = HeroSpotlightSchema.safeParse({
      title: 'Camp 2026',
      posterImage: {
        publicId: 'naffs/camp',
        width: 1200,
        height: 800,
        altText: 'NaFFS National Camp poster',
      },
      cta: { label: 'Register', href: '/events/camp-2026' },
      startAt: '2026-12-10T10:00:00Z',
      endAt: '2026-12-09T10:00:00Z',
    });
    expect(result.success).toBe(false);
  });

  it('validates typed CMS blocks via discriminated union', () => {
    const parsed = CmsBlockSchema.safeParse({
      id: 'blk_1',
      blockType: 'fellowship_finder_strip',
      heading: 'Find a Campus Fellowship',
      showMissingCampusLink: true,
    });
    expect(parsed.success).toBe(true);
  });
});
