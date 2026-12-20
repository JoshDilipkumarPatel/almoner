import 'server-only';
import type { Prisma, Wallet } from '@prisma/client';
import {
  buildEffectiveAllowlist,
  evaluateAuthorizePolicy,
  normalizeTool,
  UNITS_PER_CENT,
} from '@/lib/business/mcp-authorize';
import { accountCaps } from '@/lib/business/wallet';

// Holds consume budget as soon as they are issued. A settlement replaces
// its hold, never adding a second debit. Periods start at midnight UTC.
export async function readBudget(
  tx: Prisma.TransactionClient,
  wallet: Wallet,
  now: Date,
  excludeId?: string,
) {
  const { userId, agentId, agentRowId } = wallet;
  if (!agentRowId) throw new Error('Missing agent wallet');
  const today = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  const month = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
  const active = (since: Date) => ({
    userId,
    ...(excludeId ? { id: { not: excludeId } } : {}),
    OR: [
      { status: 'settled', settledAt: { gte: since } },
      { status: 'authorized', expiresAt: { gt: now } },
    ],
  });
  const account = await accountCaps(tx, userId);
  const vendors = await tx.vendor.findMany({
    where: { userId },
    select: { name: true, dailyCap: true, perCallCap: true },
    orderBy: { name: 'asc' },
  });
  const rules = await tx.agentSpendRule.findMany({
    where: { agentRowId },
    select: { toolName: true, monthlyCapCents: true, perCallCapCents: true },
  });
  const daily = await tx.authorization.groupBy({
    by: ['agentId', 'tool'],
    where: active(today),
    _sum: { amountUnits: true },
  });
  const monthly = await tx.authorization.groupBy({
    by: ['tool'],
    where: { ...active(month), agentId },
    _sum: { amountUnits: true },
  });
  let accountUsed = 0;
  let agentUsed = 0;
  const accountTools = new Map<string, number>();
  const agentTools = new Map<string, number>();
  for (const row of daily) {
    const units = row._sum.amountUnits ?? 0;
    const key = normalizeTool(row.tool);
    accountUsed += units;
    accountTools.set(key, (accountTools.get(key) ?? 0) + units);
    if (row.agentId === agentId) {
      agentUsed += units;
      agentTools.set(key, (agentTools.get(key) ?? 0) + units);
    }
  }
  const agentMonth = new Map<string, number>();
  for (const row of monthly) {
    const key = normalizeTool(row.tool);
    agentMonth.set(key, (agentMonth.get(key) ?? 0) + (row._sum.amountUnits ?? 0));
  }
  const dailyCap = Math.min(account.dailyCapCents, wallet.dailyCapCents) * UNITS_PER_CENT;
  const perTask = Math.min(account.perCallCapCents, wallet.perCallCapCents) * UNITS_PER_CENT;
  const remaining = wallet.frozen
    ? 0
    : Math.max(
        0,
        Math.min(
          account.dailyCapCents * UNITS_PER_CENT - accountUsed,
          wallet.dailyCapCents * UNITS_PER_CENT - agentUsed,
        ),
      );
  const allowlist = buildEffectiveAllowlist(vendors);
  function limits(tool: string) {
    const key = normalizeTool(tool);
    const vendor = vendors.find((v) => normalizeTool(v.name) === key);
    const matching = rules.filter((r) => normalizeTool(r.toolName) === key);
    // Older rows could duplicate a case-insensitive name. Apply the strictest limits.
    const rule = matching.length
      ? {
          toolName: key,
          monthlyCapCents: Math.min(...matching.map((r) => r.monthlyCapCents)),
          perCallCapCents: Math.min(...matching.map((r) => r.perCallCapCents)),
        }
      : null;
    const agentToday = agentTools.get(key) ?? 0;
    const accountToday = accountTools.get(key) ?? 0;
    const monthUsed = agentMonth.get(key) ?? 0;
    const perCall = Math.min(
      perTask,
      (vendor?.perCallCap ?? Infinity) * UNITS_PER_CENT,
      (rule?.perCallCapCents ?? Infinity) * UNITS_PER_CENT,
    );
    const available = Math.max(
      0,
      Math.min(
        remaining,
        (rule?.monthlyCapCents ?? Infinity) * UNITS_PER_CENT - monthUsed,
        wallet.perToolCapCents * UNITS_PER_CENT - agentToday,
        Math.min(account.perToolCapCents, vendor?.dailyCap ?? Infinity) * UNITS_PER_CENT -
          accountToday,
      ),
    );
    return { vendor, rule, agentToday, accountToday, monthUsed, perCall, available };
  }
  function check(tool: string, amountUnits: number) {
    const data = limits(tool);
    const common = {
      tool,
      amountUnits,
      allowlistedVendors: vendors,
      toolSpentMonthUnits: data.monthUsed,
    };
    const agentResult = evaluateAuthorizePolicy({
      ...common,
      wallet,
      agentSpendRules: data.rule ? [data.rule] : [],
      dailySpentUnits: agentUsed,
      toolSpentTodayUnits: data.agentToday,
    });
    const accountResult = evaluateAuthorizePolicy({
      ...common,
      wallet: account,
      agentSpendRules: [],
      dailySpentUnits: accountUsed,
      toolSpentTodayUnits: data.accountToday,
    });
    const decision = wallet.frozen
      ? ({
          ok: false,
          code: -32011,
          httpStatus: 409,
          reason: 'wallet_frozen',
          message: 'Wallet is frozen.',
        } as const)
      : !agentResult.ok
        ? agentResult
        : !accountResult.ok
          ? accountResult
          : { ...agentResult, remainingUnits: remaining - amountUnits };
    const policy = {
      account,
      agent: {
        dailyCapCents: wallet.dailyCapCents,
        perCallCapCents: wallet.perCallCapCents,
        perToolCapCents: wallet.perToolCapCents,
        frozen: wallet.frozen,
      },
      vendor: data.vendor ?? null,
      rule: data.rule,
      remainingBefore: remaining,
      toolRemainingBefore: data.available,
      remainingAfter: decision.ok ? decision.remainingUnits : remaining,
      day: today.toISOString(),
    };
    return { decision, policy };
  }
  function discover() {
    return {
      identity: agentId,
      frozen: wallet.frozen,
      cap: { daily: dailyCap, perTask },
      remaining,
      policy: {
        allowlist,
        currency: 'USD',
        tools: allowlist.map((tool) => {
          const data = limits(tool);
          return { tool, perCall: data.perCall, remaining: data.available };
        }),
      },
    };
  }
  return { check, discover };
}
