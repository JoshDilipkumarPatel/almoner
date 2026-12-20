import 'server-only';
import type { LedgerEntry, Prisma, Wallet } from '@prisma/client';
import { NextResponse } from 'next/server';
import { hashApiKey } from '@/lib/business/agents';
import type { ConsumeFailureReason } from '@/lib/business/authorization-consume';
import { validateAuthorizationForConsume } from '@/lib/business/authorization-consume';
import {
  consumeAuthorizationToken,
  createAuthorizationRecord,
} from '@/lib/business/authorization-store';
import {
  COMPUTE_VENDOR,
  ComputeQuoteParams,
  ComputeReserveParams,
  ComputeSettleParams,
  issueQuote,
  readQuote,
  readReservationTerms,
} from '@/lib/business/compute-purchase';
import { normalizeEmail } from '@/lib/business/engagement';
import { appendEntry, expireHold, verifyLedgerEntry } from '@/lib/business/ledger';
import {
  AUTHORIZATION_TTL_MS,
  MCP_RPC_CODES,
  mintAuthorizationToken,
  mintSettlementId,
  normalizeTool,
} from '@/lib/business/mcp-authorize';
import { executeSandboxPayment, executeSandboxRefund } from '@/lib/business/payment-provider';
import { ensureWallet, lockAccount } from '@/lib/business/wallet';
import { readBudget } from '@/lib/business/wallet-budget';
import {
  JsonRpcDiscoverSuccessResponse,
  JsonRpcErrorResponse,
  type JsonRpcId,
  JsonRpcRefundSuccessResponse,
  JsonRpcRequestEnvelope,
  JsonRpcSettleSuccessResponse,
  JsonRpcSuccessResponse,
  McpAuthorizeParams,
  McpRefundParams,
  McpSettleParams,
} from '@/lib/contracts/mcp-rpc';
import { prisma } from '@/lib/db';

export const dynamic = 'force-dynamic';

const MCP_TOOLS_CATALOG = [
  {
    name: 'discover',
    description: 'Discover the agent payment identity, spend caps, remaining budget, and policy.',
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
  },
  {
    name: 'authorize',
    description: 'Request a single-use authorization token for a charge against policy.',
    inputSchema: {
      type: 'object',
      required: ['agent', 'tool', 'amount'],
      properties: {
        agent: { type: 'string', description: 'Deterministic agent ID (agt_...)' },
        tool: { type: 'string', description: 'Vendor or tool identifier on the allow-list' },
        amount: {
          type: 'integer',
          description: 'Amount in smallest billable unit (100 = $0.01 USD)',
        },
        currency: { type: 'string', enum: ['USD'], default: 'USD' },
        idempotencyKey: { type: 'string', description: 'Reuse this key to retry the same charge.' },
        purpose: { type: 'string', description: 'Optional human-readable purpose' },
      },
    },
  },
  {
    name: 'settle',
    description: 'Consume an approved authorization token and record a settled ledger entry.',
    inputSchema: {
      type: 'object',
      required: ['authorization'],
      properties: {
        authorization: { type: 'string', description: 'Authorization token (az_...)' },
        tool: { type: 'string', description: 'Optional vendor check' },
        amount: { type: 'integer', description: 'Optional amount check in smallest billable unit' },
      },
    },
  },
  {
    name: 'compute_quote',
    description: 'Quote a maximum runtime with the allowlisted synthetic compute provider.',
    inputSchema: {
      type: 'object',
      required: ['maxSeconds'],
      properties: { maxSeconds: { type: 'integer', minimum: 1, maximum: 3600 } },
      additionalProperties: false,
    },
  },
  {
    name: 'compute_reserve',
    description: 'Reserve the quoted maximum once under the current wallet policy.',
    inputSchema: {
      type: 'object',
      required: ['quote'],
      properties: { quote: { type: 'string' } },
      additionalProperties: false,
    },
  },
  {
    name: 'compute_settle',
    description:
      'Settle a reservation from simulated positive runtime; no live compute is purchased.',
    inputSchema: {
      type: 'object',
      required: ['authorization', 'usedSeconds'],
      properties: {
        authorization: { type: 'string' },
        usedSeconds: { type: 'integer', minimum: 1, maximum: 3600 },
      },
      additionalProperties: false,
    },
  },
  {
    name: 'refund',
    description: 'Refund a previously settled sandbox payment and append a reversal ledger entry.',
    inputSchema: {
      type: 'object',
      required: ['settlement'],
      properties: {
        settlement: { type: 'string', description: 'Settlement ID (st_...)' },
        reason: { type: 'string', description: 'Optional refund reason' },
      },
    },
  },
] as const;

const MCP_SERVER_INFO = {
  name: 'almoner-mcp',
  version: '1.0.0',
} as const;

const MCP_PROTOCOL_VERSIONS = ['2026-07-28', '2025-03-26', '2024-11-05'] as const;

function extractBearerToken(req: Request): string | null {
  const header = req.headers.get('authorization');
  if (!header) return null;
  const match = /^Bearer\s+(\S+)$/i.exec(header.trim());
  return match?.[1] ?? null;
}

function rpcError(
  id: JsonRpcId,
  code: number,
  message: string,
  httpStatus: number,
  data?: {
    httpStatus: number;
    decision: 'deny';
    reason: string;
    [key: string]: unknown;
  },
) {
  const body = JsonRpcErrorResponse.parse({
    jsonrpc: '2.0',
    id,
    error: {
      code,
      message,
      ...(data ? { data } : {}),
    },
  });
  return NextResponse.json(body, { status: httpStatus });
}

function unwrapMethodAndParams(
  method: string,
  params: unknown,
): {
  resolvedMethod: string;
  resolvedParams: unknown;
} {
  if (
    method === 'tools/call' &&
    params !== null &&
    typeof params === 'object' &&
    'name' in params &&
    typeof (params as { name?: unknown }).name === 'string'
  ) {
    const callParams = params as { name: string; arguments?: unknown };
    return {
      resolvedMethod: callParams.name,
      resolvedParams: callParams.arguments ?? {},
    };
  }
  return { resolvedMethod: method, resolvedParams: params };
}

interface AuthenticatedAgent {
  id: string;
  userId: string;
  agentId: string;
}

async function authenticateAgent(
  req: Request,
  rpcId: JsonRpcId,
): Promise<{ ok: true; agent: AuthenticatedAgent } | { ok: false; response: NextResponse }> {
  const bearer = extractBearerToken(req);
  if (!bearer) {
    return {
      ok: false,
      response: rpcError(
        rpcId,
        MCP_RPC_CODES.UNAUTHORIZED,
        'Missing Authorization: Bearer <ALMONER_KEY> header.',
        401,
        {
          httpStatus: 401,
          decision: 'deny',
          reason: 'unauthorized',
        },
      ),
    };
  }

  const apiKeyHash = hashApiKey(bearer);
  const agentRow = await prisma.agent.findFirst({
    where: { apiKeyHash },
    select: {
      id: true,
      userId: true,
      agentId: true,
    },
  });

  if (!agentRow) {
    return {
      ok: false,
      response: rpcError(rpcId, MCP_RPC_CODES.UNAUTHORIZED, 'Invalid agent API key.', 401, {
        httpStatus: 401,
        decision: 'deny',
        reason: 'unauthorized',
      }),
    };
  }

  return { ok: true, agent: agentRow };
}

function rpcCodeForConsumeFailure(reason: ConsumeFailureReason): number {
  switch (reason) {
    case 'not_found':
    case 'already_consumed':
      return MCP_RPC_CODES.NOT_FOUND;
    case 'expired':
      return MCP_RPC_CODES.TOKEN_EXPIRED;
    case 'agent_mismatch':
      return MCP_RPC_CODES.UNAUTHORIZED;
    case 'vendor_mismatch':
    case 'amount_mismatch':
      return MCP_RPC_CODES.VENDOR_NOT_ALLOWED;
  }
}

type Tx = Prisma.TransactionClient;

async function track(
  tx: Tx,
  agent: AuthenticatedAgent,
  step: 'discover' | 'authorize' | 'settle',
  detail: string,
  now: Date,
) {
  const { userId, agentId } = agent;
  const owner = await tx.user.findUnique({ where: { id: userId }, select: { email: true } });
  await tx.agent.update({ where: { id: agent.id }, data: { lastUsedAt: now } });
  await tx.quickstartStepEvent.create({
    data: { userId, agentId, email: normalizeEmail(owner?.email), step, detail },
  });
}

function receipt(id: JsonRpcId, entry: LedgerEntry) {
  if (!verifyLedgerEntry(entry)) throw new Error('Invalid receipt');
  return NextResponse.json(
    JsonRpcSettleSuccessResponse.parse({
      jsonrpc: '2.0',
      id,
      result: {
        settlement: entry.settlementId,
        logEntry: entry.hash,
        signature: entry.signature,
        settledAt: entry.createdAt.toISOString(),
        amountUnits: entry.amountUnits,
        tool: entry.tool,
      },
    }),
  );
}

function approved(
  id: JsonRpcId,
  auth: { token: string; expiresAt: Date; decision: string },
  remainingUnits: number,
) {
  return NextResponse.json(
    JsonRpcSuccessResponse.parse({
      jsonrpc: '2.0',
      id,
      result: {
        decision: auth.decision,
        authorization: auth.token,
        expiresAt: auth.expiresAt.toISOString(),
        remainingUnits,
      },
    }),
  );
}

async function authorize(
  tx: Tx,
  agent: AuthenticatedAgent,
  wallet: Wallet,
  id: JsonRpcId,
  params: McpAuthorizeParams,
  now: Date,
  compute?: { expiresMs: number },
) {
  const { agentId, userId } = agent;
  const { idempotencyKey, amount, purpose } = params;
  const tool = normalizeTool(params.tool);
  if (!compute && (tool === COMPUTE_VENDOR || idempotencyKey?.startsWith('compute:')))
    return rpcError(
      id,
      -32602,
      'Use the compute quote and reservation workflow for this vendor.',
      422,
    );
  if (idempotencyKey) {
    const prior = await tx.authorization.findUnique({
      where: { agentId_idempotencyKey: { agentId, idempotencyKey } },
    });
    if (prior) {
      if (
        prior.userId !== userId ||
        prior.tool !== tool ||
        (!compute && prior.amountUnits !== amount) ||
        prior.purpose !== (purpose ?? null)
      ) {
        return rpcError(id, -32012, 'Idempotency key already used for a different charge.', 409, {
          httpStatus: 409,
          decision: 'deny',
          reason: 'idempotency_conflict',
        });
      }
      return approved(id, prior, Number(prior.remainingUnits));
    }
  }
  if (compute && compute.expiresMs <= now.getTime())
    return rpcError(id, -32010, 'Compute quote expired; request a new quote.', 410);
  const budget = await readBudget(tx, wallet, now);
  const { decision, policy } = budget.check(tool, amount);
  const event = { tool, amountUnits: amount, purpose, createdAt: now, policy };
  if (!decision.ok) {
    await appendEntry(tx, wallet, { ...event, kind: 'denied', reason: decision.reason });
    return rpcError(id, decision.code, decision.message, decision.httpStatus, {
      httpStatus: decision.httpStatus,
      decision: 'deny',
      reason: decision.reason,
      tool,
    });
  }
  // A hold never straddles a daily or monthly UTC reset.
  const midnight = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1);
  const auth = await createAuthorizationRecord(tx, {
    token: mintAuthorizationToken(),
    userId,
    agentId,
    vendor: tool,
    amountUnits: amount,
    purpose,
    decision: decision.decision,
    now,
    idempotencyKey,
    remainingUnits: decision.remainingUnits,
    ttlMs: Math.min(AUTHORIZATION_TTL_MS, midnight - now.getTime()),
  });
  await appendEntry(tx, wallet, {
    ...event,
    kind: 'authorized',
    authorizationId: auth.id,
    policy: { ...policy, expiresAt: auth.expiresAt.toISOString() },
  });
  await track(tx, agent, 'authorize', `${tool}:${amount}`, now);
  return approved(id, auth, decision.remainingUnits);
}

async function settle(
  tx: Tx,
  agent: AuthenticatedAgent,
  wallet: Wallet,
  id: JsonRpcId,
  params: McpSettleParams,
  now: Date,
  usedSeconds?: number,
) {
  const { agentId, userId } = agent;
  const token = params.authorization;
  const hold = await tx.authorization.findFirst({ where: { token, userId, agentId } });
  const isCompute = hold?.tool === COMPUTE_VENDOR;
  if (hold && isCompute !== (usedSeconds !== undefined))
    return rpcError(id, -32602, 'Use the settlement method that matches the reservation.', 422);
  const terms = isCompute ? readReservationTerms(hold?.purpose ?? null) : null;
  if (usedSeconds !== undefined && hold && (!terms || usedSeconds > terms.maxSeconds))
    return rpcError(id, -32002, 'Usage exceeds the quoted runtime; no charge was made.', 402);
  const actual = usedSeconds !== undefined && terms ? usedSeconds * terms.rateUnits : undefined;
  const expected = { agentId, vendor: params.vendor, amountUnits: params.amountUnits };
  const validation = validateAuthorizationForConsume(hold, expected, now);
  if (!validation.ok) {
    if (hold && validation.reason === 'already_consumed') {
      const existing = await tx.ledgerEntry.findFirst({
        where: { userId, agentId, walletId: wallet.id, authorizationId: hold.id, kind: 'settled' },
      });
      if (existing) {
        if (actual !== undefined && existing.amountUnits !== actual)
          return rpcError(id, -32012, 'This reservation was settled with different usage.', 409);
        return receipt(id, existing);
      }
    }
    if (hold?.status === 'authorized' && validation.reason === 'expired')
      await expireHold(tx, wallet, hold);
    return rpcError(
      id,
      rpcCodeForConsumeFailure(validation.reason),
      validation.message,
      validation.httpStatus,
      {
        httpStatus: validation.httpStatus,
        decision: 'deny',
        reason: validation.reason,
      },
    );
  }
  const auth = validation.record;
  // Recheck current policy, excluding exactly this outstanding reservation.
  const budget = await readBudget(tx, wallet, now, auth.id);
  const finalUnits = actual ?? auth.amountUnits;
  const { decision, policy } = budget.check(auth.tool, finalUnits);
  const event = {
    tool: auth.tool,
    amountUnits: finalUnits,
    purpose: terms ? 'Sandbox compute purchase' : auth.purpose,
    createdAt: now,
    policy,
  };
  if (!decision.ok) {
    await appendEntry(tx, wallet, {
      ...event,
      kind: 'denied',
      reason: decision.reason,
      policy: { ...policy, attemptedSettlement: auth.id },
    });
    return rpcError(id, decision.code, decision.message, decision.httpStatus, {
      httpStatus: decision.httpStatus,
      decision: 'deny',
      reason: decision.reason,
      tool: auth.tool,
    });
  }
  const consumed = await consumeAuthorizationToken(tx, { ...expected, token, now });
  if (!consumed.ok) throw new Error('Reservation changed during settlement');
  if (finalUnits !== auth.amountUnits) {
    await tx.authorization.update({
      where: { id: auth.id },
      data: {
        amountUnits: finalUnits,
        amountCents: finalUnits % 100 === 0 ? finalUnits / 100 : null,
      },
    });
  }
  const settlementId = mintSettlementId();
  const execution = executeSandboxPayment({
    settlementId,
    vendor: auth.tool,
    amountUnits: finalUnits,
    currency: 'USD',
    now,
  });
  if (tx.paymentExecution) {
    await tx.paymentExecution.create({
      data: {
        providerPaymentId: execution.providerPaymentId,
        settlementId,
        authorizationId: auth.id,
        userId,
        agentId,
        walletId: wallet.id,
        vendor: auth.tool,
        amountUnits: finalUnits,
        currency: 'USD',
        provider: execution.provider,
        status: execution.status,
        confirmedAt: execution.confirmedAt,
        reconciledAt: execution.confirmedAt,
      },
    });
  }
  const entry = await appendEntry(tx, wallet, {
    ...event,
    kind: 'settled',
    authorizationId: auth.id,
    settlementId,
    policy: {
      ...policy,
      provider: execution.provider,
      providerPaymentId: execution.providerPaymentId,
      ...(terms && usedSeconds !== undefined
        ? {
            quoteId: terms.quoteId,
            maxSeconds: terms.maxSeconds,
            usedSeconds,
            rateUnits: terms.rateUnits,
            reservedUnits: terms.maxSeconds * terms.rateUnits,
            releasedUnits: terms.maxSeconds * terms.rateUnits - finalUnits,
          }
        : {}),
    },
  });
  await track(tx, agent, 'settle', settlementId, now);
  return receipt(id, entry);
}

async function refund(
  tx: Tx,
  agent: AuthenticatedAgent,
  wallet: Wallet,
  id: JsonRpcId,
  params: McpRefundParams,
  now: Date,
) {
  const { agentId, userId } = agent;
  const settled = await tx.ledgerEntry.findFirst({
    where: {
      userId,
      agentId,
      walletId: wallet.id,
      settlementId: params.settlement,
      kind: 'settled',
    },
  });
  if (!settled) {
    return rpcError(id, MCP_RPC_CODES.NOT_FOUND, 'Settlement not found.', 404, {
      httpStatus: 404,
      decision: 'deny',
      reason: 'not_found',
    });
  }

  // Idempotent refund: return existing refund ledger entry if already refunded.
  if (settled.authorizationId) {
    const existingRefund = await tx.ledgerEntry.findFirst({
      where: {
        userId,
        agentId,
        walletId: wallet.id,
        authorizationId: settled.authorizationId ?? undefined,
        kind: 'refunded',
      },
    });
    if (existingRefund) {
      const existingPolicy =
        existingRefund.policy && typeof existingRefund.policy === 'object'
          ? (existingRefund.policy as { refundId?: string })
          : {};
      return NextResponse.json(
        JsonRpcRefundSuccessResponse.parse({
          jsonrpc: '2.0',
          id,
          result: {
            refundId: existingPolicy.refundId ?? 'ref_sbx_00000000000000000000000000000000',
            settlement: params.settlement,
            status: 'refunded',
            refundedAt: existingRefund.createdAt.toISOString(),
            logEntry: existingRefund.hash,
            signature: existingRefund.signature,
            amountUnits: existingRefund.amountUnits,
            tool: existingRefund.tool,
          },
        }),
      );
    }
  }

  const sandboxRefund = executeSandboxRefund(now);
  if (tx.paymentExecution) {
    await tx.paymentExecution.updateMany({
      where: { settlementId: params.settlement, userId, agentId },
      data: {
        status: 'refunded',
        refundId: sandboxRefund.refundId,
        refundedAt: sandboxRefund.refundedAt,
      },
    });
  }

  const refundEntry = await appendEntry(tx, wallet, {
    kind: 'refunded',
    amountUnits: settled.amountUnits,
    tool: settled.tool,
    purpose: params.reason ?? settled.purpose,
    reason: params.reason ?? 'requested_by_agent',
    authorizationId: settled.authorizationId ?? undefined,
    createdAt: now,
    policy: {
      provider: sandboxRefund.provider,
      refundId: sandboxRefund.refundId,
      refundedSettlement: params.settlement,
    },
  });

  return NextResponse.json(
    JsonRpcRefundSuccessResponse.parse({
      jsonrpc: '2.0',
      id,
      result: {
        refundId: sandboxRefund.refundId,
        settlement: params.settlement,
        status: 'refunded',
        refundedAt: sandboxRefund.refundedAt.toISOString(),
        logEntry: refundEntry.hash,
        signature: refundEntry.signature,
        amountUnits: refundEntry.amountUnits,
        tool: refundEntry.tool,
      },
    }),
  );
}

export async function POST(req: Request) {
  // 1. Parse JSON body
  let raw: unknown;
  try {
    raw = await req.json();
  } catch {
    return rpcError(null, MCP_RPC_CODES.PARSE_ERROR, 'Invalid JSON body.', 400, {
      httpStatus: 400,
      decision: 'deny',
      reason: 'parse_error',
    });
  }

  // 2. Validate JSON-RPC 2.0 envelope
  const envelope = JsonRpcRequestEnvelope.safeParse(raw);
  if (!envelope.success) {
    const fallbackId =
      raw !== null &&
      typeof raw === 'object' &&
      'id' in raw &&
      (typeof (raw as { id?: unknown }).id === 'string' ||
        typeof (raw as { id?: unknown }).id === 'number')
        ? ((raw as { id: string | number }).id ?? null)
        : null;
    return rpcError(
      fallbackId,
      MCP_RPC_CODES.INVALID_REQUEST,
      'Invalid JSON-RPC 2.0 request envelope.',
      400,
      {
        httpStatus: 400,
        decision: 'deny',
        reason: 'invalid_request',
      },
    );
  }

  const rpcId: JsonRpcId = envelope.data.id ?? null;
  const { resolvedMethod, resolvedParams } = unwrapMethodAndParams(
    envelope.data.method,
    envelope.data.params,
  );

  // Public MCP protocol handshake & capability discovery (supports both
  // legacy `initialize` and current `server/discover` conventions).
  if (resolvedMethod === 'initialize') {
    const requestedVersion =
      resolvedParams &&
      typeof resolvedParams === 'object' &&
      'protocolVersion' in resolvedParams &&
      typeof (resolvedParams as { protocolVersion?: unknown }).protocolVersion === 'string'
        ? (resolvedParams as { protocolVersion: string }).protocolVersion
        : MCP_PROTOCOL_VERSIONS[0];
    const protocolVersion = (MCP_PROTOCOL_VERSIONS as readonly string[]).includes(requestedVersion)
      ? requestedVersion
      : MCP_PROTOCOL_VERSIONS[0];

    return NextResponse.json(
      {
        jsonrpc: '2.0',
        id: rpcId,
        result: {
          protocolVersion,
          capabilities: {
            tools: { listChanged: false },
          },
          serverInfo: MCP_SERVER_INFO,
        },
      },
      { status: 200 },
    );
  }

  if (resolvedMethod === 'server/discover') {
    return NextResponse.json(
      {
        jsonrpc: '2.0',
        id: rpcId,
        result: {
          serverInfo: MCP_SERVER_INFO,
          protocolVersions: MCP_PROTOCOL_VERSIONS,
          capabilities: {
            tools: { listChanged: false },
          },
          auth: {
            schemes: ['bearer'],
            header: 'Authorization: Bearer <ALMONER_KEY>',
          },
          tools: MCP_TOOLS_CATALOG,
        },
      },
      { status: 200 },
    );
  }

  if (resolvedMethod === 'notifications/initialized') {
    return new NextResponse(null, { status: 202 });
  }

  if (resolvedMethod === 'ping') {
    return NextResponse.json({ jsonrpc: '2.0', id: rpcId, result: {} }, { status: 200 });
  }

  if (resolvedMethod === 'tools/list') {
    return NextResponse.json(
      {
        jsonrpc: '2.0',
        id: rpcId,
        result: { tools: MCP_TOOLS_CATALOG },
      },
      { status: 200 },
    );
  }

  if (
    resolvedMethod !== 'discover' &&
    resolvedMethod !== 'authorize' &&
    resolvedMethod !== 'settle' &&
    resolvedMethod !== 'refund' &&
    resolvedMethod !== 'compute_quote' &&
    resolvedMethod !== 'compute_reserve' &&
    resolvedMethod !== 'compute_settle'
  ) {
    return rpcError(
      rpcId,
      MCP_RPC_CODES.METHOD_NOT_FOUND,
      `Method "${resolvedMethod}" not found.`,
      404,
      {
        httpStatus: 404,
        decision: 'deny',
        reason: 'method_not_found',
      },
    );
  }

  const args =
    resolvedMethod === 'authorize'
      ? McpAuthorizeParams.safeParse(resolvedParams)
      : resolvedMethod === 'settle'
        ? McpSettleParams.safeParse(resolvedParams)
        : resolvedMethod === 'refund'
          ? McpRefundParams.safeParse(resolvedParams)
          : resolvedMethod === 'compute_quote'
            ? ComputeQuoteParams.safeParse(resolvedParams)
            : resolvedMethod === 'compute_reserve'
              ? ComputeReserveParams.safeParse(resolvedParams)
              : resolvedMethod === 'compute_settle'
                ? ComputeSettleParams.safeParse(resolvedParams)
                : null;
  if (args && !args.success) {
    return rpcError(rpcId, MCP_RPC_CODES.INVALID_PARAMS, 'Invalid payment parameters.', 422, {
      httpStatus: 422,
      decision: 'deny',
      reason: 'invalid_params',
      errors: args.error.flatten().fieldErrors,
    });
  }
  try {
    const auth = await authenticateAgent(req, rpcId);
    if (!auth.ok) return auth.response;
    const agent = auth.agent;
    if (args && 'agent' in args.data && args.data.agent !== agent.agentId) {
      return rpcError(rpcId, MCP_RPC_CODES.UNAUTHORIZED, 'Agent mismatch.', 401, {
        httpStatus: 401,
        decision: 'deny',
        reason: 'agent_mismatch',
      });
    }
    return await prisma.$transaction(
      async (tx) => {
        await lockAccount(tx, agent.userId);
        // Another transaction may have rotated the key while this request waited.
        const active = await tx.agent.findFirst({
          where: {
            id: agent.id,
            userId: agent.userId,
            apiKeyHash: hashApiKey(extractBearerToken(req) ?? ''),
          },
          select: { id: true },
        });
        if (!active)
          return rpcError(rpcId, MCP_RPC_CODES.UNAUTHORIZED, 'Invalid agent API key.', 401);
        const wallet = await ensureWallet(tx, agent);
        const [clock] = await tx.$queryRaw<{ now: Date }[]>`SELECT clock_timestamp() AS now`;
        if (!clock) throw new Error('Missing database time');
        const { now } = clock;
        if (!args) {
          const budget = await readBudget(tx, wallet, now);
          const result = budget.discover();
          await track(tx, agent, 'discover', `remaining:${result.remaining}`, now);
          return NextResponse.json(
            JsonRpcDiscoverSuccessResponse.parse({ jsonrpc: '2.0', id: rpcId, result }),
          );
        }
        if ('agent' in args.data) {
          return authorize(tx, agent, wallet, rpcId, args.data, now);
        }
        if ('settlement' in args.data) {
          return refund(tx, agent, wallet, rpcId, args.data, now);
        }
        if ('maxSeconds' in args.data) {
          const budget = await readBudget(tx, wallet, now);
          const quote = issueQuote(agent, args.data.maxSeconds, now);
          const { decision } = budget.check(COMPUTE_VENDOR, quote.maxChargeUnits);
          if (!decision.ok)
            return rpcError(rpcId, decision.code, decision.message, decision.httpStatus, {
              reason: decision.reason,
              httpStatus: decision.httpStatus,
              decision: 'deny',
            });
          return NextResponse.json({ jsonrpc: '2.0', id: rpcId, result: quote });
        }
        if ('quote' in args.data) {
          const terms = readQuote(args.data.quote, agent);
          if (!terms) return rpcError(rpcId, -32602, 'Invalid compute quote for this agent.', 422);
          return authorize(
            tx,
            agent,
            wallet,
            rpcId,
            {
              agent: agent.agentId,
              tool: COMPUTE_VENDOR,
              currency: 'USD',
              amount: terms.maxSeconds * terms.rateUnits,
              purpose: JSON.stringify(terms),
              idempotencyKey: `compute:${terms.quoteId}`,
            },
            now,
            { expiresMs: terms.expiresMs },
          );
        }
        if ('usedSeconds' in args.data) {
          if (!process.env.ALMONER_LEDGER_PRIVATE_KEY)
            return rpcError(rpcId, -32603, 'Signed compute settlement is not configured.', 503);
          return settle(
            tx,
            agent,
            wallet,
            rpcId,
            {
              authorization: args.data.authorization,
              vendor: COMPUTE_VENDOR,
              amountUnits: undefined,
            },
            now,
            args.data.usedSeconds,
          );
        }
        return settle(tx, agent, wallet, rpcId, args.data, now);
      },
      { isolationLevel: 'ReadCommitted', maxWait: 10000, timeout: 15000 },
    );
  } catch {
    return rpcError(rpcId, -32603, 'Wallet operation could not be completed.', 500);
  }
}
