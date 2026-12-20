import { fingerprintOf } from '@/lib/business/agents';
import { accountCaps, ensureWallet } from '@/lib/business/wallet';
import { AgentDetail } from '@/lib/contracts/agents';

type Database = Parameters<typeof ensureWallet>[0];

export async function readAgentDetail(db: Database, userId: string, id: string) {
  const agent = await db.agent.findFirst({ where: { id, userId } });
  if (!agent) return null;

  const { agentId } = agent;
  const wallet = await ensureWallet(db, { userId, agentId });
  const [limits, recent, rules, vendors] = await Promise.all([
    accountCaps(db, userId),
    db.ledgerEntry.findMany({
      where: { userId, agentId, walletId: wallet.id, kind: 'settled' },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: 5,
      select: { id: true, createdAt: true, amountUnits: true, tool: true },
    }),
    db.agentSpendRule.findMany({
      where: { agentRowId: id },
      orderBy: { toolName: 'asc' },
      select: { toolName: true, monthlyCapCents: true, perCallCapCents: true },
    }),
    db.vendor.findMany({
      where: { userId },
      select: { name: true },
      orderBy: { name: 'asc' },
    }),
  ]);

  return AgentDetail.parse({
    id,
    agentId,
    keyPrefix: agent.keyPrefix,
    keyFingerprintShort: fingerprintOf(agent.apiKeyHash),
    createdAtIso: agent.createdAt.toISOString(),
    lastUsedAtIso: agent.lastUsedAt?.toISOString() ?? null,
    maskedKey: `${agent.keyPrefix}…••••••••`,
    walletAgentId: wallet.agentId,
    caps: wallet,
    accountCaps: limits,
    frozen: wallet.frozen,
    recentTransactions: {
      items: recent.map((entry) => ({
        id: entry.id,
        tsIso: entry.createdAt.toISOString(),
        vendor: entry.tool,
        amountUnits: entry.amountUnits,
      })),
    },
    spendRules: { items: rules },
    availableTools: { items: vendors.map((vendor) => vendor.name) },
  });
}
