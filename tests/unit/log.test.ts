// @vitest-environment node
import { generateKeyPairSync } from 'node:crypto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { GET, POST } from '@/app/api/log/route';
import { formatUnits } from '@/components/custom/dashboard/currency';
import { appendEntry } from '@/lib/business/ledger';
import { policyChangeLabel, receiptStatus } from '@/lib/business/log';
import { LogList, LogLookup } from '@/lib/contracts/log';

const { session, agent, findEntries } = vi.hoisted(() => ({
  session: vi.fn(),
  agent: vi.fn(),
  findEntries: vi.fn(),
}));
vi.mock('server-only', () => ({}));
vi.mock('@/lib/require-auth', () => ({ requireAuth: session }));
vi.mock('@/lib/db', () => ({
  prisma: { agent: { findFirst: agent }, ledgerEntry: { findMany: findEntries } },
}));

const agentId = 'agt_3c333e65-a995-47a2-bec9-07673c22389c';
const scope = { userId: 'owner', agentId };
const url = `http://localhost/api/log?agentId=${agentId}`;
const wallet = {
  ...scope,
  id: 'wallet',
  agentRowId: 'agent',
  frozen: false,
  createdAt: new Date(0),
  dailyCapCents: 100,
  perCallCapCents: 50,
  perToolCapCents: 100,
};

// Exercise the real receipt writer and verifier. Only storage and the session are test doubles.
async function events(count: number) {
  const rows: Awaited<ReturnType<typeof appendEntry>>[] = [];
  const tx = {
    ledgerEntry: {
      findFirst: async () => rows[0],
      create: async ({ data }: { data: object }) => ({ ...data, id: String(rows.length + 1) }),
    },
  } as unknown as Parameters<typeof appendEntry>[0];
  for (let i = 0; i < count; i++) {
    rows.unshift(
      await appendEntry(tx, wallet, {
        kind: i === 0 ? 'authorized' : 'settled',
        tool: 'data.fetch',
        amountUnits: 1,
        authorizationId: `ref-${Math.max(i, 1)}`,
        settlementId: i ? `settlement-${i}` : undefined,
        policy: { dailyLimit: 100 },
      }),
    );
  }
  return rows;
}

beforeEach(() => {
  vi.resetAllMocks();
  vi.stubEnv('ALMONER_LEDGER_PRIVATE_KEY', '');
  session.mockResolvedValue({ id: scope.userId });
  agent.mockResolvedValue({ id: 'agent' });
});
afterEach(() => vi.unstubAllEnvs());

describe('authenticated ledger access', () => {
  it('requires a session before a lookup with either transport', async () => {
    session.mockRejectedValue(Response.json({ error: 'Unauthorized' }, { status: 401 }));
    expect((await GET(new Request(url))).status).toBe(401);
    expect((await POST(new Request(url, { method: 'POST', body: '{}' }))).status).toBe(401);
    expect(agent).not.toHaveBeenCalled();
    expect(findEntries).not.toHaveBeenCalled();
  });

  it('does not expose another owner’s ledger', async () => {
    agent.mockResolvedValue(null);
    expect((await GET(new Request(url))).status).toBe(404);
    expect(agent).toHaveBeenCalledWith({ where: scope, select: { id: true } });
    expect(findEntries).not.toHaveBeenCalled();
  });

  it('rejects malformed lookups and refuses caller-supplied owners', async () => {
    expect(LogLookup.safeParse({ agentId: 'agt_searchbot_7821' }).success).toBe(false);
    for (const params of [
      '&before=0',
      '&before=true',
      '&kind=bogus',
      '&from=123',
      '&userId=test',
    ]) {
      expect((await GET(new Request(url + params))).status).toBe(400);
    }
    expect((await POST(new Request(url, { method: 'POST', body: '{' }))).status).toBe(400);
    expect(agent).not.toHaveBeenCalled();
  });

  it('returns an empty page for a new agent and no sample events', async () => {
    findEntries.mockResolvedValue([]);
    const response = await POST(
      new Request(url, { method: 'POST', body: JSON.stringify({ agentId }) }),
    );
    expect(response.status).toBe(200);
    expect(response.headers.get('Cache-Control')).toContain('no-store');
    expect(await response.json()).toEqual({ agentId, entries: [], nextBefore: null });
    expect(findEntries).toHaveBeenCalledWith(expect.objectContaining({ where: scope }));
  });
});

describe('ledger receipts', () => {
  it('identifies policy actions without guessing details from missing fields', () => {
    expect(policyChangeLabel({ frozen: true })).toBe('Wallet frozen');
    expect(policyChangeLabel({ frozen: false })).toBe('Wallet unfrozen');
    expect(policyChangeLabel({ action: 'vendor_removed' })).toBe('Vendor removed');
    expect(policyChangeLabel({})).toBe('Wallet policy updated');
  });
  it('preserves fractional cents and distinguishes signed and unsigned checks', async () => {
    expect(formatUnits(1)).toBe('$0.0001');
    expect(formatUnits(100)).toBe('$0.01');
    expect(formatUnits(10_000)).toBe('$1.00');
    const rows = await events(1);
    findEntries.mockResolvedValue(rows);
    const page = LogList.parse(await (await GET(new Request(url))).json());
    expect(page.entries.map(receiptStatus)).toEqual(['Hash only']);
    expect(page.entries[0]?.amountUnits).toBe(1);
  });

  it('checks signed entries and flags changed data and missing links', async () => {
    const { privateKey } = generateKeyPairSync('ed25519');
    vi.stubEnv(
      'ALMONER_LEDGER_PRIVATE_KEY',
      privateKey.export({ format: 'der', type: 'pkcs8' }).toString('base64'),
    );
    const [latest, previous] = await events(2);
    findEntries.mockResolvedValueOnce([latest, previous]);
    const page = LogList.parse(await (await GET(new Request(url))).json());
    expect(page.entries.map(receiptStatus)).toEqual(['Signature verified', 'Signature verified']);
    findEntries.mockResolvedValueOnce([latest, { ...previous, amountUnits: 999 }]);
    const changed = LogList.parse(await (await GET(new Request(url))).json());
    expect(changed.entries.map(receiptStatus)).toEqual([
      'Signature verified',
      'Entry check failed',
    ]);
    findEntries.mockResolvedValueOnce([latest]).mockResolvedValueOnce([]);
    const missing = LogList.parse(await (await GET(new Request(url))).json());
    expect(missing.entries.map(receiptStatus)).toEqual(['Broken link']);
  });

  it('uses stable exclusive cursors and checks the edge of the displayed page', async () => {
    const rows = await events(26);
    findEntries.mockResolvedValueOnce(rows);
    const page = LogList.parse(await (await GET(new Request(url))).json());
    expect(page.nextBefore).toBe(2);
    expect(page.entries).toHaveLength(25);
    expect(page.entries.every((row) => row.entryValid && row.linkValid)).toBe(true);
    expect(findEntries).toHaveBeenCalledTimes(1);
    findEntries.mockResolvedValueOnce(rows.slice(25));
    const last = LogList.parse(await (await GET(new Request(`${url}&before=2`))).json());
    expect(last.nextBefore).toBeNull();
    expect(last.entries.map((row) => row.sequence)).toEqual([1]);
    expect(findEntries).toHaveBeenLastCalledWith({
      where: { ...scope, sequence: { lt: 2 } },
      orderBy: { sequence: 'desc' },
      take: 26,
    });
  });

  it('checks the immediate predecessor even when the filter hides it and strips private fields', async () => {
    const [latest, prior] = await events(2);
    findEntries
      .mockResolvedValueOnce([{ ...latest, token: 'do not export' }])
      .mockResolvedValueOnce([prior]);
    const response = await GET(new Request(`${url}&kind=settled&from=2026-01-01`));
    const body = await response.json();
    expect(findEntries).toHaveBeenNthCalledWith(
      1,
      expect.objectContaining({
        where: { ...scope, kind: 'settled', createdAt: { gte: new Date('2026-01-01') } },
      }),
    );
    expect(findEntries).toHaveBeenNthCalledWith(2, {
      where: { ...scope, sequence: { in: [1] } },
      select: { sequence: true, hash: true },
    });
    expect(body.entries[0]).toMatchObject({
      settlementId: 'settlement-1',
      entryValid: true,
      linkValid: true,
    });
    expect(body.entries[0]).not.toHaveProperty('token');
    expect(body.entries[0]).not.toHaveProperty('userId');
  });
});
