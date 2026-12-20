// @vitest-environment node
import { generateKeyPairSync } from 'node:crypto';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { appendEntry, verifyLedgerEntry } from '@/lib/business/ledger-core.mjs';
import { readBudget } from '@/lib/business/wallet-budget';

type TxClient = Parameters<typeof readBudget>[0];
type Wallet = Parameters<typeof readBudget>[1];

vi.mock('server-only', () => ({}));

// Minimal in-memory Prisma transaction double for testing readBudget + appendEntry
// across multiple agents, customers, micropayments, and Ed25519 ledger signing.
function createInMemoryTx(seed: {
  wallets: Wallet[];
  vendors: Array<{ userId: string; name: string; dailyCap: number; perCallCap: number }>;
  rules?: Array<{
    agentRowId: string;
    toolName: string;
    monthlyCapCents: number;
    perCallCapCents: number;
  }>;
  authorizations?: Array<{
    id: string;
    userId: string;
    agentId: string;
    tool: string;
    amountUnits: number;
    status: string;
    expiresAt: Date;
    settledAt: Date | null;
  }>;
}) {
  const wallets = [...seed.wallets];
  const vendors = [...seed.vendors];
  const rules = [...(seed.rules ?? [])];
  const authorizations = [...(seed.authorizations ?? [])];
  const ledgerEntries: Array<Record<string, unknown>> = [];

  const tx = {
    wallet: {
      findFirst: async ({ where }: { where: { userId?: string; agentRowId?: null | string } }) => {
        return (
          wallets.find(
            (w) =>
              (where.userId === undefined || w.userId === where.userId) &&
              (where.agentRowId === undefined || w.agentRowId === where.agentRowId),
          ) ?? null
        );
      },
      upsert: async ({
        where,
        create,
      }: {
        where: { agentId: string };
        create: Partial<Wallet>;
      }) => {
        const existing = wallets.find((w) => w.agentId === where.agentId);
        if (existing) return existing;
        const created = {
          id: `w_${wallets.length + 1}`,
          frozen: false,
          createdAt: new Date(),
          agentRowId: null,
          ...create,
        } as Wallet;
        wallets.push(created);
        return created;
      },
    },
    vendor: {
      findMany: async ({ where }: { where: { userId: string } }) =>
        vendors.filter((v) => v.userId === where.userId),
    },
    agentSpendRule: {
      findMany: async ({ where }: { where: { agentRowId: string } }) =>
        rules.filter((r) => r.agentRowId === where.agentRowId),
    },
    authorization: {
      groupBy: async ({
        by,
        where,
      }: {
        by: string[];
        where: { userId: string; agentId?: string; OR?: Array<{ status: string }> };
      }) => {
        const matching = authorizations.filter(
          (a) =>
            a.userId === where.userId &&
            (where.agentId === undefined || a.agentId === where.agentId) &&
            (a.status === 'settled' || a.status === 'authorized'),
        );
        const buckets = new Map<string, { agentId: string; tool: string; amountUnits: number }>();
        for (const a of matching) {
          const key = by.map((k) => (k === 'agentId' ? a.agentId : a.tool)).join('|');
          const cur = buckets.get(key) ?? { agentId: a.agentId, tool: a.tool, amountUnits: 0 };
          cur.amountUnits += a.amountUnits;
          buckets.set(key, cur);
        }
        return [...buckets.values()].map((b) => ({
          agentId: b.agentId,
          tool: b.tool,
          _sum: { amountUnits: b.amountUnits },
        }));
      },
    },
    ledgerEntry: {
      findFirst: async ({ where }: { where: { walletId: string } }) => {
        const matching = ledgerEntries.filter((e) => e.walletId === where.walletId);
        return matching.at(-1) ?? null;
      },
      create: async ({ data }: { data: Record<string, unknown> }) => {
        const row = { id: `le_${ledgerEntries.length + 1}`, ...data };
        ledgerEntries.push(row);
        return row;
      },
    },
  };

  return { tx: tx as unknown as TxClient, authorizations, ledgerEntries };
}

describe('P0 Gap Analysis Regressions', () => {
  const originalLedgerKey = process.env.ALMONER_LEDGER_PRIVATE_KEY;

  afterEach(() => {
    if (originalLedgerKey === undefined) {
      delete process.env.ALMONER_LEDGER_PRIVATE_KEY;
    } else {
      process.env.ALMONER_LEDGER_PRIVATE_KEY = originalLedgerKey;
    }
  });

  it('Gap A: shared account cap blocks Agent B ($0.60) after Agent A ($0.60) on a $1.00 shared cap', async () => {
    const now = new Date('2026-09-10T12:00:00.000Z');
    const accountWallet: Wallet = {
      id: 'w_acct',
      userId: 'cust_1',
      agentId: 'agt_account_1',
      agentRowId: null,
      frozen: false,
      dailyCapCents: 1_00, // $1.00 shared account cap
      perCallCapCents: 1_00,
      perToolCapCents: 1_00,
      createdAt: now,
    };
    const walletA: Wallet = {
      ...accountWallet,
      id: 'w_a',
      agentId: 'agt_aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
      agentRowId: 'row_a',
    };
    const walletB: Wallet = {
      ...accountWallet,
      id: 'w_b',
      agentId: 'agt_bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
      agentRowId: 'row_b',
    };

    const { tx, authorizations } = createInMemoryTx({
      wallets: [accountWallet, walletA, walletB],
      vendors: [{ userId: 'cust_1', name: 'openai.com', dailyCap: 5_00, perCallCap: 5_00 }],
    });

    // Agent A requests $0.60 (6,000 units) → approved
    const budgetA = await readBudget(tx, walletA, now);
    const checkA = budgetA.check('openai.com', 6_000);
    expect(checkA.decision.ok).toBe(true);
    if (checkA.decision.ok) {
      expect(checkA.decision.remainingUnits).toBe(4_000); // $0.40 left
    }

    // Record Agent A's reservation
    authorizations.push({
      id: 'auth_a',
      userId: 'cust_1',
      agentId: walletA.agentId,
      tool: 'openai.com',
      amountUnits: 6_000,
      status: 'authorized',
      expiresAt: new Date(now.getTime() + 15 * 60 * 1000),
      settledAt: null,
    });

    // Agent B requests $0.60 (6,000 units) → MUST BE DENIED ($0.60 + $0.60 > $1.00)
    const budgetB = await readBudget(tx, walletB, now);
    const checkB = budgetB.check('openai.com', 6_000);
    expect(checkB.decision.ok).toBe(false);
    if (!checkB.decision.ok) {
      expect(checkB.decision.httpStatus).toBe(402);
      expect(checkB.decision.reason).toBe('cap_exceeded');
    }
  });

  it('Gap B: 100 micropayments of 0.01¢ (1 unit each) consume exactly $0.01 (100 units), never $1.00', async () => {
    const now = new Date('2026-09-10T12:00:00.000Z');
    const accountWallet: Wallet = {
      id: 'w_acct_micro',
      userId: 'cust_micro',
      agentId: 'agt_account_micro',
      agentRowId: null,
      frozen: false,
      dailyCapCents: 1_00, // $1.00 = 10,000 units
      perCallCapCents: 1_00,
      perToolCapCents: 1_00,
      createdAt: now,
    };
    const agentWallet: Wallet = {
      ...accountWallet,
      id: 'w_agent_micro',
      agentId: 'agt_11111111-1111-4111-8111-111111111111',
      agentRowId: 'row_micro',
    };

    // 100 settled charges of 1 unit (0.01¢) each = 100 units ($0.01 total)
    const microCharges = Array.from({ length: 100 }, (_, i) => ({
      id: `auth_m_${i}`,
      userId: 'cust_micro',
      agentId: agentWallet.agentId,
      tool: 'openai.com',
      amountUnits: 1,
      status: 'settled',
      expiresAt: new Date(now.getTime() + 60_000),
      settledAt: now,
    }));

    const { tx } = createInMemoryTx({
      wallets: [accountWallet, agentWallet],
      vendors: [{ userId: 'cust_micro', name: 'openai.com', dailyCap: 1_00, perCallCap: 1_00 }],
      authorizations: microCharges,
    });

    const budget = await readBudget(tx, agentWallet, now);
    const discovered = budget.discover();

    // $1.00 (10,000 units) - $0.01 (100 units) = $0.99 (9,900 units), NOT $0.00!
    expect(discovered.remaining).toBe(9_900);
    // One more 1-unit charge is still allowed
    expect(budget.check('openai.com', 1).decision.ok).toBe(true);
  });

  it('Gap D: Ed25519-signed hash-chained ledger entries verify cleanly and detect tampering', async () => {
    const { privateKey } = generateKeyPairSync('ed25519');
    process.env.ALMONER_LEDGER_PRIVATE_KEY = privateKey
      .export({ type: 'pkcs8', format: 'der' })
      .toString('base64');

    const now = new Date('2026-09-10T12:00:00.000Z');
    const wallet: Wallet = {
      id: 'w_ledger',
      userId: 'cust_ledger',
      agentId: 'agt_22222222-2222-4222-8222-222222222222',
      agentRowId: 'row_ledger',
      frozen: false,
      dailyCapCents: 100_00,
      perCallCapCents: 5_00,
      perToolCapCents: 25_00,
      createdAt: now,
    };

    const { tx } = createInMemoryTx({ wallets: [wallet], vendors: [] });

    const e1 = await appendEntry(tx, wallet, {
      kind: 'authorized',
      amountUnits: 100,
      tool: 'openai.com',
      authorizationId: 'auth_1',
      policy: { remainingBefore: 1_000_000 },
      createdAt: now,
    });
    const e2 = await appendEntry(tx, wallet, {
      kind: 'settled',
      amountUnits: 100,
      tool: 'openai.com',
      authorizationId: 'auth_1',
      settlementId: 'st_0123456789abcdef0123456789abcdef',
      policy: { settled: true },
      createdAt: new Date(now.getTime() + 1000),
    });

    expect(e1.sequence).toBe(1);
    expect(e1.previousHash).toBeNull();
    expect(e1.signature).toBeTruthy();
    expect(verifyLedgerEntry(e1)).toBe(true);

    expect(e2.sequence).toBe(2);
    expect(e2.previousHash).toBe(e1.hash);
    expect(e2.signature).toBeTruthy();
    expect(verifyLedgerEntry(e2)).toBe(true);

    // Tampering with amountUnits invalidates verification
    expect(verifyLedgerEntry({ ...e2, amountUnits: 999 })).toBe(false);
    // Tampering with signature invalidates verification
    expect(verifyLedgerEntry({ ...e2, signature: Buffer.alloc(64).toString('base64') })).toBe(
      false,
    );
  });

  it('Gap E & Frozen Wallet: customer vendor policies are strictly isolated and frozen wallets deny charges', async () => {
    const now = new Date('2026-09-10T12:00:00.000Z');
    const makeWallet = (userId: string, id: string, frozen = false): Wallet => ({
      id,
      userId,
      agentId: `agt_${id.padEnd(8, '0')}-0000-4000-8000-000000000000`,
      agentRowId: `row_${id}`,
      frozen,
      dailyCapCents: 100_00,
      perCallCapCents: 5_00,
      perToolCapCents: 25_00,
      createdAt: now,
    });

    const acctA = { ...makeWallet('cust_a', 'aa'), agentRowId: null };
    const walletA = makeWallet('cust_a', 'a1');
    const acctB = { ...makeWallet('cust_b', 'bb'), agentRowId: null };
    const walletB = makeWallet('cust_b', 'b1');
    const frozenWalletA = makeWallet('cust_a', 'a2', true);

    const { tx } = createInMemoryTx({
      wallets: [acctA, walletA, acctB, walletB, frozenWalletA],
      // Only Customer A allows openai.com
      vendors: [{ userId: 'cust_a', name: 'openai.com', dailyCap: 50_00, perCallCap: 5_00 }],
    });

    // Customer A can authorize openai.com
    expect((await readBudget(tx, walletA, now)).check('openai.com', 100).decision.ok).toBe(true);

    // Customer B CANNOT use Customer A's allow-list entry
    const resB = (await readBudget(tx, walletB, now)).check('openai.com', 100);
    expect(resB.decision.ok).toBe(false);
    if (!resB.decision.ok) {
      expect(resB.decision.httpStatus).toBe(409);
      expect(resB.decision.reason).toBe('vendor_not_allowed');
    }

    // Frozen wallet denies even an allow-listed vendor
    const resFrozen = (await readBudget(tx, frozenWalletA, now)).check('openai.com', 100);
    expect(resFrozen.decision.ok).toBe(false);
    if (!resFrozen.decision.ok) {
      expect(resFrozen.decision.httpStatus).toBe(409);
      expect(resFrozen.decision.reason).toBe('wallet_frozen');
    }
  });
});
