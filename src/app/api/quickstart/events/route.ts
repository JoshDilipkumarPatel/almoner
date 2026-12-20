//
// Records a quickstart `discover` | `authorize` | `settle` step event into
// `QuickstartStepEvent` so the founder's admin engagement view reflects real
// end-to-end activation.
//
// Accepts EITHER:
//   1. `Authorization: Bearer almoner_<64 hex>` — verified via SHA-256 hash
//      against `prisma.agent` (also updates `agent.lastUsedAt`).
//   2. An authenticated user session via `getSessionUser()` — attributes the
//      step to an explicitly selected, owned agent.

import 'server-only';
import { NextResponse } from 'next/server';
import { hashApiKey } from '@/lib/business/agents';
import { normalizeEmail } from '@/lib/business/engagement';
import {
  QuickstartStepRecordRequest,
  QuickstartStepRecordResponse,
} from '@/lib/contracts/quickstart';
import { prisma } from '@/lib/db';
import { getSessionUser } from '@/lib/require-auth';

export const dynamic = 'force-dynamic';

function extractBearerToken(req: Request): string | null {
  const header = req.headers.get('authorization');
  if (!header) return null;
  const match = /^Bearer\s+(\S+)$/i.exec(header.trim());
  return match?.[1] ?? null;
}

export async function POST(req: Request) {
  let rawBody: unknown;
  try {
    rawBody = await req.json();
  } catch {
    return NextResponse.json({ errors: { _: 'Invalid JSON body.' } }, { status: 400 });
  }

  const parsed = QuickstartStepRecordRequest.safeParse(rawBody);
  if (!parsed.success) {
    const fieldErrors = parsed.error.flatten().fieldErrors;
    const errors: Record<string, string> = {};
    for (const [field, messages] of Object.entries(fieldErrors)) {
      const msg = messages?.[0];
      if (msg) errors[field] = msg;
    }
    return NextResponse.json({ errors }, { status: 400 });
  }

  let userId: string | null = null;
  let email: string | null = null;
  let agentId: string | null = null;
  let matchedAgentRowId: string | null = null;

  // Path 1: Bearer agent API key (`almoner_...`)
  const bearer = extractBearerToken(req);
  if (bearer) {
    const apiKeyHash = hashApiKey(bearer);
    const agent = await prisma.agent.findFirst({
      where: { apiKeyHash },
      select: { id: true, userId: true, agentId: true },
    });
    if (!agent) {
      return NextResponse.json({ error: 'Invalid agent API key.' }, { status: 401 });
    }
    matchedAgentRowId = agent.id;
    userId = agent.userId;
    agentId = agent.agentId;

    const owner = await prisma.user.findUnique({
      where: { id: agent.userId },
      select: { email: true },
    });
    email = normalizeEmail(owner?.email);
  } else {
    // Path 2: Authenticated user session
    const user = await getSessionUser();
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    userId = user.id;
    email = normalizeEmail(user.email);

    if (parsed.data.agentId) {
      const ownedAgent = await prisma.agent.findFirst({
        where: { agentId: parsed.data.agentId, userId: user.id },
        select: { id: true, agentId: true },
      });
      if (ownedAgent) {
        matchedAgentRowId = ownedAgent.id;
        agentId = ownedAgent.agentId;
      } else {
        return NextResponse.json({ error: 'Agent not found for user.' }, { status: 404 });
      }
    } else {
      return NextResponse.json({ errors: { agentId: 'Select an agent.' } }, { status: 400 });
    }
  }

  const created = await prisma.quickstartStepEvent.create({
    data: {
      userId,
      agentId,
      email,
      step: parsed.data.step,
      detail: parsed.data.detail ?? null,
    },
    select: {
      id: true,
      agentId: true,
      step: true,
      createdAt: true,
    },
  });

  if (matchedAgentRowId) {
    await prisma.agent.update({
      where: { id: matchedAgentRowId },
      data: { lastUsedAt: created.createdAt },
    });
  }

  const body = QuickstartStepRecordResponse.parse({
    id: created.id,
    agentId: created.agentId,
    step: parsed.data.step,
    createdAtIso: created.createdAt.toISOString(),
  });

  return NextResponse.json(body, { status: 201 });
}
