// Computes exact spend analytics from the signed-in customer's real `LedgerEntry` rows.

import 'server-only';
import { NextResponse } from 'next/server';
import { computeUsageAnalytics } from '@/lib/business/analytics';
import { prisma } from '@/lib/db';
import { requireAuth, type SessionUser } from '@/lib/require-auth';

export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  let user: SessionUser;
  try {
    user = await requireAuth(req);
  } catch (res) {
    return res as Response;
  }

  const entries = await prisma.ledgerEntry.findMany({
    where: { userId: user.id },
    orderBy: { createdAt: 'asc' },
    select: {
      sequence: true,
      createdAt: true,
      agentId: true,
      kind: true,
      tool: true,
      amountUnits: true,
      settlementId: true,
      reason: true,
      hash: true,
      signature: true,
    },
  });

  const analytics = computeUsageAnalytics(entries);
  return NextResponse.json(
    {
      generatedAtIso: new Date().toISOString(),
      ...analytics,
    },
    {
      status: 200,
      headers: { 'Cache-Control': 'private, no-store' },
    },
  );
}
