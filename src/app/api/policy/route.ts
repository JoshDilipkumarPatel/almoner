//
// GET  — exports the signed-in customer's declarative PolicyDocument (v1 JSON).
// POST — validates a PolicyDocument and atomically upserts the customer's
//        scoped vendors and owned agents' spend rules + monthly stipends.

import 'server-only';
import { NextResponse } from 'next/server';
import { recordPolicyChange } from '@/lib/business/ledger';
import { normalizeTool } from '@/lib/business/mcp-authorize';
import { lockAccount } from '@/lib/business/wallet';
import { PolicyDocument, PolicyImportDocument } from '@/lib/contracts/policy-as-code';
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

  const [vendors, agents] = await Promise.all([
    prisma.vendor.findMany({
      where: { userId: user.id },
      orderBy: { name: 'asc' },
    }),
    prisma.agent.findMany({
      where: { userId: user.id },
      orderBy: { createdAt: 'asc' },
      select: { id: true, agentId: true, monthlyStipendCents: true },
    }),
  ]);

  const rules =
    agents.length > 0
      ? await prisma.agentSpendRule.findMany({
          where: { agentRowId: { in: agents.map((a) => a.id) } },
          orderBy: { toolName: 'asc' },
        })
      : [];

  const rulesByAgentRowId = new Map<string, typeof rules>();
  for (const r of rules) {
    const bucket = rulesByAgentRowId.get(r.agentRowId) ?? [];
    bucket.push(r);
    rulesByAgentRowId.set(r.agentRowId, bucket);
  }

  const doc = PolicyDocument.parse({
    version: '1',
    vendors: vendors.map((v) => ({
      name: v.name,
      paymentEndpoint: v.paymentEndpoint,
      dailyCapCents: v.dailyCap,
      perCallCapCents: v.perCallCap,
      allowTags: v.allowTags,
      denyTags: v.denyTags,
    })),
    agents: agents.map((a) => ({
      agentId: a.agentId,
      monthlyStipendCents: a.monthlyStipendCents,
      rules: (rulesByAgentRowId.get(a.id) ?? []).map((r) => ({
        toolName: r.toolName,
        monthlyCapCents: r.monthlyCapCents,
        perCallCapCents: r.perCallCapCents,
      })),
    })),
  });

  return NextResponse.json(doc, {
    status: 200,
    headers: { 'Cache-Control': 'private, no-store' },
  });
}

export async function POST(req: Request) {
  let user: SessionUser;
  try {
    user = await requireAuth(req);
  } catch (res) {
    return res as Response;
  }

  const raw = await req.json().catch(() => null);
  const parsed = PolicyImportDocument.safeParse(raw);
  if (!parsed.success) {
    return NextResponse.json({ errors: parsed.error.flatten() }, { status: 400 });
  }

  const applied = await prisma.$transaction(
    async (tx) => {
      await lockAccount(tx, user.id);
      let vendorsUpserted = 0;
      for (const v of parsed.data.vendors) {
        const normalizedName = normalizeTool(v.name);
        await tx.vendor.upsert({
          where: { userId_normalizedName: { userId: user.id, normalizedName } },
          create: {
            userId: user.id,
            normalizedName,
            name: v.name,
            paymentEndpoint: v.paymentEndpoint,
            dailyCap: v.dailyCapCents,
            perCallCap: v.perCallCapCents,
            allowTags: v.allowTags,
            denyTags: v.denyTags,
          },
          update: {
            name: v.name,
            paymentEndpoint: v.paymentEndpoint,
            dailyCap: v.dailyCapCents,
            perCallCap: v.perCallCapCents,
            allowTags: v.allowTags,
            denyTags: v.denyTags,
          },
        });
        vendorsUpserted += 1;
      }

      let agentsUpdated = 0;
      const changedAgents = new Set<string>();
      for (const spec of parsed.data.agents) {
        const owned = await tx.agent.findFirst({
          where: { userId: user.id, agentId: spec.agentId },
          select: { id: true },
        });
        if (!owned) continue;

        await tx.agent.update({
          where: { id: owned.id },
          data: { monthlyStipendCents: spec.monthlyStipendCents },
        });

        await tx.agentSpendRule.deleteMany({ where: { agentRowId: owned.id } });
        if (spec.rules.length > 0) {
          await tx.agentSpendRule.createMany({
            data: spec.rules.map((r) => ({
              agentRowId: owned.id,
              toolName: normalizeTool(r.toolName),
              monthlyCapCents: r.monthlyCapCents,
              perCallCapCents: r.perCallCapCents,
            })),
          });
        }
        changedAgents.add(owned.id);
        agentsUpdated += 1;
      }

      if (vendorsUpserted || agentsUpdated) {
        const wallets = await tx.wallet.findMany({
          where: { userId: user.id, agentRowId: { not: null } },
        });
        for (const wallet of wallets) {
          const rulesChanged = wallet.agentRowId !== null && changedAgents.has(wallet.agentRowId);
          if (vendorsUpserted || rulesChanged)
            await recordPolicyChange(tx, wallet, {
              action: 'policy_imported',
              vendorsUpserted,
              rulesChanged,
            });
        }
      }
      return { vendorsUpserted, agentsUpdated };
    },
    { isolationLevel: 'ReadCommitted', timeout: 30_000 },
  );

  return NextResponse.json({ ok: true, ...applied }, { status: 200 });
}
