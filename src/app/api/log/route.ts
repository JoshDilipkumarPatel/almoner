import 'server-only';
import { NextResponse } from 'next/server';
import { verifyLedgerEntry } from '@/lib/business/ledger';
import { LogList, LogLookup } from '@/lib/contracts/log';
import { prisma } from '@/lib/db';
import { requireAuth } from '@/lib/require-auth';

export const dynamic = 'force-dynamic';
const PAGE_SIZE = 25;

export async function GET(req: Request) {
  return readLog(req);
}

// Existing clients can still send the lookup as JSON. Both transports require a session.
export async function POST(req: Request) {
  return readLog(req);
}

async function readLog(req: Request) {
  try {
    const user = await requireAuth(req);
    const query =
      req.method === 'GET'
        ? Object.fromEntries(new URL(req.url).searchParams)
        : await req.json().catch(() => null);
    const parsed = LogLookup.safeParse(query);
    if (!parsed.success) {
      const errors: Record<string, string> = {};
      for (const issue of parsed.error.issues) {
        errors[String(issue.path[0] ?? '_form')] ??= issue.message;
      }
      return NextResponse.json({ errors }, { status: 400 });
    }

    const { agentId, before, kind, from } = parsed.data;
    const scope = { userId: user.id, agentId };
    const agent = await prisma.agent.findFirst({ where: scope, select: { id: true } });
    if (!agent) {
      return NextResponse.json({ error: 'Agent not found.' }, { status: 404 });
    }

    const rows = await prisma.ledgerEntry.findMany({
      where: {
        ...scope,
        ...(kind && { kind }),
        ...(from && { createdAt: { gte: new Date(from) } }),
        ...(before && { sequence: { lt: before } }),
      },
      orderBy: { sequence: 'desc' },
      take: PAGE_SIZE + 1,
    });
    const page = rows.slice(0, PAGE_SIZE);
    // The extra row covers the oldest displayed link on unfiltered pages.
    // A filter can skip predecessors. Fetch those hashes in one owner-scoped query.
    const hashes = new Map(rows.map((entry) => [entry.sequence, entry.hash]));
    const missing = page
      .map((entry) => entry.sequence - 1)
      .filter((sequence) => sequence > 0 && !hashes.has(sequence));
    if (missing.length > 0) {
      const preceding = await prisma.ledgerEntry.findMany({
        where: { ...scope, sequence: { in: missing } },
        select: { sequence: true, hash: true },
      });
      for (const entry of preceding) hashes.set(entry.sequence, entry.hash);
    }

    const result = LogList.parse({
      agentId,
      entries: page.map((entry) => ({
        ...entry,
        createdAt: entry.createdAt.toISOString(),
        entryValid: verifyLedgerEntry(entry),
        linkValid:
          entry.sequence === 1
            ? entry.previousHash === null
            : hashes.get(entry.sequence - 1) === entry.previousHash,
      })),
      nextBefore: rows.length > PAGE_SIZE ? page.at(-1)?.sequence : null,
    });
    return NextResponse.json(result, { headers: { 'Cache-Control': 'private, no-store' } });
  } catch (error) {
    if (error instanceof Response) return error;
    return NextResponse.json({ error: 'Could not load the ledger.' }, { status: 500 });
  }
}
