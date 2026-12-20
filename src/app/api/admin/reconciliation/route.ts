//
// Admin-only endpoint comparing settled `LedgerEntry` rows against
// `PaymentExecution` records to verify reconciliation coverage.

import 'server-only';
import { NextResponse } from 'next/server';
import { hasAdminRole } from '@/lib/business/engagement';
import { reconcileLedgerAndPayments } from '@/lib/business/payment-provider';
import { prisma } from '@/lib/db';
import { getSessionUser } from '@/lib/require-auth';

export const dynamic = 'force-dynamic';

export async function GET() {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  if (!hasAdminRole(user.role)) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  const [settledEntries, executions] = await Promise.all([
    prisma.ledgerEntry.findMany({
      where: { kind: 'settled', settlementId: { not: null } },
      select: {
        settlementId: true,
        agentId: true,
        tool: true,
        amountUnits: true,
      },
    }),
    prisma.paymentExecution.findMany({
      select: {
        settlementId: true,
        providerPaymentId: true,
        vendor: true,
        amountUnits: true,
        status: true,
      },
    }),
  ]);

  const report = reconcileLedgerAndPayments(
    settledEntries.flatMap((e) =>
      e.settlementId
        ? [
            {
              settlementId: e.settlementId,
              agentId: e.agentId,
              tool: e.tool,
              amountUnits: e.amountUnits,
            },
          ]
        : [],
    ),
    executions,
  );

  return NextResponse.json(
    {
      generatedAtIso: new Date().toISOString(),
      ...report,
    },
    { status: 200 },
  );
}
