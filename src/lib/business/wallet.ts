import 'server-only';
import type { Prisma } from '@prisma/client';

export const DEFAULT_CAPS = {
  dailyCapCents: 100_00,
  perCallCapCents: 5_00,
  perToolCapCents: 25_00,
} as const;

// Take the same row lock for all agents, vendor edits and wallet changes
// under this owner. Read committed gives queries after the lock a fresh
// snapshot that includes reservations committed by the previous holder.
export async function lockAccount(tx: Prisma.TransactionClient, userId: string) {
  const rows = await tx.$queryRaw<
    { id: string }[]
  >`SELECT id FROM "user" WHERE id = ${userId} FOR UPDATE`;
  if (rows.length !== 1) throw new Error('Wallet owner unavailable');
}

export async function accountCaps(db: Prisma.TransactionClient, userId: string) {
  const caps = await db.wallet.findFirst({
    where: { userId, agentRowId: null },
    select: { dailyCapCents: true, perToolCapCents: true, perCallCapCents: true },
    orderBy: { createdAt: 'asc' },
  });
  return caps ?? DEFAULT_CAPS;
}

export async function ensureWallet(
  db: Prisma.TransactionClient,
  owner: { userId: string; agentId: string },
) {
  const { userId, agentId } = owner;
  const agent = await db.agent.findFirstOrThrow({
    where: { userId, agentId },
    select: { id: true },
  });
  const wallet = await db.wallet.upsert({
    where: { agentRowId: agent.id },
    create: { userId, agentId, agentRowId: agent.id, ...(await accountCaps(db, userId)) },
    update: {},
  });
  if (wallet.userId !== userId || wallet.agentId !== agentId)
    throw new Error('Wallet ownership mismatch');
  return wallet;
}
