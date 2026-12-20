import 'server-only';
import { NextResponse } from 'next/server';
import { hashApiKey, keyPrefixFor, mintApiKey } from '@/lib/business/agents';
import { lockAccount } from '@/lib/business/wallet';
import { AgentKeyRotated } from '@/lib/contracts/agents';
import { prisma } from '@/lib/db';
import { requireAuth, type SessionUser } from '@/lib/require-auth';
import { readAgentDetail } from '../detail';

export const dynamic = 'force-dynamic';

export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  let user: SessionUser;
  try {
    user = await requireAuth(req);
  } catch (res) {
    return res as Response;
  }

  const { id } = await ctx.params;
  const userId = user.id;
  const apiKey = mintApiKey();
  const rotated = await prisma.$transaction(async (tx) => {
    await lockAccount(tx, userId);
    const updated = await tx.agent.updateMany({
      where: { id, userId },
      data: { apiKeyHash: hashApiKey(apiKey), keyPrefix: keyPrefixFor(apiKey) },
    });
    if (!updated.count) return null;
    const detail = await readAgentDetail(tx, userId, id);
    return AgentKeyRotated.parse({ ...detail, apiKey });
  });
  if (!rotated) return NextResponse.json({ error: 'Not found' }, { status: 404 });
  return NextResponse.json(rotated, { headers: { 'Cache-Control': 'no-store' } });
}
