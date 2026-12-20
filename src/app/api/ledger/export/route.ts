// Streams the customer's real signed `LedgerEntry` history as RFC-4180 CSV
// (`?format=csv`) or structured JSON (`?format=json`), optionally filtered by
// `?agentId=agt_...`.

import 'server-only';
import { NextResponse } from 'next/server';
import { formatExactUsd, ledgerEntriesToCsv } from '@/lib/business/analytics';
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

  const url = new URL(req.url);
  const format = url.searchParams.get('format') === 'json' ? 'json' : 'csv';
  const agentId = url.searchParams.get('agentId')?.trim() || undefined;

  const entries = await prisma.ledgerEntry.findMany({
    where: {
      userId: user.id,
      ...(agentId ? { agentId } : {}),
    },
    orderBy: [{ agentId: 'asc' }, { sequence: 'asc' }],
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

  if (format === 'json') {
    return NextResponse.json(
      {
        exportedAtIso: new Date().toISOString(),
        count: entries.length,
        entries: entries.map((e) => ({
          ...e,
          createdAtIso: e.createdAt.toISOString(),
          amountUsd: formatExactUsd(e.amountUnits),
        })),
      },
      {
        status: 200,
        headers: { 'Cache-Control': 'private, no-store' },
      },
    );
  }

  const csv = ledgerEntriesToCsv(entries);
  return new NextResponse(csv, {
    status: 200,
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': 'attachment; filename="almoner-ledger-export.csv"',
      'Cache-Control': 'private, no-store',
    },
  });
}
