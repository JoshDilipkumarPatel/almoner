import 'server-only';
import { NextResponse } from 'next/server';
import { accountCaps } from '@/lib/business/wallet';
import { WalletOverview } from '@/lib/contracts/dashboard';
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
  const userId = user.id;
  const since = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
  const [agentCount, caps, totals] = await Promise.all([
    prisma.agent.count({ where: { userId } }),
    accountCaps(prisma, userId),
    prisma.ledgerEntry.aggregate({
      where: { userId, kind: 'settled', createdAt: { gte: since } },
      _count: true,
      _sum: { amountUnits: true },
    }),
  ]);
  return NextResponse.json(
    WalletOverview.parse({
      userName: user.name ?? user.email ?? null,
      agentCount,
      caps,
      spend: {
        spend7dUnits: totals._sum.amountUnits ?? 0,
        transactionCount: totals._count,
      },
    }),
  );
}
