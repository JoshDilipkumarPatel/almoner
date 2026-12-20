import type { Authorization, LedgerEntry, Prisma, PrismaClient, Wallet } from '@prisma/client';

type LedgerEvent = {
  kind: 'authorized' | 'denied' | 'settled' | 'refunded' | 'expired' | 'policy';
  amountUnits: number;
  tool: string;
  createdAt?: Date;
  purpose?: string | null;
  reason?: string | null;
  authorizationId?: string;
  settlementId?: string;
  policy: Prisma.InputJsonObject;
};
export function appendEntry(
  tx: Prisma.TransactionClient,
  wallet: Wallet,
  event: LedgerEvent,
): Promise<LedgerEntry>;
export function verifyLedgerEntry(entry: LedgerEntry): boolean;
export function expireHold(
  tx: Prisma.TransactionClient,
  wallet: Wallet,
  hold: Authorization,
): Promise<void>;
export function sweepExpired(db: PrismaClient, now: Date): Promise<number>;
export function allocateMonthlyStipends(
  db: PrismaClient,
  now: Date,
): Promise<{ period: string; ranAtIso: string; allocatedCount: number; skippedCount: number }>;
