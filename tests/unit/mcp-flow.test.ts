// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { hashApiKey, mintAgentId, mintApiKey } from '@/lib/business/agents';
import type { AuthorizationRecord } from '@/lib/business/authorization-consume';
import { buildEngagementSnapshot, type QuickstartStepEventInput } from '@/lib/business/engagement';
import {
  JsonRpcDiscoverSuccessResponse,
  JsonRpcSettleSuccessResponse,
  JsonRpcSuccessResponse,
} from '@/lib/contracts/mcp-rpc';

vi.mock('server-only', () => ({}));

// Stateful in-memory DB double so we can run discover → authorize → settle end-to-end.
const authByToken = new Map<string, AuthorizationRecord>();
const entries: import('@prisma/client').LedgerEntry[] = [];
const quickstartEvents: QuickstartStepEventInput[] = [];

const apiKey = mintApiKey();
const agentId = mintAgentId();
const userId = 'user_e2e_1';
const email = 'founder@almoner.app';

const mockPrisma = {
  $transaction: (work: (tx: unknown) => Promise<unknown>): Promise<unknown> => work(mockPrisma),
  $queryRaw: async () => [{ id: userId, now: new Date() }],
  agent: {
    findFirstOrThrow: async () => ({ id: 'agent_row_e2e' }),
    findFirst: vi.fn(async ({ where }: { where: { apiKeyHash: string } }) => {
      if (where.apiKeyHash === hashApiKey(apiKey)) {
        return { id: 'agent_row_e2e', userId, agentId };
      }
      return null;
    }),
    update: vi.fn(async () => ({})),
  },
  wallet: {
    findFirst: async () => null,
    upsert: vi.fn(async () => ({
      id: 'wallet_e2e',
      agentRowId: 'agent_row_e2e',
      agentId,
      userId,
      frozen: false,
      dailyCapCents: 100_00,
      perCallCapCents: 5_00,
      perToolCapCents: 25_00,
    })),
  },
  ledgerEntry: {
    findFirst: async () => entries.at(-1),
    create: async ({ data }: { data: (typeof entries)[number] }) => {
      entries.push(data);
      return data;
    },
  },
  vendor: {
    findMany: vi.fn(async () => []),
  },
  agentSpendRule: {
    findMany: vi.fn(async () => []),
  },
  authorization: {
    groupBy: async () => [],
    findFirst: async ({ where }: { where: { token: string } }) => authByToken.get(where.token),
    findMany: vi.fn(async () => [...authByToken.values()]),
    findUnique: vi.fn(async ({ where }: { where: { token: string } }) => {
      const found = authByToken.get(where.token);
      return found ? { ...found } : null;
    }),
    create: vi.fn(
      async ({ data }: { data: Omit<AuthorizationRecord, 'id' | 'settledAt' | 'createdAt'> }) => {
        const row: AuthorizationRecord = {
          id: `auth_${authByToken.size + 1}`,
          settledAt: null,
          createdAt: new Date(),
          ...data,
        };
        authByToken.set(row.token, row);
        return { ...row };
      },
    ),
    updateMany: vi.fn(
      async ({
        where,
        data,
      }: {
        where: {
          id?: string;
          token?: string;
          status?: string;
          agentId?: string;
          expiresAt?: { gt: Date };
        };
        data: Partial<AuthorizationRecord>;
      }) => {
        let count = 0;
        for (const [key, row] of authByToken.entries()) {
          if (where.id !== undefined && row.id !== where.id) continue;
          if (where.token !== undefined && row.token !== where.token) continue;
          if (where.status !== undefined && row.status !== where.status) continue;
          if (where.agentId !== undefined && row.agentId !== where.agentId) continue;
          if (where.expiresAt?.gt !== undefined && !(row.expiresAt > where.expiresAt.gt)) continue;
          authByToken.set(key, { ...row, ...data });
          count += 1;
        }
        return { count };
      },
    ),
  },
  user: {
    findUnique: vi.fn(async () => ({ email })),
  },
  quickstartStepEvent: {
    create: vi.fn(
      async ({
        data,
      }: {
        data: { userId: string | null; agentId: string; email: string | null; step: string };
      }) => {
        const ev: QuickstartStepEventInput = {
          id: `qs_${quickstartEvents.length + 1}`,
          userId: data.userId,
          agentId: data.agentId,
          email: data.email,
          step: data.step,
          createdAt: new Date(),
        };
        quickstartEvents.push(ev);
        return ev;
      },
    ),
  },
};

vi.mock('@/lib/db', () => ({
  prisma: mockPrisma,
}));

const { POST } = await import('@/app/api/mcp/route');

function rpc(body: unknown, withAuth = true) {
  const headers = new Headers({ 'content-type': 'application/json' });
  if (withAuth) headers.set('authorization', `Bearer ${apiKey}`);
  return new Request('http://localhost:3000/mcp', {
    method: 'POST',
    headers,
    body: JSON.stringify(body),
  });
}

describe('End-to-end MCP discover → authorize → settle flow', () => {
  beforeEach(() => {
    authByToken.clear();
    entries.length = 0;
    quickstartEvents.length = 0;
    vi.clearAllMocks();
  });

  it('advertises discover, authorize, and settle via tools/list', async () => {
    const res = await POST(rpc({ jsonrpc: '2.0', id: 0, method: 'tools/list' }, false));
    expect(res.status).toBe(200);
    const json = (await res.json()) as { result: { tools: Array<{ name: string }> } };
    expect(json.result.tools.map((t) => t.name)).toEqual([
      'discover',
      'authorize',
      'settle',
      'compute_quote',
      'compute_reserve',
      'compute_settle',
      'refund',
    ]);
  });

  it('runs discover → authorize → settle, records ledger & engagement, and returns the same receipt on replay', async () => {
    // 1. Discover
    const discoverRes = await POST(rpc({ jsonrpc: '2.0', id: 1, method: 'discover' }));
    expect(discoverRes.status).toBe(200);
    const discoverJson = JsonRpcDiscoverSuccessResponse.parse(await discoverRes.json());
    expect(discoverJson.result.identity).toBe(agentId);
    expect(discoverJson.result.policy.allowlist).toEqual(['example.fetch']);
    expect(discoverJson.result.remaining).toBe(100_00 * 100);

    // 2. Authorize $0.01 (100 smallest billable units)
    const authRes = await POST(
      rpc({
        jsonrpc: '2.0',
        id: 2,
        method: 'authorize',
        params: { agent: agentId, tool: 'example.fetch', amount: 100, currency: 'USD' },
      }),
    );
    expect(authRes.status).toBe(200);
    const authJson = JsonRpcSuccessResponse.parse(await authRes.json());
    const token = authJson.result.authorization;
    expect(token).toMatch(/^az_[0-9a-f]{32}$/);

    // 3. Settle using the issued token
    const settleRes = await POST(
      rpc({
        jsonrpc: '2.0',
        id: 3,
        method: 'settle',
        params: { authorization: token },
      }),
    );
    expect(settleRes.status).toBe(200);
    const settleJson = JsonRpcSettleSuccessResponse.parse(await settleRes.json());
    expect(settleJson.result.settlement).toMatch(/^st_[0-9a-f]{32}$/);
    expect(settleJson.result.logEntry).toMatch(/^0x[0-9a-f]{64}$/);
    expect(settleJson.result.amountUnits).toBe(100);
    expect(settleJson.result.tool).toBe('example.fetch');

    expect(entries.map((e) => e.kind)).toEqual(['authorized', 'settled']);
    expect(entries[1]).toMatchObject({
      walletId: 'wallet_e2e',
      amountUnits: 100,
      tool: 'example.fetch',
      previousHash: entries[0]?.hash,
    });
    const replayRes = await POST(
      rpc({
        jsonrpc: '2.0',
        id: 4,
        method: 'settle',
        params: { authorization: token },
      }),
    );
    expect(replayRes.status).toBe(200);
    expect(JsonRpcSettleSuccessResponse.parse(await replayRes.json()).result).toEqual(
      settleJson.result,
    );
    expect(entries).toHaveLength(2);

    // 5. Engagement snapshot reflects full quickstart completion!
    const snapshot = buildEngagementSnapshot({
      waitlist: [{ id: 'wl_1', email, createdAt: new Date('2026-09-01T00:00:00.000Z') }],
      users: [
        { id: userId, name: 'Founder', email, createdAt: new Date('2026-09-01T01:00:00.000Z') },
      ],
      agents: [
        {
          id: 'agent_row_e2e',
          userId,
          agentId,
          keyPrefix: 'almoner_1234',
          createdAt: new Date('2026-09-01T01:05:00.000Z'),
          lastUsedAt: new Date(),
        },
      ],
      stepEvents: quickstartEvents,
    });
    expect(snapshot.summary.waitlistCompletedQuickstartCount).toBe(1);
    expect(snapshot.summary.totalCompletedQuickstartCount).toBe(1);
    expect(snapshot.waitlistSignups[0]?.status).toBe('completed');
  });
});
