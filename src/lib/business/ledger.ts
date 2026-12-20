import 'server-only';
import type { Prisma, Wallet } from '@prisma/client';
import { appendEntry } from './ledger-core.mjs';

export { appendEntry, expireHold, sweepExpired, verifyLedgerEntry } from './ledger-core.mjs';

export async function recordPolicyChange(
  tx: Prisma.TransactionClient,
  wallet: Wallet,
  policy: Prisma.InputJsonObject,
) {
  return appendEntry(tx, wallet, { kind: 'policy', amountUnits: 0, tool: 'wallet', policy });
}
