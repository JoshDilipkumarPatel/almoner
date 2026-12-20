// @vitest-environment node
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import {
  executeSandboxPayment,
  executeSandboxRefund,
  reconcileLedgerAndPayments,
} from '@/lib/business/payment-provider';
import { AlmonerRpcError, createAlmonerClient, parseUsdToUnits } from '@/lib/sdk/almoner-client';

vi.mock('server-only', () => ({}));
vi.mock('@/lib/db', () => ({ prisma: {} }));

const { POST } = await import('@/app/api/mcp/route');

function publicRpc(body: unknown) {
  return new Request('http://localhost:3000/mcp', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
}

describe('P1 MCP protocol interoperability', () => {
  it('supports initialize, server/discover, ping, notifications/initialized, and tools/list', async () => {
    const initRes = await POST(
      publicRpc({
        jsonrpc: '2.0',
        id: 1,
        method: 'initialize',
        params: { protocolVersion: '2025-03-26' },
      }),
    );
    expect(initRes.status).toBe(200);
    const initJson = (await initRes.json()) as {
      result: { protocolVersion: string; serverInfo: { name: string } };
    };
    expect(initJson.result.protocolVersion).toBe('2025-03-26');
    expect(initJson.result.serverInfo.name).toBe('almoner-mcp');

    const discoverRes = await POST(publicRpc({ jsonrpc: '2.0', id: 2, method: 'server/discover' }));
    expect(discoverRes.status).toBe(200);
    const discoverJson = (await discoverRes.json()) as {
      result: { protocolVersions: string[]; tools: Array<{ name: string }> };
    };
    expect(discoverJson.result.protocolVersions).toContain('2026-07-28');
    expect(discoverJson.result.tools.map((t) => t.name)).toEqual([
      'discover',
      'authorize',
      'settle',
      'compute_quote',
      'compute_reserve',
      'compute_settle',
      'refund',
    ]);

    const pingRes = await POST(publicRpc({ jsonrpc: '2.0', id: 3, method: 'ping' }));
    expect(pingRes.status).toBe(200);
    expect(await pingRes.json()).toEqual({ jsonrpc: '2.0', id: 3, result: {} });

    const notifRes = await POST(publicRpc({ jsonrpc: '2.0', method: 'notifications/initialized' }));
    expect(notifRes.status).toBe(202);
  });
});

describe('P1 Sandbox payment provider & reconciliation', () => {
  it('confirms sandbox payments, executes refunds, and reconciles 100% coverage & discrepancies', () => {
    const pay = executeSandboxPayment({
      settlementId: 'st_11111111111111111111111111111111',
      vendor: 'openai.com',
      amountUnits: 250,
      currency: 'USD',
    });
    expect(pay.providerPaymentId).toMatch(/^pay_sbx_[0-9a-f]{32}$/);
    expect(pay.status).toBe('confirmed');

    const refund = executeSandboxRefund();
    expect(refund.refundId).toMatch(/^ref_sbx_[0-9a-f]{32}$/);
    expect(refund.status).toBe('refunded');

    const clean = reconcileLedgerAndPayments(
      [
        {
          settlementId: 'st_11111111111111111111111111111111',
          agentId: 'agt_1',
          tool: 'openai.com',
          amountUnits: 250,
        },
      ],
      [
        {
          settlementId: 'st_11111111111111111111111111111111',
          providerPaymentId: pay.providerPaymentId,
          vendor: 'openai.com',
          amountUnits: 250,
          status: 'confirmed',
        },
      ],
    );
    expect(clean.coveragePct).toBe(100);
    expect(clean.missingProviderExecutions).toHaveLength(0);
    expect(clean.amountMismatches).toHaveLength(0);

    const drifted = reconcileLedgerAndPayments(
      [
        {
          settlementId: 'st_1',
          agentId: 'agt_1',
          tool: 'openai.com',
          amountUnits: 250,
        },
        {
          settlementId: 'st_2',
          agentId: 'agt_1',
          tool: 'openai.com',
          amountUnits: 100,
        },
      ],
      [
        {
          settlementId: 'st_1',
          providerPaymentId: 'pay_sbx_1',
          vendor: 'openai.com',
          amountUnits: 200, // mismatch!
          status: 'confirmed',
        },
      ],
    );
    expect(drifted.coveragePct).toBe(0);
    expect(drifted.missingProviderExecutions).toEqual(['st_2']);
    expect(drifted.amountMismatches).toHaveLength(1);
  });
});

describe('P1 Typed Almoner SDK & CLI', () => {
  it('converts decimal USD strings to exact smallest billable units without float drift', () => {
    expect(parseUsdToUnits('0.0250')).toBe(250);
    expect(parseUsdToUnits('$0.01')).toBe(100);
    expect(parseUsdToUnits('0.0001')).toBe(1);
    expect(parseUsdToUnits('10')).toBe(100_000);
    expect(parseUsdToUnits(250)).toBe(250);
    expect(() => parseUsdToUnits('0')).toThrow();
    expect(() => parseUsdToUnits('-1.00')).toThrow();
    expect(() => parseUsdToUnits('0.00001')).toThrow();
  });

  it('executes single-call almoner.pay() (authorize → settle) and propagates denials', async () => {
    const token = 'az_0123456789abcdef0123456789abcdef';
    const settlement = 'st_abcdef0123456789abcdef0123456789';
    const logEntry = `0x${'a'.repeat(64)}`;

    const mockFetch = vi.fn(async (_url: string | URL | Request, init?: RequestInit) => {
      const body = JSON.parse(String(init?.body)) as { id: number; method: string };
      if (body.method === 'authorize') {
        return new Response(
          JSON.stringify({
            jsonrpc: '2.0',
            id: body.id,
            result: {
              decision: 'allow',
              authorization: token,
              expiresAt: '2026-09-10T12:15:00.000Z',
              remainingUnits: 99_750,
            },
          }),
          { status: 200 },
        );
      }
      return new Response(
        JSON.stringify({
          jsonrpc: '2.0',
          id: body.id,
          result: {
            settlement,
            signature: null,
            logEntry,
            settledAt: '2026-09-10T12:00:01.000Z',
            amountUnits: 250,
            tool: 'compute-provider',
          },
        }),
        { status: 200 },
      );
    });

    const almoner = createAlmonerClient({
      baseUrl: 'https://almoner.app',
      apiKey: 'almoner_test_key',
      fetchImpl: mockFetch as unknown as typeof fetch,
    });

    const payment = await almoner.pay({
      agent: 'agt_11111111-1111-4111-8111-111111111111',
      vendor: 'compute-provider',
      amount: '0.0250',
      currency: 'USD',
      purpose: 'Run inference',
      idempotencyKey: 'inference-job-4821',
    });

    expect(payment).toMatchObject({
      decision: 'allow',
      authorization: token,
      settlement,
      logEntry,
      amountUnits: 250,
      vendor: 'compute-provider',
      remainingUnits: 99_750,
    });
    expect(mockFetch).toHaveBeenCalledTimes(2);

    // Denial propagation
    const denyClient = createAlmonerClient({
      baseUrl: 'https://almoner.app',
      apiKey: 'almoner_test_key',
      fetchImpl: (async () =>
        new Response(
          JSON.stringify({
            jsonrpc: '2.0',
            id: 1,
            error: {
              code: -32002,
              message: 'Cap exceeded.',
              data: { httpStatus: 402, decision: 'deny', reason: 'cap_exceeded' },
            },
          }),
          { status: 402 },
        )) as unknown as typeof fetch,
    });

    await expect(
      denyClient.pay({
        agent: 'agt_11111111-1111-4111-8111-111111111111',
        vendor: 'compute-provider',
        amount: '999.00',
      }),
    ).rejects.toBeInstanceOf(AlmonerRpcError);
  });

  it('ships an executable almoner CLI (`bin/almoner.mjs --help`)', () => {
    const cliPath = join(process.cwd(), 'bin', 'almoner.mjs');
    const output = execFileSync(process.execPath, [cliPath, '--help'], { encoding: 'utf-8' });
    expect(output).toContain('almoner discover [--json | --human]');
    expect(output).toContain('auth [--json | --human]');
    expect(output).toContain('almoner authorize');
    expect(output).toContain('almoner settle');
    expect(output).toContain('almoner pay');
    expect(output).toContain('almoner refund');
  });
});
