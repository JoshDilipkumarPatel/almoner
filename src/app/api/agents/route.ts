//
// POST — mint a fresh agent for the signed-in user. The 201 body returns
// the plaintext `apiKey` once (this is the only time it crosses the wire);
// the server only stores `apiKeyHash` + `keyPrefix`.
// GET  — list the owner's agents, newest first; 404-by-id / 401 are
// enforced by the `where: { userId: user.id }` scope.

import 'server-only';
import { NextResponse } from 'next/server';
import {
  fingerprintOf,
  hashApiKey,
  keyPrefixFor,
  mintAgentId,
  mintApiKey,
} from '@/lib/business/agents';
import { ensureWallet, lockAccount } from '@/lib/business/wallet';
import { AgentCreate, AgentCreated, AgentList } from '@/lib/contracts/agents';
import { prisma } from '@/lib/db';
import { requireAuth, type SessionUser } from '@/lib/require-auth';

export const dynamic = 'force-dynamic';

export async function POST(req: Request) {
  let user: SessionUser;
  try {
    user = await requireAuth(req);
  } catch (res) {
    return res as Response;
  }

  // The route generates a fresh identity on every click, so the body is
  // accepted-but-ignored (clients may POST `{}` or skip a body entirely).
  // We still parse through `AgentCreate` so any unknown field is rejected.
  const raw = req.body ? await req.json().catch(() => null) : {};
  const parsed = AgentCreate.safeParse(raw);
  if (!parsed.success) {
    return NextResponse.json(
      { errors: { _form: 'Invalid agent-create payload.' } },
      { status: 400 },
    );
  }

  const apiKey = mintApiKey();
  const apiKeyHash = hashApiKey(apiKey);
  const keyPrefix = keyPrefixFor(apiKey);
  const keyFingerprint = fingerprintOf(apiKeyHash);
  const agentId = mintAgentId();

  const agent = await prisma.$transaction(async (tx) => {
    await lockAccount(tx, user.id);
    const created = await tx.agent.create({
      data: { userId: user.id, agentId, apiKeyHash, keyPrefix },
    });
    await ensureWallet(tx, { userId: user.id, agentId });
    return created;
  });

  const body = AgentCreated.parse({
    id: agent.id,
    agentId: agent.agentId,
    keyPrefix: agent.keyPrefix,
    keyFingerprintShort: keyFingerprint,
    createdAtIso: agent.createdAt.toISOString(),
    lastUsedAtIso: agent.lastUsedAt?.toISOString() ?? null,
    apiKey,
  });

  return NextResponse.json(body, { status: 201, headers: { 'Cache-Control': 'no-store' } });
}

export async function GET(req: Request) {
  let user: SessionUser;
  try {
    user = await requireAuth(req);
  } catch (res) {
    return res as Response;
  }

  const rows = await prisma.agent.findMany({
    where: { userId: user.id },
    orderBy: { createdAt: 'desc' },
    select: {
      id: true,
      agentId: true,
      keyPrefix: true,
      apiKeyHash: true,
      createdAt: true,
      lastUsedAt: true,
    },
  });

  const body = AgentList.parse({
    items: rows.map((row) => ({
      id: row.id,
      agentId: row.agentId,
      keyPrefix: row.keyPrefix,
      keyFingerprintShort: fingerprintOf(row.apiKeyHash),
      createdAtIso: row.createdAt.toISOString(),
      lastUsedAtIso: row.lastUsedAt?.toISOString() ?? null,
    })),
  });

  return NextResponse.json(body, { status: 200 });
}
