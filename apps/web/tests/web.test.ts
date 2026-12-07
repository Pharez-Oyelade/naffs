import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { QR_TOKEN_PREFIX } from '@naffs/shared';
import { cn } from '../src/lib/utils.js';

describe('Web workspace Phase 0 checks', () => {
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
    expect(QR_TOKEN_PREFIX).toBe('NAFFS1');
  });
});
