import 'server-only';
import { NextResponse } from 'next/server';
import { recordPolicyChange } from '@/lib/business/ledger';
import { accountCaps, ensureWallet, lockAccount } from '@/lib/business/wallet';
import { AgentCaps, WalletSettings, WalletUpdate } from '@/lib/contracts/agents';
import { prisma } from '@/lib/db';
import { requireAuth, type SessionUser } from '@/lib/require-auth';
import { readAgentDetail } from './detail';

export const dynamic = 'force-dynamic';
type Context = { params: Promise<{ id: string }> };

function notFound() {
  return NextResponse.json({ error: 'Agent not found', status: 404 }, { status: 404 });
}

export async function GET(req: Request, ctx: Context) {
  let user: SessionUser;
  try {
    user = await requireAuth(req);
  } catch (res) {
    return res as Response;
  }

  const { id } = await ctx.params;
  const detail = await prisma.$transaction(async (tx) => {
    // A legacy agent can acquire its wallet on first read.
    await lockAccount(tx, user.id);
    return readAgentDetail(tx, user.id, id);
  });
  return detail ? NextResponse.json(detail) : notFound();
}

export async function PATCH(req: Request, ctx: Context) {
  let user: SessionUser;
  try {
    user = await requireAuth(req);
  } catch (res) {
    return res as Response;
  }

  const { id } = await ctx.params;
  const userId = user.id;
  const parsed = WalletUpdate.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json(
      { errors: { root: 'Send a freeze setting or all three limits in nonnegative whole cents.' } },
      { status: 400 },
    );
  }

  const changes = parsed.data;
  return prisma.$transaction(async (tx) => {
    await lockAccount(tx, userId);
    const agent = await tx.agent.findFirst({
      where: { id, userId },
      select: { agentId: true },
    });
    if (!agent) return notFound();

    const limits = await accountCaps(tx, userId);
    if ('caps' in changes) {
      const errors: Record<string, string> = {};
      for (const field of AgentCaps.keyof().options) {
        if (changes.caps[field] > limits[field]) {
          errors[field] = `The account maximum is $${(limits[field] / 100).toFixed(2)}.`;
        }
      }
      if (Object.keys(errors).length) {
        return NextResponse.json({ errors }, { status: 400 });
      }
    }

    const wallet = await ensureWallet(tx, { userId, agentId: agent.agentId });
    const updated = await tx.wallet.update({
      where: { id: wallet.id, userId, agentId: agent.agentId },
      data: 'caps' in changes ? changes.caps : { frozen: changes.frozen },
    });
    await recordPolicyChange(tx, updated, changes);
    return NextResponse.json(
      WalletSettings.parse({
        frozen: updated.frozen,
        caps: updated,
        accountCaps: limits,
      }),
    );
  });
}
