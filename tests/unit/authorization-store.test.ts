// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  type AuthorizationRecord,
  validateAuthorizationForConsume,
} from '@/lib/business/authorization-consume';
import { mintAuthorizationToken } from '@/lib/business/mcp-authorize';

vi.mock('server-only', () => ({}));

// In-memory store backing the Prisma mock so we can test full persistence,
// lookup, single-use consumption, expiration, and mismatch isolation.
const rowsByToken = new Map<string, AuthorizationRecord>();

const mockPrisma = {
  authorization: {
    create: vi.fn(
      async ({ data }: { data: Omit<AuthorizationRecord, 'id' | 'settledAt' | 'createdAt'> }) => {
        const row: AuthorizationRecord = {
          id: `auth_${rowsByToken.size + 1}`,
          settledAt: null,
          createdAt: new Date(),
          ...data,
        };
        rowsByToken.set(row.token, row);
        return { ...row };
      },
    ),
    findUnique: vi.fn(async ({ where }: { where: { token: string } }) => {
      const found = rowsByToken.get(where.token);
      return found ? { ...found } : null;
    }),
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
        for (const [key, row] of rowsByToken.entries()) {
          if (where.id !== undefined && row.id !== where.id) continue;
          if (where.token !== undefined && row.token !== where.token) continue;
          if (where.status !== undefined && row.status !== where.status) continue;
          if (where.agentId !== undefined && row.agentId !== where.agentId) continue;
          if (where.expiresAt?.gt !== undefined && !(row.expiresAt > where.expiresAt.gt)) continue;
          rowsByToken.set(key, { ...row, ...data });
          count += 1;
        }
        return { count };
      },
    ),
  },
};

const tx = mockPrisma as unknown as Parameters<typeof createAuthorizationRecord>[0];

const { consumeAuthorizationToken, createAuthorizationRecord, lookupAuthorizationToken } =
  await import('@/lib/business/authorization-store');

describe('validateAuthorizationForConsume (pure)', () => {
  const now = new Date('2026-09-01T12:00:00.000Z');
  const validRecord: AuthorizationRecord = {
    id: 'auth_1',
    token: 'az_0123456789abcdef0123456789abcdef',
    userId: 'user_1',
    agentId: 'agt_11111111-1111-4111-8111-111111111111',
    tool: 'example.fetch',
    amountUnits: 100,
    amountCents: 1,
    currency: 'USD',
    decision: 'allow',
    purpose: null,
    status: 'authorized',
    expiresAt: new Date('2026-09-01T12:15:00.000Z'),
    settledAt: null,
    createdAt: now,
  };

  it('approves a matching unexpired authorized record', () => {
    const res = validateAuthorizationForConsume(
      validRecord,
      { agentId: validRecord.agentId, vendor: 'EXAMPLE.FETCH', amountUnits: 100 },
      now,
    );
    expect(res.ok).toBe(true);
  });

  it('rejects not_found, already_consumed, expired, and agent/vendor/amount mismatches', () => {
    expect(validateAuthorizationForConsume(null, {}, now)).toMatchObject({
      ok: false,
      reason: 'not_found',
      httpStatus: 404,
    });

    expect(
      validateAuthorizationForConsume(
        { ...validRecord, status: 'settled', settledAt: now },
        {},
        now,
      ),
    ).toMatchObject({
      ok: false,
      reason: 'already_consumed',
      httpStatus: 404,
    });

    expect(
      validateAuthorizationForConsume(
        validRecord,
        {},
        new Date('2026-09-01T12:15:00.000Z'), // exact expiry boundary
      ),
    ).toMatchObject({
      ok: false,
      reason: 'expired',
      httpStatus: 410,
    });

    expect(
      validateAuthorizationForConsume(validRecord, { agentId: 'agt_other_agent' }, now),
    ).toMatchObject({
      ok: false,
      reason: 'agent_mismatch',
      httpStatus: 403,
    });

    expect(
      validateAuthorizationForConsume(validRecord, { vendor: 'other.vendor' }, now),
    ).toMatchObject({
      ok: false,
      reason: 'vendor_mismatch',
      httpStatus: 409,
    });

    expect(validateAuthorizationForConsume(validRecord, { amountUnits: 200 }, now)).toMatchObject({
      ok: false,
      reason: 'amount_mismatch',
      httpStatus: 409,
    });
  });
});

describe('authorization-store persistence & atomic consume', () => {
  const issuedAt = new Date('2026-09-01T12:00:00.000Z');
  const agentId = 'agt_11111111-1111-4111-8111-111111111111';

  beforeEach(() => {
    rowsByToken.clear();
    vi.clearAllMocks();
  });

  it('persists an authorization, enforces mismatch checks without consuming, and consumes exactly once', async () => {
    const token = mintAuthorizationToken();
    const created = await createAuthorizationRecord(tx, {
      token,
      userId: 'user_1',
      agentId,
      vendor: 'example.fetch',
      amountUnits: 100,
      decision: 'allow',
      now: issuedAt,
      ttlMs: 5 * 60 * 1000, // 5 minutes
    });

    expect(created.status).toBe('authorized');
    expect(created.expiresAt.toISOString()).toBe('2026-09-01T12:05:00.000Z');

    // Survives lookup
    const lookedUp = await lookupAuthorizationToken(tx, token);
    expect(lookedUp?.token).toBe(token);
    expect(lookedUp?.status).toBe('authorized');

    const consumeAt = new Date('2026-09-01T12:01:00.000Z');

    // Mismatched agent, vendor, and amount are rejected WITHOUT consuming
    expect(
      await consumeAuthorizationToken(tx, {
        token,
        agentId: 'agt_wrong_agent',
        vendor: 'example.fetch',
        amountUnits: 100,
        now: consumeAt,
      }),
    ).toMatchObject({ ok: false, reason: 'agent_mismatch', httpStatus: 403 });

    expect(
      await consumeAuthorizationToken(tx, {
        token,
        agentId,
        vendor: 'wrong.vendor',
        amountUnits: 100,
        now: consumeAt,
      }),
    ).toMatchObject({ ok: false, reason: 'vendor_mismatch', httpStatus: 409 });

    expect(
      await consumeAuthorizationToken(tx, {
        token,
        agentId,
        vendor: 'example.fetch',
        amountUnits: 500,
        now: consumeAt,
      }),
    ).toMatchObject({ ok: false, reason: 'amount_mismatch', httpStatus: 409 });

    // Token is still unconsumed after failed attempts
    expect((await lookupAuthorizationToken(tx, token))?.status).toBe('authorized');

    // Valid consume succeeds and marks status = 'settled'
    const firstConsume = await consumeAuthorizationToken(tx, {
      token,
      agentId,
      vendor: 'example.fetch',
      amountUnits: 100,
      now: consumeAt,
    });
    expect(firstConsume.ok).toBe(true);
    if (firstConsume.ok) {
      expect(firstConsume.authorization.status).toBe('settled');
      expect(firstConsume.authorization.settledAt).toEqual(consumeAt);
    }

    // Second consume is rejected (single-use)
    const secondConsume = await consumeAuthorizationToken(tx, {
      token,
      agentId,
      vendor: 'example.fetch',
      amountUnits: 100,
      now: consumeAt,
    });
    expect(secondConsume).toMatchObject({
      ok: false,
      reason: 'already_consumed',
      httpStatus: 404,
    });
  });

  it('rejects expired tokens with 410 without a partial status change outside the ledger writer', async () => {
    const token = mintAuthorizationToken();
    await createAuthorizationRecord(tx, {
      token,
      userId: 'user_1',
      agentId,
      vendor: 'example.fetch',
      amountUnits: 100,
      decision: 'allow',
      now: issuedAt,
      ttlMs: 60 * 1000, // 1 minute
    });

    const afterExpiry = new Date('2026-09-01T12:02:00.000Z');
    const expiredRes = await consumeAuthorizationToken(tx, {
      token,
      agentId,
      vendor: 'example.fetch',
      amountUnits: 100,
      now: afterExpiry,
    });

    expect(expiredRes).toMatchObject({
      ok: false,
      reason: 'expired',
      httpStatus: 410,
    });
    expect((await lookupAuthorizationToken(tx, token))?.status).toBe('authorized');
  });
});
