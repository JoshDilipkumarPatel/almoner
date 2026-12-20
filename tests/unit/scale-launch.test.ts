// @vitest-environment node
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { getAllPosts } from '@/lib/blog/posts';

vi.mock('@/lib/site', () => ({
  siteName: 'Almoner',
  siteUrl: 'https://almoner.app',
}));

const { founderEngagementDigestEmail } = await import('@/lib/email/templates');

describe('SCALE soft-launch readiness', () => {
  it('Creation: discovers all three founding essays in reverse-chronological order', () => {
    const posts = getAllPosts();
    expect(posts.map((p) => p.slug)).toEqual([
      'one-round-trip-discover-authorize-settle',
      'deterministic-payment-identity-for-agents',
      'the-post-incumbent-layer-of-software',
    ]);
  });

  it('Automation: registers valid [[crons]] in ops/schedules.toml with matching job scripts', () => {
    const root = process.cwd();
    const toml = readFileSync(join(root, 'ops/schedules.toml'), 'utf-8');

    expect(toml).toContain('name = "expire-authorizations"');
    expect(toml).toContain('command = "node jobs/expire-authorizations.mjs"');
    expect(toml).toContain('name = "daily-engagement-digest"');
    expect(toml).toContain('command = "node jobs/daily-engagement-digest.mjs"');

    expect(existsSync(join(root, 'jobs', 'expire-authorizations.mjs'))).toBe(true);
    expect(existsSync(join(root, 'jobs', 'daily-engagement-digest.mjs'))).toBe(true);
  });

  it('Automation: renders the founder daily engagement digest email cleanly', () => {
    const email = founderEngagementDigestEmail({
      totalWaitlist: 42,
      newWaitlist24h: 7,
      totalCompleted: 11,
      newCompleted24h: 3,
      totalAgents: 18,
    });
    expect(email.subject).toContain('42 signups');
    expect(email.subject).toContain('11 completions');
    expect(email.html).toContain('/dashboard/engagement');
    expect(email.text).toContain('Waitlist signups: 42 (+7 in the last 24h).');
  });
});
