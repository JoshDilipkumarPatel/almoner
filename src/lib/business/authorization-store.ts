import 'server-only';
import type { Prisma } from '@prisma/client';
import {
  type AuthorizationRecord,
  type ConsumeAuthorizationExpectation,
  type ConsumeFailureReason,
  validateAuthorizationForConsume,
} from '@/lib/business/authorization-consume';
import { AUTHORIZATION_TTL_MS, UNITS_PER_CENT } from '@/lib/business/mcp-authorize';

const AUTHORIZATION_SELECT = {
  id: true,
  token: true,
  userId: true,
  agentId: true,
  tool: true,
  amountUnits: true,
  amountCents: true,
  currency: true,
  decision: true,
  purpose: true,
  status: true,
  expiresAt: true,
  settledAt: true,
  createdAt: true,
} as const;

export interface CreateAuthorizationInput {
  token: string;
  userId: string;
  agentId: string;
  vendor: string;
  amountUnits: number;
  currency?: string;
  decision: 'allow' | 'allowed-by-policy';
  purpose?: string | null;
  idempotencyKey?: string;
  remainingUnits?: number;
  now?: Date;
  ttlMs?: number;
}

export type ConsumeAuthorizationResult =
  | { ok: true; authorization: AuthorizationRecord }
  | {
      ok: false;
      reason: ConsumeFailureReason;
      httpStatus: 403 | 404 | 409 | 410;
      message: string;
    };

/** Persists a newly issued authorization token with a short expiration window. */
export async function createAuthorizationRecord(
  tx: Prisma.TransactionClient,
  input: CreateAuthorizationInput,
): Promise<AuthorizationRecord> {
  const now = input.now ?? new Date();
  const expiresAt = new Date(now.getTime() + (input.ttlMs ?? AUTHORIZATION_TTL_MS));
  const amountCents =
    input.amountUnits % UNITS_PER_CENT === 0 ? input.amountUnits / UNITS_PER_CENT : null;

  return tx.authorization.create({
    data: {
      token: input.token,
      createdAt: now,
      idempotencyKey: input.idempotencyKey,
      remainingUnits: input.remainingUnits,
      userId: input.userId,
      agentId: input.agentId,
      tool: input.vendor,
      amountUnits: input.amountUnits,
      amountCents,
      currency: input.currency ?? 'USD',
      decision: input.decision,
      purpose: input.purpose ?? null,
      status: 'authorized',
      expiresAt,
    },
    select: AUTHORIZATION_SELECT,
  });
}

/** Looks up a persisted authorization record by its opaque token. */
export async function lookupAuthorizationToken(
  tx: Prisma.TransactionClient,
  token: string,
): Promise<AuthorizationRecord | null> {
  const trimmed = token.trim();
  if (!trimmed) return null;
  return tx.authorization.findUnique({
    where: { token: trimmed },
    select: AUTHORIZATION_SELECT,
  });
}

/**
 * Deterministically validates and atomically marks an authorization token as
 * consumed (`status: "settled"`). Guarantees single-use semantics even under
 * concurrent settle calls, enforces expiration, and rejects mismatched agent,
 * vendor, or amount without mutating state.
 */
export async function consumeAuthorizationToken(
  tx: Prisma.TransactionClient,
  params: {
    token: string;
    now?: Date;
  } & ConsumeAuthorizationExpectation,
): Promise<ConsumeAuthorizationResult> {
  const now = params.now ?? new Date();
  const token = params.token.trim();
  if (!token) {
    return {
      ok: false,
      reason: 'not_found',
      httpStatus: 404,
      message: 'Authorization token not found.',
    };
  }

  const record = await tx.authorization.findUnique({
    where: { token },
    select: AUTHORIZATION_SELECT,
  });

  const validation = validateAuthorizationForConsume(
    record,
    {
      agentId: params.agentId,
      vendor: params.vendor,
      amountUnits: params.amountUnits,
    },
    now,
  );

  if (!validation.ok) {
    return validation;
  }

  // Atomic compare-and-swap: only transitions if still `authorized` and unexpired.
  const updated = await tx.authorization.updateMany({
    where: {
      token,
      status: 'authorized',
      expiresAt: { gt: now },
      agentId: validation.record.agentId,
    },
    data: {
      status: 'settled',
      settledAt: now,
    },
  });

  if (updated.count !== 1) {
    return {
      ok: false,
      reason: 'already_consumed',
      httpStatus: 404,
      message: 'Authorization token has already been consumed.',
    };
  }

  return {
    ok: true,
    authorization: {
      ...validation.record,
      status: 'settled',
      settledAt: now,
    },
  };
}
