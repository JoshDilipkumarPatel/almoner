// Zero runtime dependencies beyond `zod` contracts; works in Node 20+, edge,
// and browser runtimes.

import {
  JsonRpcDiscoverSuccessResponse,
  JsonRpcErrorResponse,
  JsonRpcRefundSuccessResponse,
  JsonRpcSettleSuccessResponse,
  JsonRpcSuccessResponse,
  type McpAuthorizeResult,
  type McpDiscoverResult,
  type McpRefundResult,
  type McpSettleResult,
} from '@/lib/contracts/mcp-rpc';

export interface AlmonerClientOptions {
  /** Base URL of the Almoner server (e.g. `https://almoner.app`). */
  baseUrl: string;
  /** Agent bearer API key (`almoner_<64 hex>`). */
  apiKey: string;
  /** Optional default agent ID (`agt_...`). */
  defaultAgentId?: string;
  /** Optional custom fetch implementation (useful for tests). */
  fetchImpl?: typeof fetch;
}

export class AlmonerRpcError extends Error {
  readonly code: number;
  readonly httpStatus: number;
  readonly reason: string;
  readonly data?: Record<string, unknown>;

  constructor(params: {
    code: number;
    message: string;
    httpStatus: number;
    reason: string;
    data?: Record<string, unknown>;
  }) {
    super(params.message);
    this.name = 'AlmonerRpcError';
    this.code = params.code;
    this.httpStatus = params.httpStatus;
    this.reason = params.reason;
    this.data = params.data;
  }
}

/**
 * Converts a human-readable USD decimal string (e.g. `"0.0250"`, `"1.5"`, `"$0.01"`)
 * into exact smallest billable units (`100` = `$0.01`, `10_000` = `$1.00`) without
 * floating-point precision loss. Accepts up to 4 decimal places.
 */
export function parseUsdToUnits(usd: string | number): number {
  if (typeof usd === 'number') {
    if (!Number.isInteger(usd) || usd <= 0) {
      throw new Error('Numeric amount must be a positive integer in smallest billable units.');
    }
    if (usd > 2_147_483_647) throw new Error('Amount exceeds maximum supported charge.');
    return usd;
  }
  const cleaned = usd.trim().replace(/^\$/, '');
  const match = /^(\d+)(?:\.(\d{1,4}))?$/.exec(cleaned);
  if (!match) {
    throw new Error(
      `Invalid USD amount "${usd}". Expected a positive decimal with up to 4 decimal places (e.g. "0.0250").`,
    );
  }
  const whole = Number.parseInt(match[1] ?? '0', 10);
  const frac = (match[2] ?? '').padEnd(4, '0');
  const units = whole * 10_000 + Number.parseInt(frac, 10);
  if (!Number.isSafeInteger(units) || units <= 0) {
    throw new Error(`Amount "${usd}" must be greater than zero.`);
  }
  if (units > 2_147_483_647) throw new Error('Amount exceeds maximum supported charge.');
  return units;
}

export interface PayParams {
  agent?: string;
  vendor: string;
  /** USD decimal string (e.g. `"0.0250"`) or integer smallest billable units (`250`). */
  amount: string | number;
  currency?: 'USD';
  purpose?: string;
  idempotencyKey?: string;
}

export interface PayReceipt {
  decision: 'allow' | 'allowed-by-policy';
  authorization: string;
  settlement: string;
  logEntry: string;
  signature: string | null;
  settledAt: string;
  amountUnits: number;
  vendor: string;
  remainingUnits: number;
}

export class AlmonerClient {
  private readonly endpoint: string;
  private readonly apiKey: string;
  private readonly defaultAgentId?: string;
  private readonly fetchImpl: typeof fetch;
  private seq = 1;

  constructor(options: AlmonerClientOptions) {
    const trimmed = options.baseUrl.replace(/\/+$/, '');
    this.endpoint = trimmed.endsWith('/mcp') ? trimmed : `${trimmed}/mcp`;
    this.apiKey = options.apiKey;
    this.defaultAgentId = options.defaultAgentId;
    this.fetchImpl = options.fetchImpl ?? fetch;
  }

  private async rpc(method: string, params?: Record<string, unknown>) {
    const id = this.seq++;
    const res = await this.fetchImpl(this.endpoint, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        authorization: `Bearer ${this.apiKey}`,
      },
      body: JSON.stringify({
        jsonrpc: '2.0',
        id,
        method,
        ...(params ? { params } : {}),
      }),
    });

    const json: unknown = await res.json().catch(() => null);
    if (!res.ok || (json !== null && typeof json === 'object' && 'error' in json)) {
      const parsedErr = JsonRpcErrorResponse.safeParse(json);
      if (parsedErr.success) {
        throw new AlmonerRpcError({
          code: parsedErr.data.error.code,
          message: parsedErr.data.error.message,
          httpStatus: parsedErr.data.error.data?.httpStatus ?? res.status,
          reason: parsedErr.data.error.data?.reason ?? 'rpc_error',
          data: parsedErr.data.error.data,
        });
      }
      throw new AlmonerRpcError({
        code: -32603,
        message: `Almoner MCP request failed with HTTP ${res.status}`,
        httpStatus: res.status,
        reason: 'http_error',
      });
    }
    return json;
  }

  async discover(): Promise<McpDiscoverResult> {
    const json = await this.rpc('discover');
    return JsonRpcDiscoverSuccessResponse.parse(json).result;
  }

  async authorize(params: {
    agent?: string;
    vendor: string;
    amount: string | number;
    currency?: 'USD';
    purpose?: string;
    idempotencyKey?: string;
  }): Promise<McpAuthorizeResult> {
    const agent = params.agent ?? this.defaultAgentId;
    if (!agent) throw new Error('Agent ID is required (pass `agent` or `defaultAgentId`).');
    const amountUnits = parseUsdToUnits(params.amount);
    const json = await this.rpc('authorize', {
      agent,
      tool: params.vendor,
      amount: amountUnits,
      currency: params.currency ?? 'USD',
      ...(params.purpose ? { purpose: params.purpose } : {}),
      ...(params.idempotencyKey ? { idempotencyKey: params.idempotencyKey } : {}),
    });
    return JsonRpcSuccessResponse.parse(json).result;
  }

  async settle(params: {
    authorization: string;
    vendor?: string;
    amount?: string | number;
  }): Promise<McpSettleResult> {
    const json = await this.rpc('settle', {
      authorization: params.authorization,
      ...(params.vendor ? { tool: params.vendor } : {}),
      ...(params.amount !== undefined ? { amount: parseUsdToUnits(params.amount) } : {}),
    });
    return JsonRpcSettleSuccessResponse.parse(json).result;
  }

  async refund(params: { settlement: string; reason?: string }): Promise<McpRefundResult> {
    const json = await this.rpc('refund', {
      settlement: params.settlement,
      ...(params.reason ? { reason: params.reason } : {}),
    });
    return JsonRpcRefundSuccessResponse.parse(json).result;
  }

  /**
   * Single-call payment helper: authorizes the charge against policy and
   * immediately settles it onto the signed ledger.
   */
  async pay(params: PayParams): Promise<PayReceipt> {
    const auth = await this.authorize(params);
    const settled = await this.settle({
      authorization: auth.authorization,
      vendor: params.vendor,
      amount: params.amount,
    });
    return {
      decision: auth.decision,
      authorization: auth.authorization,
      settlement: settled.settlement,
      logEntry: settled.logEntry,
      signature: settled.signature,
      settledAt: settled.settledAt,
      amountUnits: settled.amountUnits,
      vendor: settled.tool,
      remainingUnits: auth.remainingUnits,
    };
  }
}

export function createAlmonerClient(options: AlmonerClientOptions): AlmonerClient {
  return new AlmonerClient(options);
}
