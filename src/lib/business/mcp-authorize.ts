// token minter for the `/mcp` JSON-RPC `authorize` method.
//
// Zero `server-only`, zero Prisma, zero `next/headers` — pure TypeScript so
// both `src/app/api/mcp/route.ts` and Vitest unit tests can import it directly.

import { randomBytes } from 'node:crypto';

/** Smallest billable unit convention from `/docs/quickstart` & `/docs/reference`: 100 = $0.01. */
export const UNITS_PER_CENT = 100;

/** Default authorization token lifetime (15 minutes). */
export const AUTHORIZATION_TTL_MS = 15 * 60 * 1000;

/** Built-in quickstart allow-list tool used when a workspace has no custom vendors yet. */
export const DEFAULT_QUICKSTART_ALLOWLIST: readonly string[] = ['example.fetch'];

/** Standard JSON-RPC 2.0 + Almoner domain error codes. */
export const MCP_RPC_CODES = {
  PARSE_ERROR: -32700,
  INVALID_REQUEST: -32600,
  METHOD_NOT_FOUND: -32601,
  INVALID_PARAMS: -32602,
  UNAUTHORIZED: -32001,
  CAP_EXCEEDED: -32002,
  NOT_FOUND: -32004,
  VENDOR_NOT_ALLOWED: -32009,
  TOKEN_EXPIRED: -32010,
} as const;

/**
 * Issues a cryptographically random authorization token: `az_<32 hex chars>`
 * (16 bytes = 128 bits of CSPRNG entropy), matching `/docs/quickstart`.
 */
export function mintAuthorizationToken(): string {
  return `az_${randomBytes(16).toString('hex')}`;
}

/**
 * Issues a cryptographically random settlement ID: `st_<32 hex chars>`
 * (16 bytes = 128 bits of CSPRNG entropy), matching `/docs/quickstart`.
 */
export function mintSettlementId(): string {
  return `st_${randomBytes(16).toString('hex')}`;
}

// A per-agent allowance restricts an approved tool. It cannot add vendors.
export function buildEffectiveAllowlist(
  vendors: ReadonlyArray<Pick<AllowlistVendorInput, 'name'>>,
): string[] {
  return vendors.length
    ? vendors.map((v) => normalizeTool(v.name))
    : [...DEFAULT_QUICKSTART_ALLOWLIST];
}

export interface WalletPolicyInput {
  dailyCapCents: number;
  perCallCapCents: number;
  perToolCapCents: number;
}

export interface AllowlistVendorInput {
  name: string;
  dailyCap: number;
  perCallCap: number;
}

export interface AgentSpendRuleInput {
  toolName: string;
  monthlyCapCents: number;
  perCallCapCents: number;
}

export interface EvaluateAuthorizeInput {
  amountUnits: number;
  tool: string;
  wallet: WalletPolicyInput;
  /** Already committed/settled spend today across all tools, in smallest billable units. */
  dailySpentUnits: number;
  /** Already committed/settled spend today on this tool, in smallest billable units. */
  toolSpentTodayUnits: number;
  /** Already committed/settled spend this month on this tool, in smallest billable units. */
  toolSpentMonthUnits: number;
  allowlistedVendors: ReadonlyArray<AllowlistVendorInput>;
  agentSpendRules: ReadonlyArray<AgentSpendRuleInput>;
}

export type AuthorizePolicyDecision =
  | {
      ok: true;
      decision: 'allow' | 'allowed-by-policy';
      remainingUnits: number;
    }
  | {
      ok: false;
      code: number;
      httpStatus: 402 | 409;
      reason: 'cap_exceeded' | 'vendor_not_allowed';
      message: string;
    };

export function normalizeTool(name: string): string {
  return name.trim().toLowerCase();
}

/**
 * Evaluates a requested charge against the agent's allow-list, per-call cap,
 * per-tool/vendor allowance, and daily wallet budget. Fail-closed on every check.
 */
export function evaluateAuthorizePolicy(input: EvaluateAuthorizeInput): AuthorizePolicyDecision {
  const normTool = normalizeTool(input.tool);

  const matchedVendor =
    input.allowlistedVendors.find((v) => normalizeTool(v.name) === normTool) ?? null;
  const matchedRule =
    input.agentSpendRules.find((r) => normalizeTool(r.toolName) === normTool) ?? null;

  const hasCustomPolicy = input.allowlistedVendors.length > 0;
  const isDefaultQuickstartTool =
    !hasCustomPolicy && DEFAULT_QUICKSTART_ALLOWLIST.includes(normTool);

  // 1. Vendor allow-list check
  if (!matchedVendor && !isDefaultQuickstartTool) {
    return {
      ok: false,
      code: MCP_RPC_CODES.VENDOR_NOT_ALLOWED,
      httpStatus: 409,
      reason: 'vendor_not_allowed',
      message: `Vendor "${input.tool}" is not on the allow-list.`,
    };
  }

  // 2. Effective per-call cap check
  const perCallCapsUnits: number[] = [input.wallet.perCallCapCents * UNITS_PER_CENT];
  if (matchedVendor) perCallCapsUnits.push(matchedVendor.perCallCap * UNITS_PER_CENT);
  if (matchedRule) perCallCapsUnits.push(matchedRule.perCallCapCents * UNITS_PER_CENT);
  const effectivePerCallCapUnits = Math.min(...perCallCapsUnits);

  if (input.amountUnits > effectivePerCallCapUnits) {
    return {
      ok: false,
      code: MCP_RPC_CODES.CAP_EXCEEDED,
      httpStatus: 402,
      reason: 'cap_exceeded',
      message: 'Requested charge exceeds per-call spend cap.',
    };
  }

  // 3. Per-tool / vendor allowance check
  const walletPerToolCapUnits = input.wallet.perToolCapCents * UNITS_PER_CENT;
  const vendorDailyCapUnits = matchedVendor ? matchedVendor.dailyCap * UNITS_PER_CENT : null;
  const effectiveToolDailyCapUnits =
    vendorDailyCapUnits !== null
      ? Math.min(walletPerToolCapUnits, vendorDailyCapUnits)
      : walletPerToolCapUnits;

  if (input.toolSpentTodayUnits + input.amountUnits > effectiveToolDailyCapUnits) {
    return {
      ok: false,
      code: MCP_RPC_CODES.CAP_EXCEEDED,
      httpStatus: 402,
      reason: 'cap_exceeded',
      message: 'Requested charge exceeds per-tool daily allowance.',
    };
  }

  if (matchedRule) {
    const ruleMonthlyCapUnits = matchedRule.monthlyCapCents * UNITS_PER_CENT;
    if (input.toolSpentMonthUnits + input.amountUnits > ruleMonthlyCapUnits) {
      return {
        ok: false,
        code: MCP_RPC_CODES.CAP_EXCEEDED,
        httpStatus: 402,
        reason: 'cap_exceeded',
        message: 'Requested charge exceeds per-tool monthly cap.',
      };
    }
  }

  // 4. Daily wallet budget cap check
  const dailyCapUnits = input.wallet.dailyCapCents * UNITS_PER_CENT;
  if (input.dailySpentUnits + input.amountUnits > dailyCapUnits) {
    return {
      ok: false,
      code: MCP_RPC_CODES.CAP_EXCEEDED,
      httpStatus: 402,
      reason: 'cap_exceeded',
      message: 'Requested charge exceeds daily wallet budget cap.',
    };
  }

  const remainingUnits = Math.max(0, dailyCapUnits - (input.dailySpentUnits + input.amountUnits));
  const decision = matchedRule ? 'allowed-by-policy' : 'allow';

  return {
    ok: true,
    decision,
    remainingUnits,
  };
}
