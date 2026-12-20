// @vitest-environment node
import { describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));
const { competitionMode } = await import('@/lib/business/competition');

const local = {
  ALMONER_COMPETITION_MODE: '1',
  DATABASE_URL: 'postgresql://postgres:test-only@127.0.0.1:5454/almoner_competition',
  BETTER_AUTH_URL: 'http://127.0.0.1:3411',
  NEXT_PUBLIC_APP_URL: 'http://127.0.0.1:3411',
};

describe('competition mode stays isolated', () => {
  it('defaults off and accepts an explicitly configured loopback sandbox', () => {
    expect(competitionMode({})).toBe(false);
    expect(competitionMode(local)).toBe(true);
  });

  it.each([
    { DATABASE_URL: 'postgresql://postgres:test-only@127.0.0.1:5454/almoner_production' },
    { DATABASE_URL: 'postgresql://postgres:test-only@db.example.invalid:5454/almoner_competition' },
    { BETTER_AUTH_URL: 'https://jury.example.invalid' },
    { NEXT_PUBLIC_APP_URL: 'http://127.0.0.1:3412' },
    { ALMONER_MAIL_URL: 'https://mail.example.invalid' },
    { ALMONER_OWNER_EMAIL: 'owner@example.invalid' },
    { BETTER_AUTH_TRUSTED_ORIGINS: 'https://example.invalid' },
  ])('rejects non-isolated settings: %j', (override) => {
    expect(() => competitionMode({ ...local, ...override })).toThrow();
  });
});
