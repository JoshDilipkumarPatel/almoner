// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { hashApiKey, mintAgentId, mintApiKey } from '@/lib/business/agents';
import {
  evaluateAuthorizePolicy,
  MCP_RPC_CODES,
  mintAuthorizationToken,
} from '@/lib/business/mcp-authorize';
import { JsonRpcErrorResponse, JsonRpcSuccessResponse } from '@/lib/contracts/mcp-rpc';

vi.mock('server-only', () => ({}));

const mockPrisma = {
  $transaction: (work: (tx: unknown) => Promise<unknown>): Promise<unknown> => work(mockPrisma),
  $queryRaw: async () => [{ id: 'user_1', now: new Date() }],
  ledgerEntry: { findFirst: async () => null, create: vi.fn() },
  agent: {
    findFirstOrThrow: async () => ({ id: 'agent_row_1' }),
    findFirst: vi.fn(),
    update: vi.fn(),
  },
  wallet: {
    findFirst: async () => null,
    upsert: vi.fn(),
  },
  vendor: {
    findMany: vi.fn(),
  },
  agentSpendRule: {
    findMany: vi.fn(),
  },
  authorization: {
    groupBy: async () => [],
    findMany: vi.fn(),
    create: vi.fn(),
  },
  user: {
    findUnique: vi.fn(),
  },
  quickstartStepEvent: {
    create: vi.fn(),
  },
};

vi.mock('@/lib/db', () => ({
  prisma: mockPrisma,
}));

const { POST } = await import('@/app/api/mcp/route');

describe('mintAuthorizationToken', () => {
  it('issues unique cryptographically random az_<32 hex> tokens', () => {
    const seen = new Set<string>();
    for (let i = 0; i < 25; i++) {
      const token = mintAuthorizationToken();
      expect(token).toMatch(/^az_[0-9a-f]{32}$/);
      expect(seen.has(token)).toBe(false);
      seen.add(token);
    }
  });
});

describe('evaluateAuthorizePolicy', () => {
  const baseWallet = {
    dailyCapCents: 100_00, // $100
    perCallCapCents: 5_00, // $5
    perToolCapCents: 25_00, // $25
  };

  it('approves a $0.01 (100 units) example.fetch request on a fresh workspace', () => {
    const res = evaluateAuthorizePolicy({
      amountUnits: 100,
      tool: 'example.fetch',
      wallet: baseWallet,
      dailySpentUnits: 0,
      toolSpentTodayUnits: 0,
      toolSpentMonthUnits: 0,
      allowlistedVendors: [],
      agentSpendRules: [],
    });
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.decision).toBe('allow');
      expect(res.remainingUnits).toBe(100_00 * 100 - 100);
    }
  });

  it('rejects unlisted vendors with 409 / vendor_not_allowed', () => {
    const res = evaluateAuthorizePolicy({
      amountUnits: 100,
      tool: 'evil.vendor',
      wallet: baseWallet,
      dailySpentUnits: 0,
      toolSpentTodayUnits: 0,
      toolSpentMonthUnits: 0,
      allowlistedVendors: [{ name: 'openai.com', dailyCap: 50_00, perCallCap: 5_00 }],
      agentSpendRules: [],
    });
    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.httpStatus).toBe(409);
      expect(res.code).toBe(MCP_RPC_CODES.VENDOR_NOT_ALLOWED);
      expect(res.reason).toBe('vendor_not_allowed');
    }
  });

  it('rejects charges exceeding per-call, per-tool, or daily caps with 402 / cap_exceeded', () => {
    const overPerCall = evaluateAuthorizePolicy({
      amountUnits: 60_000, // $6 > $5 per-call cap
      tool: 'openai.com',
      wallet: baseWallet,
      dailySpentUnits: 0,
      toolSpentTodayUnits: 0,
      toolSpentMonthUnits: 0,
      allowlistedVendors: [{ name: 'openai.com', dailyCap: 50_00, perCallCap: 10_00 }],
      agentSpendRules: [],
    });
    expect(overPerCall.ok).toBe(false);
    if (!overPerCall.ok) {
      expect(overPerCall.httpStatus).toBe(402);
      expect(overPerCall.reason).toBe('cap_exceeded');
    }

    const overMonthlyRule = evaluateAuthorizePolicy({
      amountUnits: 10_000, // $1
      tool: 'openai.com',
      wallet: baseWallet,
      dailySpentUnits: 0,
      toolSpentTodayUnits: 0,
      toolSpentMonthUnits: 95_000, // $9.50 already spent of $10 monthly rule
      allowlistedVendors: [{ name: 'openai.com', dailyCap: 25_00, perCallCap: 5_00 }],
      agentSpendRules: [{ toolName: 'openai.com', monthlyCapCents: 10_00, perCallCapCents: 5_00 }],
    });
    expect(overMonthlyRule.ok).toBe(false);
    if (!overMonthlyRule.ok) {
      expect(overMonthlyRule.httpStatus).toBe(402);
      expect(overMonthlyRule.reason).toBe('cap_exceeded');
    }
  });

  it('does not grant access via a tool rule alone', () => {
    expect(
      evaluateAuthorizePolicy({
        wallet: baseWallet,
        amountUnits: 1,
        tool: 'private.tool',
        dailySpentUnits: 0,
        toolSpentTodayUnits: 0,
        toolSpentMonthUnits: 0,
        allowlistedVendors: [],
        agentSpendRules: [{ toolName: 'private.tool', monthlyCapCents: 100, perCallCapCents: 100 }],
      }),
    ).toMatchObject({ ok: false, reason: 'vendor_not_allowed' });
  });

  it('returns allowed-by-policy when matched by an explicit per-agent spend rule', () => {
    const res = evaluateAuthorizePolicy({
      amountUnits: 100,
      tool: 'openai.com',
      wallet: baseWallet,
      dailySpentUnits: 0,
      toolSpentTodayUnits: 0,
      toolSpentMonthUnits: 0,
      allowlistedVendors: [{ name: 'openai.com', dailyCap: 25_00, perCallCap: 5_00 }],
      agentSpendRules: [{ toolName: 'openai.com', monthlyCapCents: 50_00, perCallCapCents: 5_00 }],
    });
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.decision).toBe('allowed-by-policy');
    }
  });
});

describe('POST /api/mcp JSON-RPC authorize route handler', () => {
  const apiKey = mintApiKey();
  const agentId = mintAgentId();

  beforeEach(() => {
    vi.clearAllMocks();
    mockPrisma.agent.findFirst.mockResolvedValue({
      id: 'agent_row_1',
      userId: 'user_1',
      agentId,
      apiKeyHash: hashApiKey(apiKey),
    });
    mockPrisma.agent.update.mockResolvedValue({});
    mockPrisma.wallet.upsert.mockResolvedValue({
      id: 'wallet_1',
      userId: 'user_1',
      agentId,
      agentRowId: 'agent_row_1',
      frozen: false,
      dailyCapCents: 100_00,
      perCallCapCents: 5_00,
      perToolCapCents: 25_00,
    });
    mockPrisma.vendor.findMany.mockResolvedValue([]);
    mockPrisma.agentSpendRule.findMany.mockResolvedValue([]);
    mockPrisma.authorization.findMany.mockResolvedValue([]);
    mockPrisma.authorization.create.mockImplementation(
      async ({ data }: { data: Record<string, unknown> }) => ({
        id: 'auth_1',
        settledAt: null,
        createdAt: new Date(),
        ...data,
      }),
    );
    mockPrisma.user.findUnique.mockResolvedValue({ email: 'founder@almoner.app' });
    mockPrisma.quickstartStepEvent.create.mockResolvedValue({ id: 'qs_1' });
  });

  function makeRpcRequest(body: unknown, authHeader: string | null = `Bearer ${apiKey}`) {
    const headers = new Headers({ 'content-type': 'application/json' });
    if (authHeader) headers.set('authorization', authHeader);
    return new Request('http://localhost:3000/mcp', {
      method: 'POST',
      headers,
      body: typeof body === 'string' ? body : JSON.stringify(body),
    });
  }

  it('issues a real authorization token for a valid $0.01 (100 units) request', async () => {
    const res = await POST(
      makeRpcRequest({
        jsonrpc: '2.0',
        id: 1,
        method: 'authorize',
        params: {
          agent: agentId,
          tool: 'example.fetch',
          amount: 100,
          currency: 'USD',
        },
      }),
    );

    expect(res.status).toBe(200);
    const json = JsonRpcSuccessResponse.parse(await res.json());
    expect(json.id).toBe(1);
    expect(json.result.decision).toBe('allow');
    expect(json.result.authorization).toMatch(/^az_[0-9a-f]{32}$/);
    expect(mockPrisma.authorization.create).toHaveBeenCalledTimes(1);
    expect(mockPrisma.authorization.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          token: json.result.authorization,
          agentId,
          tool: 'example.fetch',
          amountUnits: 100,
          amountCents: 1,
          status: 'authorized',
        }),
      }),
    );
  });

  it('supports MCP tools/call wrapper for authorize', async () => {
    const res = await POST(
      makeRpcRequest({
        jsonrpc: '2.0',
        id: 'req-mcp-1',
        method: 'tools/call',
        params: {
          name: 'authorize',
          arguments: {
            agentId,
            vendor: 'example.fetch',
            amount: 100,
            currency: 'USD',
          },
        },
      }),
    );

    expect(res.status).toBe(200);
    const json = JsonRpcSuccessResponse.parse(await res.json());
    expect(json.id).toBe('req-mcp-1');
    expect(json.result.authorization).toMatch(/^az_[0-9a-f]{32}$/);
    expect(mockPrisma.authorization.create).toHaveBeenCalledTimes(1);
  });

  it('rejects invalid params without creating authorization state', async () => {
    const res = await POST(
      makeRpcRequest({
        jsonrpc: '2.0',
        id: 2,
        method: 'authorize',
        params: {
          agent: agentId,
          tool: 'example.fetch',
          amount: -50,
          currency: 'USD',
        },
      }),
    );

    expect(res.status).toBe(422);
    const json = JsonRpcErrorResponse.parse(await res.json());
    expect(json.error.code).toBe(MCP_RPC_CODES.INVALID_PARAMS);
    expect(json.error.data?.decision).toBe('deny');
    expect(mockPrisma.authorization.create).not.toHaveBeenCalled();
  });

  it('rejects missing or mismatched agent credentials without creating authorization state', async () => {
    const noAuthRes = await POST(
      makeRpcRequest(
        {
          jsonrpc: '2.0',
          id: 3,
          method: 'authorize',
          params: { agent: agentId, tool: 'example.fetch', amount: 100, currency: 'USD' },
        },
        null,
      ),
    );
    expect(noAuthRes.status).toBe(401);
    const noAuthJson = JsonRpcErrorResponse.parse(await noAuthRes.json());
    expect(noAuthJson.error.code).toBe(MCP_RPC_CODES.UNAUTHORIZED);

    const mismatchRes = await POST(
      makeRpcRequest({
        jsonrpc: '2.0',
        id: 4,
        method: 'authorize',
        params: {
          agent: 'agt_99999999-9999-4999-8999-999999999999',
          tool: 'example.fetch',
          amount: 100,
          currency: 'USD',
        },
      }),
    );
    expect(mismatchRes.status).toBe(401);
    expect(mockPrisma.authorization.create).not.toHaveBeenCalled();
  });

  it('rejects disallowed vendor and over-cap charges without creating authorization state', async () => {
    const disallowedRes = await POST(
      makeRpcRequest({
        jsonrpc: '2.0',
        id: 5,
        method: 'authorize',
        params: {
          agent: agentId,
          tool: 'unlisted.vendor',
          amount: 100,
          currency: 'USD',
        },
      }),
    );
    expect(disallowedRes.status).toBe(409);
    const disallowedJson = JsonRpcErrorResponse.parse(await disallowedRes.json());
    expect(disallowedJson.error.code).toBe(MCP_RPC_CODES.VENDOR_NOT_ALLOWED);
    expect(disallowedJson.error.data?.reason).toBe('vendor_not_allowed');

    const overCapRes = await POST(
      makeRpcRequest({
        jsonrpc: '2.0',
        id: 6,
        method: 'authorize',
        params: {
          agent: agentId,
          tool: 'example.fetch',
          amount: 1_000_000, // $100 > $5 per-call cap
          currency: 'USD',
        },
      }),
    );
    expect(overCapRes.status).toBe(402);
    const overCapJson = JsonRpcErrorResponse.parse(await overCapRes.json());
    expect(overCapJson.error.code).toBe(MCP_RPC_CODES.CAP_EXCEEDED);
    expect(overCapJson.error.data?.reason).toBe('cap_exceeded');

    expect(mockPrisma.authorization.create).not.toHaveBeenCalled();
  });
});
