import 'server-only';
import { NextResponse } from 'next/server';
import { recordPolicyChange } from '@/lib/business/ledger';
import { ensureWallet, lockAccount } from '@/lib/business/wallet';
import { AgentSpendRules, AgentSpendRulesUpdate } from '@/lib/contracts/agents';
import { prisma } from '@/lib/db';
import { requireAuth, type SessionUser } from '@/lib/require-auth';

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
  const parsed = AgentSpendRulesUpdate.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    const errors: Record<string, string> = {};
    for (const issue of parsed.error.issues) {
      errors[issue.path.join('.') || 'root'] = issue.message;
    }
    return NextResponse.json({ errors }, { status: 400 });
  }

  const { items } = parsed.data;
  const saved = await prisma.$transaction(async (tx) => {
    await lockAccount(tx, userId);
    const agent = await tx.agent.findFirst({
      where: { id, userId },
      select: { agentId: true },
    });
    if (!agent) return null;
    const wallet = await ensureWallet(tx, { userId, agentId: agent.agentId });
    await tx.agentSpendRule.deleteMany({ where: { agentRowId: id } });
    if (items.length) {
      await tx.agentSpendRule.createMany({
        data: items.map((item) => ({ agentRowId: id, ...item })),
      });
    }
    await recordPolicyChange(tx, wallet, { rules: items });
    return AgentSpendRules.parse({ items });
  });
  if (!saved) return NextResponse.json({ error: 'Not found' }, { status: 404 });
  return NextResponse.json(saved);
}
