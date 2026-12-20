// MCP authorization token during settlement.
//
// Zero `server-only`, zero Prisma — pure TypeScript so both the server-side
// store (`src/lib/business/authorization-store.ts`) and Vitest unit tests can
// import it directly.

export interface AuthorizationRecord {
  id: string;
  token: string;
  userId: string;
  agentId: string;
  tool: string;
  amountUnits: number;
  amountCents: number | null;
  currency: string;
  decision: string;
  purpose: string | null;
  status: string;
  expiresAt: Date;
  settledAt: Date | null;
  createdAt: Date;
}

export interface ConsumeAuthorizationExpectation {
  /** Agent ID attempting to settle the token (required by settle). */
  agentId?: string;
  /** Optional vendor / tool name to verify against the authorized tool. */
  vendor?: string;
  /** Optional amount in smallest billable units (`100` = $0.01) to verify. */
  amountUnits?: number;
}

export type ConsumeFailureReason =
  | 'not_found'
  | 'already_consumed'
  | 'expired'
  | 'agent_mismatch'
  | 'vendor_mismatch'
  | 'amount_mismatch';

export type ConsumeAuthorizationValidation =
  | { ok: true; record: AuthorizationRecord }
  | {
      ok: false;
      reason: ConsumeFailureReason;
      httpStatus: 403 | 404 | 409 | 410;
      message: string;
    };

function normalizeVendor(value: string): string {
  return value.trim().toLowerCase();
}

/**
 * Deterministically validates whether a persisted `Authorization` record may
 * be consumed for settlement:
 *   1. Exists
 *   2. Single-use (not already settled/consumed)
 *   3. Within expiration window (`expiresAt > now`)
 *   4. Matches expected `agentId`, `vendor`, and `amountUnits` when supplied
 */
export function validateAuthorizationForConsume(
  record: AuthorizationRecord | null,
  expected: ConsumeAuthorizationExpectation,
  now: Date = new Date(),
): ConsumeAuthorizationValidation {
  if (!record) {
    return {
      ok: false,
      reason: 'not_found',
      httpStatus: 404,
      message: 'Authorization token not found.',
    };
  }

  if (expected.agentId !== undefined && record.agentId !== expected.agentId) {
    return {
      ok: false,
      reason: 'agent_mismatch',
      httpStatus: 403,
      message: 'Authorization token does not belong to this agent.',
    };
  }

  if (
    expected.vendor !== undefined &&
    normalizeVendor(record.tool) !== normalizeVendor(expected.vendor)
  ) {
    return {
      ok: false,
      reason: 'vendor_mismatch',
      httpStatus: 409,
      message: 'Authorization token does not match the requested vendor.',
    };
  }

  if (expected.amountUnits !== undefined && record.amountUnits !== expected.amountUnits) {
    return {
      ok: false,
      reason: 'amount_mismatch',
      httpStatus: 409,
      message: 'Authorization token does not match the requested amount.',
    };
  }

  if (record.status === 'settled' || record.status === 'consumed' || record.settledAt !== null) {
    return {
      ok: false,
      reason: 'already_consumed',
      httpStatus: 404,
      message: 'Authorization token has already been consumed.',
    };
  }

  if (record.status === 'expired' || record.expiresAt.getTime() <= now.getTime()) {
    return {
      ok: false,
      reason: 'expired',
      httpStatus: 410,
      message: 'Authorization token expired.',
    };
  }

  return { ok: true, record };
}
