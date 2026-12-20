// @vitest-environment node

import { beforeEach, describe, expect, it, vi } from 'vitest';
import { POST as rotate } from '@/app/api/agents/[id]/rotate-key/route';
import { GET as detail, PATCH } from '@/app/api/agents/[id]/route';
import { POST as updateRules } from '@/app/api/agents/[id]/spend-rules/route';
import { POST as mint } from '@/app/api/agents/route';
import { GET as overview } from '@/app/api/dashboard/overview/route';
import { cents, formatUnits } from '@/components/custom/dashboard/currency';

const { db, session, lockAccount, ensureWallet, recordPolicyChange, accountCaps } = vi.hoisted(
  () => ({
    db: {
      $transaction: vi.fn(),
      agent: { count: vi.fn(), create: vi.fn(), findFirst: vi.fn(), updateMany: vi.fn() },
      ledgerEntry: { aggregate: vi.fn(), findMany: vi.fn() },
      wallet: { update: vi.fn() },
      vendor: { findMany: vi.fn() },
      agentSpendRule: { findMany: vi.fn(), deleteMany: vi.fn(), createMany: vi.fn() },
    },
    session: vi.fn(),
    lockAccount: vi.fn(),
    ensureWallet: vi.fn(),
    recordPolicyChange: vi.fn(),
    accountCaps: vi.fn(),
  }),
);

vi.mock('server-only', () => ({}));
vi.mock('@/lib/db', () => ({ prisma: db }));
vi.mock('@/lib/require-auth', () => ({ requireAuth: session }));
vi.mock('@/lib/business/ledger', () => ({ recordPolicyChange }));
vi.mock('@/lib/business/wallet', () => ({ lockAccount, ensureWallet, accountCaps }));

const ctx = { params: Promise.resolve({ id: 'row' }) };
const userId = 'owner';
const agentId = 'agt_12345678-1111-4444-aaaa-111111111111';
const agent = {
  id: 'row',
  userId,
  agentId,
  keyPrefix: 'almoner_1234',
  apiKeyHash: 'sha256:12345678',
  createdAt: new Date(),
  lastUsedAt: null,
  monthlyStipendCents: 99,
};
const limits = { dailyCapCents: 10000, perCallCapCents: 500, perToolCapCents: 2500 };
const wallet = { id: 'wallet', userId, agentId, ...limits, frozen: false };

function request(method: string, payload?: unknown) {
  return new Request('http://localhost/api/agents/row', {
    method,
    body: JSON.stringify(payload),
    headers: { 'Content-Type': 'application/json' },
  });
}

beforeEach(() => {
  vi.resetAllMocks();
  session.mockResolvedValue({ id: userId });
  accountCaps.mockResolvedValue(limits);
  ensureWallet.mockResolvedValue(wallet);
  db.$transaction.mockImplementation((run) => run(db));
  db.agent.findFirst.mockResolvedValue(agent);
  db.wallet.update.mockImplementation(({ data }) => ({ ...wallet, ...data }));
  db.agentSpendRule.findMany.mockResolvedValue([]);
  db.vendor.findMany.mockResolvedValue([]);
  db.ledgerEntry.findMany.mockResolvedValue([]);
});

describe('wallet overview and identity', () => {
  it('renders a genuinely empty account without creating demo transactions', async () => {
    db.agent.count.mockResolvedValue(0);
    db.ledgerEntry.aggregate.mockResolvedValue({ _count: 0, _sum: { amountUnits: null } });
    const response = await overview(request('GET'));
    expect(await response.json()).toMatchObject({
      agentCount: 0,
      spend: { transactionCount: 0, spend7dUnits: 0 },
      caps: limits,
    });
    expect(db.ledgerEntry.aggregate).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { userId, kind: 'settled', createdAt: { gte: expect.any(Date) } },
      }),
    );
    expect(ensureWallet).not.toHaveBeenCalled();
  });

  it('mints an agent and its wallet in one locked transaction', async () => {
    db.agent.create.mockImplementation(({ data }) => ({ ...agent, ...data }));
    const response = await mint(request('POST', {}));
    expect(response.status).toBe(201);
    const issued = await response.json();
    expect(lockAccount).toHaveBeenCalledWith(db, userId);
    expect(ensureWallet).toHaveBeenCalledWith(db, { userId, agentId: issued.agentId });
    expect(issued).not.toHaveProperty('apiKeyHash');
    expect(db.$transaction).toHaveBeenCalledTimes(1);
  });

  it('uses the same owner and exact per-agent settlements for detail and rotation', async () => {
    db.ledgerEntry.findMany.mockResolvedValue([
      { id: 'entry', tool: 'weather', amountUnits: 1, createdAt: new Date() },
    ]);
    db.agent.updateMany.mockResolvedValue({ count: 1 });
    const snapshot = await (await detail(request('GET'), ctx)).json();
    const rotated = await (await rotate(request('POST', {}), ctx)).json();
    for (const view of [snapshot, rotated]) {
      expect(view).toMatchObject({
        walletAgentId: agentId,
        recentTransactions: { items: [{ vendor: 'weather', amountUnits: 1 }] },
        frozen: false,
        accountCaps: limits,
      });
      expect(view.spendRules).not.toHaveProperty('monthlyStipendCents');
      expect(view).not.toHaveProperty('apiKeyHash');
    }
    expect(snapshot).not.toHaveProperty('apiKey');
    expect(rotated.apiKey).toMatch(/^almoner_/);
    expect(db.agent.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: 'row', userId } }),
    );
    expect(db.vendor.findMany).toHaveBeenCalledWith(expect.objectContaining({ where: { userId } }));
    expect(db.ledgerEntry.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { userId, agentId, walletId: 'wallet', kind: 'settled' },
        take: 5,
      }),
    );
  });

  it('shows sub-cent settlements and sums without rounding individual charges', () => {
    expect(formatUnits(1)).toBe('$0.0001');
    expect(formatUnits(100)).toBe('$0.01');
    expect(formatUnits(10550)).toBe('$1.0550');
    expect(cents('0.29')).toBe(29);
    expect(cents('.6')).toBe(60);
  });
});

describe('owner policy updates', () => {
  it('requires an authenticated owner and scopes the lookup', async () => {
    session.mockRejectedValueOnce(new Response(null, { status: 401 }));
    expect((await PATCH(request('PATCH', { frozen: true }), ctx)).status).toBe(401);
    expect(db.$transaction).not.toHaveBeenCalled();
    db.agent.findFirst.mockResolvedValue(null);
    expect((await PATCH(request('PATCH', { frozen: true }), ctx)).status).toBe(404);
    expect((await updateRules(request('POST', { items: [] }), ctx)).status).toBe(404);
    expect(db.agent.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: 'row', userId } }),
    );
    expect(db.wallet.update).not.toHaveBeenCalled();
    expect(db.agentSpendRule.deleteMany).not.toHaveBeenCalled();
  });

  it.each([true, false])(
    'changes only frozen=%s and records policy in the transaction',
    async (frozen) => {
      const response = await PATCH(request('PATCH', { frozen }), ctx);
      expect(await response.json()).toEqual({ frozen, caps: limits, accountCaps: limits });
      expect(lockAccount).toHaveBeenCalledWith(db, userId);
      expect(db.wallet.update).toHaveBeenCalledWith({
        where: { id: wallet.id, userId, agentId },
        data: { frozen },
      });
      expect(recordPolicyChange).toHaveBeenCalledWith(db, { ...wallet, frozen }, { frozen });
    },
  );

  it('accepts zero caps and rejects over-limit, mixed, partial and malformed changes', async () => {
    for (const change of [
      { caps: { ...limits, perToolCapCents: 2501 } },
      { caps: { ...limits, dailyCapCents: 0.5 } },
      { caps: { ...limits, perCallCapCents: -1 } },
      { caps: limits, frozen: false },
      { caps: { dailyCapCents: 50 } },
      { frozen: 'false' },
    ]) {
      expect((await PATCH(request('PATCH', change), ctx)).status).toBe(400);
    }
    expect(db.wallet.update).not.toHaveBeenCalled();
    expect(recordPolicyChange).not.toHaveBeenCalled();
    const caps = { ...limits, dailyCapCents: 0 };
    const response = await PATCH(request('PATCH', { caps }), ctx);
    expect(await response.json()).toEqual({ frozen: false, caps, accountCaps: limits });
    expect(db.wallet.update).toHaveBeenCalledWith({
      where: { id: wallet.id, userId, agentId },
      data: caps,
    });
    expect(recordPolicyChange).toHaveBeenCalledWith(db, { ...wallet, ...caps }, { caps });
  });

  it('replaces only the owner’s rules, rejects duplicates and preserves legacy stipend data', async () => {
    const rule = { toolName: 'weather', monthlyCapCents: 500, perCallCapCents: 100 };
    const duplicate = { ...rule, toolName: ' Weather ' };
    expect((await updateRules(request('POST', { items: [rule, duplicate] }), ctx)).status).toBe(
      400,
    );
    expect(
      (await updateRules(request('POST', { items: [], monthlyStipendCents: null }), ctx)).status,
    ).toBe(400);
    expect(db.agentSpendRule.deleteMany).not.toHaveBeenCalled();
    const response = await updateRules(request('POST', { items: [rule] }), ctx);
    expect(await response.json()).toEqual({ items: [rule] });
    expect(db.agentSpendRule.deleteMany).toHaveBeenCalledWith({ where: { agentRowId: 'row' } });
    expect(db.agentSpendRule.createMany).toHaveBeenCalledWith({
      data: [{ ...rule, agentRowId: 'row' }],
    });
    expect(db.agent.updateMany).not.toHaveBeenCalled();
    expect(recordPolicyChange).toHaveBeenCalledWith(db, wallet, { rules: [rule] });
  });
});
