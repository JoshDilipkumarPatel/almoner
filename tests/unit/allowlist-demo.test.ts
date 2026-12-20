// @vitest-environment node
import { describe, expect, it } from 'vitest';
import {
  formatUsd,
  SEED_ALLOWLIST_VENDORS,
  validateAllowlistDraft,
} from '@/lib/business/allowlist-demo';
import { navItems } from '@/lib/nav';

describe('allowlist-demo seed and validation', () => {
  it('ships non-empty sample vendors with valid positive caps', () => {
    expect(SEED_ALLOWLIST_VENDORS.length).toBeGreaterThanOrEqual(4);
    for (const v of SEED_ALLOWLIST_VENDORS) {
      expect(v.name.length).toBeGreaterThan(0);
      expect(v.maxPerChargeUsd).toBeGreaterThan(0);
      expect(v.maxDailyUsd).toBeGreaterThanOrEqual(v.maxPerChargeUsd);
    }
  });

  it('accepts a valid vendor draft and normalizes currency formatting', () => {
    const res = validateAllowlistDraft(
      { name: '  exa.ai  ', maxPerCharge: '$12.50', maxDaily: '250' },
      SEED_ALLOWLIST_VENDORS,
    );
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.entry).toEqual({
        name: 'exa.ai',
        maxPerChargeUsd: 12.5,
        maxDailyUsd: 250,
      });
    }
    expect(formatUsd(25)).toBe('$25');
    expect(formatUsd(12.5)).toBe('$12.50');
    expect(formatUsd(1000)).toBe('$1,000');
  });

  it('rejects empty fields, duplicates, non-positive amounts, and daily < per-charge', () => {
    const empty = validateAllowlistDraft(
      { name: '   ', maxPerCharge: '', maxDaily: '0' },
      SEED_ALLOWLIST_VENDORS,
    );
    expect(empty.ok).toBe(false);
    if (!empty.ok) {
      expect(empty.errors.name).toBeDefined();
      expect(empty.errors.maxPerCharge).toBeDefined();
      expect(empty.errors.maxDaily).toBeDefined();
    }

    const dup = validateAllowlistDraft(
      { name: 'OpenAI.com', maxPerCharge: '10', maxDaily: '100' },
      SEED_ALLOWLIST_VENDORS,
    );
    expect(dup.ok).toBe(false);
    if (!dup.ok) {
      expect(dup.errors.name).toContain('already');
    }

    const inverted = validateAllowlistDraft(
      { name: 'tavily.com', maxPerCharge: '100', maxDaily: '50' },
      SEED_ALLOWLIST_VENDORS,
    );
    expect(inverted.ok).toBe(false);
    if (!inverted.ok) {
      expect(inverted.errors.maxDaily).toContain('at least');
    }
  });

  it('keeps vendor management and the dashboard out of public navigation', () => {
    expect(navItems.some((item) => item.href === '/allowlist')).toBe(false);
    expect(navItems.some((item) => item.href === '/dashboard' && item.group === 'primary')).toBe(
      false,
    );
    expect(navItems.find((item) => item.href === '/dashboard')).toMatchObject({
      label: 'Workspace',
      group: 'secondary',
      requiresAuth: true,
    });
    expect(navItems.some((item) => item.href === '/#waitlist')).toBe(true);
  });
});
