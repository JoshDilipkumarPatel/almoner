// @vitest-environment node
import { generateKeyPairSync, randomUUID, verify } from 'node:crypto';
import { NextRequest } from 'next/server';
import { expect, it, vi } from 'vitest';
import { hashApiKey, mintAgentId, mintApiKey } from '@/lib/business/agents';
import { allocateMonthlyStipends } from '@/lib/business/ledger-core.mjs';

vi.mock('server-only', () => ({}));

it.skipIf(process.env.ALMONER_SMOKE !== '1')(
  'discovers, authorizes and settles on disposable Postgres',
  async () => {
    const db = new URL(process.env.DATABASE_URL ?? '');
    if (db.hostname !== '127.0.0.1' || db.pathname !== '/almoner_smoke')
      throw new Error('Expected loopback almoner_smoke database');
    // biome-ignore lint/style/noRestrictedImports: Integration test uses the server singleton against disposable Postgres.
    const { prisma } = await import('@/lib/db');
    const { POST } = await import('@/app/api/mcp/route');
    const { privateKey, publicKey } = generateKeyPairSync('ed25519');
    vi.stubEnv(
      'ALMONER_LEDGER_PRIVATE_KEY',
      privateKey.export({ format: 'der', type: 'pkcs8' }).toString('base64'),
    );
    const userId = randomUUID(),
      agentId = mintAgentId(),
      apiKey = mintApiKey();
    const tool = 'example.fetch';
    try {
      await prisma.user.create({
        data: {
          id: userId,
          name: 'Smoke User',
          email: `${userId}@example.invalid`,
          emailVerified: true,
          createdAt: new Date(),
          updatedAt: new Date(),
        },
      });
      await prisma.agent.create({
        data: {
          userId,
          agentId,
          apiKeyHash: hashApiKey(apiKey),
          keyPrefix: apiKey.slice(0, 12),
          monthlyStipendCents: 500,
        },
      });
      await prisma.vendor.create({
        data: {
          userId,
          name: tool,
          normalizedName: tool,
          paymentEndpoint: 'https://example.invalid',
          dailyCap: 100,
          perCallCap: 50,
        },
      });
      const call = async (method: string, params: Record<string, unknown> = {}) =>
        (
          await POST(
            new NextRequest('http://127.0.0.1/api/mcp', {
              method: 'POST',
              headers: { authorization: `Bearer ${apiKey}`, 'content-type': 'application/json' },
              body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }),
            }),
          )
        ).json();
      const result = (body: {
        result?: {
          identity: string;
          remaining: number;
          policy: { allowlist: string[] };
          authorization: string;
          settlement: string;
          logEntry: string;
          signature: string;
        };
        error?: unknown;
      }) => {
        expect(body.error, JSON.stringify(body.error)).toBeUndefined();
        if (!body.result) throw new Error('Expected a successful wallet response');
        return body.result;
      };
      const before = result(await call('discover'));
      expect(before.identity).toBe(agentId);
      const month = new Date();
      const runs = await Promise.all([
        allocateMonthlyStipends(prisma, month),
        allocateMonthlyStipends(prisma, month),
      ]);
      expect(runs.map((run) => run.allocatedCount).sort()).toEqual([0, 1]);
      expect(
        await prisma.ledgerEntry.count({ where: { userId, kind: 'policy', tool: 'stipend' } }),
      ).toBe(1);
      expect(before.policy.allowlist).toContain(tool);
      expect(
        (await call('authorize', { agent: agentId, tool: 'example.blocked', amount: 100 })).error,
      ).toBeDefined();
      const auth = result(
        await call('authorize', {
          agent: agentId,
          tool,
          amount: 100,
          idempotencyKey: 'smoke-once',
        }),
      );
      expect(auth.authorization).toBeTruthy();
      const held = result(await call('discover'));
      expect(held.remaining).toBe(before.remaining - 100);
      const receipt = result(
        await call('settle', { authorization: auth.authorization, tool, amount: 100 }),
      );
      expect(receipt.settlement).toBeTruthy();
      expect(
        verify(
          null,
          Buffer.from(receipt.logEntry),
          publicKey,
          Buffer.from(receipt.signature, 'base64'),
        ),
      ).toBe(true);
      expect(
        result(await call('settle', { authorization: auth.authorization, tool, amount: 100 }))
          .settlement,
      ).toBe(receipt.settlement);
      expect(result(await call('discover')).remaining).toBe(held.remaining);
      expect(await prisma.ledgerEntry.count({ where: { settlementId: receipt.settlement } })).toBe(
        1,
      );
      const computeVendor = 'sandbox.compute';
      expect((await call('compute_quote', { maxSeconds: 90 })).error?.data?.reason).toBe(
        'vendor_not_allowed',
      );
      await prisma.vendor.create({
        data: {
          userId,
          name: computeVendor,
          normalizedName: computeVendor,
          paymentEndpoint: '',
          dailyCap: 100,
          perCallCap: 50,
        },
      });
      expect((await call('compute_quote', { maxSeconds: 501 })).error?.data?.reason).toBe(
        'cap_exceeded',
      );
      const quote = (await call('compute_quote', { maxSeconds: 90 })).result;
      expect(quote).toMatchObject({ sandbox: true, maxChargeUnits: 900 });
      const computeBefore = result(await call('discover')).remaining;
      expect(
        (await call('authorize', { agent: agentId, tool: computeVendor, amount: 900 })).error,
      ).toBeDefined();
      const holds = await Promise.all([
        call('compute_reserve', { quote: quote.quote }),
        call('compute_reserve', { quote: quote.quote }),
      ]);
      const reservation = result(holds[0]).authorization;
      expect(result(holds[1]).authorization).toBe(reservation);
      expect(result(await call('discover')).remaining).toBe(computeBefore - 900);
      expect((await call('settle', { authorization: reservation })).error).toBeDefined();
      expect(
        (await call('compute_settle', { authorization: reservation, usedSeconds: 91 })).error,
      ).toBeDefined();
      expect(result(await call('discover')).remaining).toBe(computeBefore - 900);
      const args = { authorization: reservation, usedSeconds: 40 };
      const [settlement, concurrent] = await Promise.all([
        call('compute_settle', args),
        call('compute_settle', args),
      ]);
      expect(result(concurrent)).toEqual(result(settlement));
      const settled = result(settlement);
      expect(settlement.result.amountUnits).toBe(400);
      expect(result(await call('discover')).remaining).toBe(computeBefore - 400);
      const retry = await call('compute_settle', { authorization: reservation, usedSeconds: 40 });
      expect(result(retry)).toEqual(settled);
      expect(
        (await call('compute_settle', { authorization: reservation, usedSeconds: 41 })).error,
      ).toBeDefined();
      expect(result(await call('compute_reserve', { quote: quote.quote })).authorization).toBe(
        reservation,
      );
      expect(
        await prisma.paymentExecution.count({ where: { userId, vendor: computeVendor } }),
      ).toBe(1);
      const entry = await prisma.ledgerEntry.findUnique({
        where: { settlementId: settled.settlement },
      });
      expect(entry?.policy).toMatchObject({
        reservedUnits: 900,
        releasedUnits: 500,
        usedSeconds: 40,
      });
    } finally {
      vi.unstubAllEnvs();
      await prisma.$disconnect();
    }
  },
  30_000,
);
