// Shared by Next's server-only ledger and the plain Node expiry/import jobs.
// Callers hold the account lock for the entire read/append transaction.
import { createHash, createPrivateKey, createPublicKey, sign, verify } from 'node:crypto';

function canonical(value) {
  if (Array.isArray(value)) return value.map(canonical);
  if (value === null || typeof value !== 'object') return value;
  return Object.fromEntries(
    Object.keys(value)
      .sort()
      .map((k) => [k, canonical(value[k])]),
  );
}

function digest(row) {
  const payload = [
    'almoner:ledger:v1',
    row.walletId,
    row.userId,
    row.agentId,
    row.sequence,
    row.previousHash,
    row.createdAt.toISOString(),
    row.kind,
    'USD',
    row.amountUnits,
    row.tool,
    row.purpose,
    row.reason,
    row.authorizationId,
    row.settlementId,
    canonical(row.policy),
  ];
  return `0x${createHash('sha256').update(JSON.stringify(payload)).digest('hex')}`;
}

function privateKey() {
  const secret = process.env.ALMONER_LEDGER_PRIVATE_KEY;
  if (!secret) return null;
  const key = createPrivateKey({
    key: Buffer.from(secret, 'base64'),
    type: 'pkcs8',
    format: 'der',
  });
  if (key.asymmetricKeyType !== 'ed25519') throw new Error('Expected an Ed25519 signing key');
  return key;
}

export function verifyLedgerEntry(entry) {
  if (entry.hash !== digest(entry)) return false;
  const key = privateKey();
  if (!key || !entry.signature) return !key && !entry.signature;
  return verify(
    null,
    Buffer.from(entry.hash),
    createPublicKey(key),
    Buffer.from(entry.signature, 'base64'),
  );
}

export async function appendEntry(tx, wallet, event) {
  const last = await tx.ledgerEntry.findFirst({
    where: { walletId: wallet.id },
    orderBy: { sequence: 'desc' },
  });
  if (last && !verifyLedgerEntry(last)) throw new Error('Invalid ledger head');
  const data = {
    walletId: wallet.id,
    userId: wallet.userId,
    agentId: wallet.agentId,
    sequence: (last?.sequence ?? 0) + 1,
    previousHash: last?.hash ?? null,
    createdAt: event.createdAt ?? new Date(),
    kind: event.kind,
    amountUnits: event.amountUnits,
    tool: event.tool,
    purpose: event.purpose ?? null,
    reason: event.reason ?? null,
    authorizationId: event.authorizationId ?? null,
    settlementId: event.settlementId ?? null,
    policy: event.policy,
  };
  const hash = digest(data);
  const key = privateKey();
  const signature = key ? sign(null, Buffer.from(hash), key).toString('base64') : null;
  return tx.ledgerEntry.create({ data: { ...data, hash, signature } });
}

export async function sweepExpired(db, now) {
  let count = 0;
  const owners = await db.authorization.findMany({
    where: { status: 'authorized', expiresAt: { lte: now } },
    distinct: ['userId'],
    select: { userId: true },
  });
  for (const { userId } of owners) {
    count += await db.$transaction(
      async (tx) => {
        await tx.$queryRaw`SELECT id FROM "user" WHERE id = ${userId} FOR UPDATE`;
        const holds = await tx.authorization.findMany({
          where: { userId, status: 'authorized', expiresAt: { lte: now } },
          orderBy: { expiresAt: 'asc' },
          take: 500,
        });
        let updated = 0;
        for (const hold of holds) {
          const wallet = await tx.wallet.findFirst({
            where: { userId, agentId: hold.agentId, agentRowId: { not: null } },
          });
          if (!wallet) continue; // Legacy records await explicit import.
          await expireHold(tx, wallet, hold);
          updated++;
        }
        return updated;
      },
      { timeout: 30000, isolationLevel: 'ReadCommitted' },
    );
  }
  return count;
}

export async function expireHold(tx, wallet, hold) {
  await tx.authorization.update({
    where: { id: hold.id, status: 'authorized' },
    data: { status: 'expired' },
  });
  await appendEntry(tx, wallet, {
    kind: 'expired',
    authorizationId: hold.id,
    tool: hold.tool,
    amountUnits: hold.amountUnits,
    purpose: hold.purpose,
    createdAt: hold.expiresAt,
    policy: { expiresAt: hold.expiresAt.toISOString() },
  });
}

export async function allocateMonthlyStipends(db, now) {
  const period = [now.getUTCFullYear(), String(now.getUTCMonth() + 1).padStart(2, '0')].join('-');
  const reason = `stipend:${period}`;
  const agents = await db.agent.findMany({
    where: { monthlyStipendCents: { gt: 0 } },
    select: { id: true, userId: true },
  });
  let allocatedCount = 0;
  for (const { id, userId } of agents) {
    const allocated = await db.$transaction(
      async (tx) => {
        const owners = await tx.$queryRaw`SELECT id FROM "user" WHERE id = ${userId} FOR UPDATE`;
        if (owners.length !== 1) return false;
        const agent = await tx.agent.findUnique({
          where: { id },
          select: { monthlyStipendCents: true },
        });
        const cents = agent?.monthlyStipendCents;
        if (cents == null || cents <= 0 || cents > Math.floor(2_147_483_647 / 100)) return false;
        const wallet = await tx.wallet.findUnique({ where: { agentRowId: id } });
        if (!wallet || wallet.frozen || wallet.userId !== userId) return false;
        const existing = await tx.ledgerEntry.findFirst({
          where: { walletId: wallet.id, kind: 'policy', tool: 'stipend', reason },
          select: { id: true },
        });
        if (existing) return false;
        await appendEntry(tx, wallet, {
          kind: 'policy',
          amountUnits: cents * 100,
          tool: 'stipend',
          purpose: `Monthly recurring stipend allocation for ${period}`,
          reason,
          createdAt: now,
          policy: { change: 'stipend_allocated', period, monthlyStipendCents: cents },
        });
        return true;
      },
      { isolationLevel: 'ReadCommitted' },
    );
    if (allocated) allocatedCount++;
  }
  return {
    period,
    ranAtIso: now.toISOString(),
    allocatedCount,
    skippedCount: agents.length - allocatedCount,
  };
}
