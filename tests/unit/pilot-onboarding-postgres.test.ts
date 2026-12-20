// @vitest-environment node
import { randomUUID } from 'node:crypto';
import { expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));
const { sendEmail } = vi.hoisted(() => ({
  sendEmail: vi.fn(async (_: { to: string; text?: string }) => ({ id: 'captured-test-email' })),
}));
vi.mock('@/lib/email/send', () => ({ sendEmail }));

it.skipIf(process.env.ALMONER_SMOKE !== '1')(
  'enforces invitation email and expiry, then verifies the mailbox before sign-in',
  async () => {
    const db = new URL(process.env.DATABASE_URL ?? '');
    if (db.hostname !== '127.0.0.1' || db.pathname !== '/almoner_smoke')
      throw new Error('Expected disposable DB');
    // biome-ignore lint/style/noRestrictedImports: Integration fixture uses the disposable server database.
    const { prisma } = await import('@/lib/db');
    // biome-ignore lint/style/noRestrictedImports: Integration exercises the real auth handler against the disposable database.
    const { auth } = await import('@/lib/auth');
    const { issuePilotInvite } = await import('@/lib/business/pilot-invites');
    const base = process.env.BETTER_AUTH_URL ?? '';
    const email = `pilot-${randomUUID()}@example.invalid`;
    const password = 'fixture-password-only';
    function request(path: string, body?: unknown, invite?: string) {
      return auth.handler(
        new Request(`${base}/api/auth${path}`, {
          method: body ? 'POST' : 'GET',
          headers: body
            ? {
                'content-type': 'application/json',
                origin: base,
                ...(invite ? { 'x-almoner-invite': invite } : {}),
              }
            : {},
          ...(body ? { body: JSON.stringify(body) } : {}),
        }),
      );
    }
    const args = { name: 'Pilot test', email, password };
    try {
      expect((await request('/sign-up/email', args)).status).toBe(403);
      const stale = await issuePilotInvite(email, new Date(Date.now() - 25 * 3600_000));
      expect((await request('/sign-up/email', args, stale.token)).status).toBe(403);
      const invite = await issuePilotInvite(email);
      expect(
        (await request('/sign-up/email', { ...args, email: `other-${email}` }, invite.token))
          .status,
      ).toBe(403);
      const signup = await request('/sign-up/email', args, invite.token);
      expect(signup.status).toBe(200);
      expect(signup.headers.get('set-cookie')).toBeNull();
      expect((await request('/sign-in/email', { email, password })).status).toBe(403);
      expect((await request('/sign-up/email', args, invite.token)).status).toBe(403);
      const message = sendEmail.mock.calls.at(-1)?.[0];
      expect(message?.to).toBe(email);
      const url = message?.text?.split(' ').at(-1);
      if (!url) throw new Error('No verification link captured');
      const link = new URL(url);
      const verify = await auth.handler(new Request(link));
      expect(new URL(verify.headers.get('location') ?? '/', base).pathname).toBe('/login');
      expect(verify.headers.get('set-cookie')).toBeNull();
      const signin = await request('/sign-in/email', { email, password });
      expect(signin.status).toBe(200);
      expect(signin.headers.get('set-cookie')).toContain('session_token');
      expect((await prisma.user.findUnique({ where: { email } }))?.emailVerified).toBe(true);
    } finally {
      await prisma.$disconnect();
    }
  },
  30_000,
);
