import { generateKeyPairSync, sign as nodeCryptoSign } from 'node:crypto';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  encodeQrPayload,
  formatSignedQrToken,
  QR_TOKEN_PREFIX,
} from '@naffs/shared';
import {
  buildInstitutionSearchIndex,
  filterIndexedInstitutions,
  findExactInstitutionMatch,
} from '../src/components/public/InstitutionCombobox.js';
import { isNavLinkActive } from '../src/components/public/SiteHeader.js';
import {
  addDaysToIso,
  applyRangeSelection,
  compareIsoDates,
  formatPlainDateDisplay,
  plainDateToUtcIso,
} from '../src/components/ui/calendar.js';
import { verifyQrTokenOffline } from '../src/lib/checkin/verifyQrOffline.js';
import type { PublicInstitutionOption } from '../src/lib/publicApi.js';
import { cn } from '../src/lib/utils.js';

const SAMPLE_INSTITUTIONS: PublicInstitutionOption[] = [
  {
    id: '1',
    name: 'University of Lagos',
    slug: 'unilag',
    stateSlug: 'lagos',
    stateName: 'Lagos',
    stateCode: 'LA',
    type: 'university',
    verified: true,
  },
  {
    id: '2',
    name: 'Lagos State University',
    slug: 'lasu',
    stateSlug: 'lagos',
    stateName: 'Lagos',
    stateCode: 'LA',
    type: 'university',
    verified: true,
  },
  {
    id: '3',
    name: 'Ahmadu Bello University',
    slug: 'abu',
    stateSlug: 'kaduna',
    stateName: 'Kaduna',
    stateCode: 'KD',
    type: 'university',
    verified: true,
  },
  {
    id: '4',
    name: 'Obafemi Awolowo University',
    slug: 'oau',
    stateSlug: 'osun',
    stateName: 'Osun',
    stateCode: 'OS',
    type: 'university',
    verified: true,
  },
];

describe('Web workspace checks', () => {
  it('merges Tailwind utility classes cleanly', () => {
    expect(cn('px-2 py-2', 'px-4')).toBe('py-2 px-4');
  });

  it('ships valid standalone check-in PWA manifest with stable id', () => {
    const raw = readFileSync(
      path.resolve(process.cwd(), 'public/manifest.webmanifest'),
      'utf8',
    );
    const manifest = JSON.parse(raw) as Record<string, unknown>;
    expect(manifest.id).toBe('/admin/check-in');
    expect(manifest.start_url).toBe('/admin/check-in');
    expect(manifest.display).toBe('standalone');
    expect(manifest.theme_color).toBe('#36070c');
    expect(QR_TOKEN_PREFIX).toBe('NAFFS1');
  });

  it('verifies Ed25519 NAFFS1 QR tokens offline and rejects tampered or wrong-event passes', async () => {
    const { publicKey, privateKey } = generateKeyPairSync('ed25519', {
      publicKeyEncoding: { type: 'spki', format: 'der' },
      privateKeyEncoding: { type: 'pkcs8', format: 'der' },
    });
    const publicKeyB64Url = Buffer.from(publicKey).toString('base64url');
    const { payloadB64Url, signingMessage } = encodeQrPayload({
      e: 'LS2026',
      t: 'STUD-4821',
      c: 'student-pass',
      k: 'naffs-k1',
      i: 1760000000,
    });
    const sig = nodeCryptoSign(null, Buffer.from(signingMessage, 'utf8'), {
      key: privateKey,
      format: 'der',
      type: 'pkcs8',
    });
    const token = formatSignedQrToken(payloadB64Url, sig);

    const ok = await verifyQrTokenOffline(token, {
      keyId: 'naffs-k1',
      publicKeyB64Url,
      expectedEventShortCodeNormalized: 'LS2026',
    });
    expect(ok.valid).toBe(true);

    const wrongEvent = await verifyQrTokenOffline(token, {
      keyId: 'naffs-k1',
      publicKeyB64Url,
      expectedEventShortCodeNormalized: 'GSC2026',
    });
    expect(wrongEvent.valid).toBe(false);
    if (!wrongEvent.valid) expect(wrongEvent.code).toBe('WRONG_EVENT');

    const tampered = `${token.slice(0, -4)}AAAA`;
    const bad = await verifyQrTokenOffline(tampered, {
      keyId: 'naffs-k1',
      publicKeyB64Url,
      expectedEventShortCodeNormalized: 'LS2026',
    });
    expect(bad.valid).toBe(false);
    if (!bad.valid) expect(bad.code).toBe('INVALID_SIGNATURE');
  });

  it('filters institutions by selected state and surfaces cross-state fallback matches when typing', () => {
    const indexed = buildInstitutionSearchIndex(SAMPLE_INSTITUTIONS);

    // State selected, no query -> only institutions under that state
    const lagosOnly = filterIndexedInstitutions(indexed, 'lagos', '');
    expect(lagosOnly.primary.map((i) => i.slug)).toEqual(['lasu', 'unilag']);
    expect(lagosOnly.otherStates).toEqual([]);

    // State selected (lagos), user types out-of-state institution ("Ahmadu") -> surfaces under otherStates
    const crossState = filterIndexedInstitutions(indexed, 'lagos', 'Ahmadu');
    expect(crossState.primary).toEqual([]);
    expect(crossState.otherStates.map((i) => i.slug)).toEqual(['abu']);

    // No state selected, user types acronym ("oau") -> ranks exact acronym first
    const byAcronym = filterIndexedInstitutions(indexed, '', 'oau');
    expect(byAcronym.primary[0]?.slug).toBe('oau');
  });

  it('auto-matches exact institution names, slugs, 2-letter acronyms (UI), and stored abbreviations', () => {
    const withUi = [
      ...SAMPLE_INSTITUTIONS,
      {
        id: '5',
        name: 'University of Ibadan',
        slug: 'university-of-ibadan',
        abbreviation: 'UI',
        stateSlug: 'oyo',
        stateName: 'Oyo',
        stateCode: 'OY',
        type: 'university',
        verified: true,
      },
    ];
    const indexed = buildInstitutionSearchIndex(withUi);

    expect(findExactInstitutionMatch(indexed, 'UNILAG', '')?.stateSlug).toBe('lagos');
    expect(findExactInstitutionMatch(indexed, 'UI', '')?.stateSlug).toBe('oyo');
    expect(findExactInstitutionMatch(indexed, 'Ahmadu Bello University', '')?.stateSlug).toBe(
      'kaduna',
    );
    expect(findExactInstitutionMatch(indexed, 'oau', '')?.stateSlug).toBe('osun');
    expect(findExactInstitutionMatch(indexed, 'FSF UI', '')?.stateSlug).toBe('oyo');
    expect(filterIndexedInstitutions(indexed, '', 'FSF OAU').primary[0]?.slug).toBe('oau');
    expect(findExactInstitutionMatch(indexed, 'University', '')).toBeNull();
  });

  it('handles calendar date range arithmetic without timezone drift', () => {
    expect(addDaysToIso('2026-10-28', 3)).toBe('2026-10-31');
    expect(addDaysToIso('2026-10-30', 3)).toBe('2026-11-02');
    expect(compareIsoDates('2026-10-28', '2026-10-31')).toBeLessThan(0);
    expect(compareIsoDates('2026-10-31', '2026-10-31')).toBe(0);
    expect(formatPlainDateDisplay('2026-10-28')).toBe('Oct 28, 2026');
    expect(plainDateToUtcIso('2026-10-28', 8)).toBe('2026-10-28T08:00:00.000Z');

    // Two-step range selection: start -> end, reversed swap, and restart from completed range
    const step1 = applyRangeSelection({ from: '2026-10-01', to: '2026-10-04' }, '2026-10-28');
    expect(step1).toEqual({ from: '2026-10-28', to: undefined });
    const step2 = applyRangeSelection(step1, '2026-10-31');
    expect(step2).toEqual({ from: '2026-10-28', to: '2026-10-31' });
    const swapped = applyRangeSelection({ from: '2026-10-28', to: undefined }, '2026-10-25');
    expect(swapped).toEqual({ from: '2026-10-25', to: '2026-10-28' });
  });

  it('matches active navigation links on root, empty, index, and nested routes', () => {
    expect(isNavLinkActive('/', '/')).toBe(true);
    expect(isNavLinkActive('', '/')).toBe(true);
    expect(isNavLinkActive('/index', '/')).toBe(true);
    expect(isNavLinkActive('/index.html', '/')).toBe(true);
    expect(isNavLinkActive('/events', '/')).toBe(false);
    expect(isNavLinkActive('/events/gsc-2026', '/events')).toBe(true);
    expect(isNavLinkActive('/events-archive', '/events')).toBe(false);
    expect(isNavLinkActive(null, '/')).toBe(false);
  });
});
