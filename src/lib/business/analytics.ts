// operating on exact smallest billable units (`100` = $0.01, `1` = $0.0001).

export interface LedgerAnalyticsInput {
  sequence: number;
  createdAt: Date;
  agentId: string;
  kind: string;
  tool: string;
  amountUnits: number;
  settlementId: string | null;
  reason: string | null;
  hash: string;
  signature: string | null;
}

export interface UsageAnalyticsSummary {
  totalEntries: number;
  authorizedCount: number;
  settledCount: number;
  refundedCount: number;
  deniedCount: number;
  settledUnits: number;
  refundedUnits: number;
  netSettledUnits: number;
  netSettledUsd: string;
  denialsByReason: Record<string, number>;
  spendByVendor: Array<{ vendor: string; netUnits: number; netUsd: string; count: number }>;
  spendByAgent: Array<{ agentId: string; netUnits: number; netUsd: string; count: number }>;
}

/** Formats exact smallest billable units (`10_000` = $1.0000) without floating-point drift. */
export function formatExactUsd(amountUnits: number): string {
  const negative = amountUnits < 0;
  const abs = Math.abs(Math.trunc(amountUnits));
  const whole = Math.floor(abs / 10_000);
  const frac = String(abs % 10_000).padStart(4, '0');
  return `${negative ? '-' : ''}${whole}.${frac}`;
}

export function computeUsageAnalytics(
  entries: ReadonlyArray<LedgerAnalyticsInput>,
): UsageAnalyticsSummary {
  let authorizedCount = 0;
  let settledCount = 0;
  let refundedCount = 0;
  let deniedCount = 0;
  let settledUnits = 0;
  let refundedUnits = 0;

  const denialsByReason: Record<string, number> = {};
  const byVendor = new Map<string, { netUnits: number; count: number }>();
  const byAgent = new Map<string, { netUnits: number; count: number }>();

  for (const e of entries) {
    if (e.kind === 'authorized') {
      authorizedCount += 1;
    } else if (e.kind === 'settled') {
      settledCount += 1;
      settledUnits += e.amountUnits;
      const v = byVendor.get(e.tool) ?? { netUnits: 0, count: 0 };
      v.netUnits += e.amountUnits;
      v.count += 1;
      byVendor.set(e.tool, v);

      const a = byAgent.get(e.agentId) ?? { netUnits: 0, count: 0 };
      a.netUnits += e.amountUnits;
      a.count += 1;
      byAgent.set(e.agentId, a);
    } else if (e.kind === 'refunded') {
      refundedCount += 1;
      refundedUnits += e.amountUnits;
      const v = byVendor.get(e.tool) ?? { netUnits: 0, count: 0 };
      v.netUnits -= e.amountUnits;
      byVendor.set(e.tool, v);

      const a = byAgent.get(e.agentId) ?? { netUnits: 0, count: 0 };
      a.netUnits -= e.amountUnits;
      byAgent.set(e.agentId, a);
    } else if (e.kind === 'denied') {
      deniedCount += 1;
      const reason = e.reason ?? 'unknown';
      denialsByReason[reason] = (denialsByReason[reason] ?? 0) + 1;
    }
  }

  const netSettledUnits = settledUnits - refundedUnits;

  const spendByVendor = [...byVendor.entries()]
    .map(([vendor, stats]) => ({
      vendor,
      netUnits: stats.netUnits,
      netUsd: formatExactUsd(stats.netUnits),
      count: stats.count,
    }))
    .sort((a, b) => b.netUnits - a.netUnits);

  const spendByAgent = [...byAgent.entries()]
    .map(([agentId, stats]) => ({
      agentId,
      netUnits: stats.netUnits,
      netUsd: formatExactUsd(stats.netUnits),
      count: stats.count,
    }))
    .sort((a, b) => b.netUnits - a.netUnits);

  return {
    totalEntries: entries.length,
    authorizedCount,
    settledCount,
    refundedCount,
    deniedCount,
    settledUnits,
    refundedUnits,
    netSettledUnits,
    netSettledUsd: formatExactUsd(netSettledUnits),
    denialsByReason,
    spendByVendor,
    spendByAgent,
  };
}

function escapeCsv(value: string): string {
  if (/[",\n\r]/.test(value)) {
    return `"${value.replaceAll('"', '""')}"`;
  }
  return value;
}

/** Exports ledger rows as RFC-4180 CSV for finance and accounting teams. */
export function ledgerEntriesToCsv(entries: ReadonlyArray<LedgerAnalyticsInput>): string {
  const header = [
    'sequence',
    'created_at',
    'agent_id',
    'kind',
    'vendor',
    'amount_units',
    'amount_usd',
    'settlement_id',
    'reason',
    'hash',
    'signature',
  ];
  const rows = entries.map((e) => [
    String(e.sequence),
    e.createdAt.toISOString(),
    e.agentId,
    e.kind,
    e.tool,
    String(e.amountUnits),
    formatExactUsd(e.amountUnits),
    e.settlementId ?? '',
    e.reason ?? '',
    e.hash,
    e.signature ?? '',
  ]);
  return [header, ...rows].map((r) => r.map(escapeCsv).join(',')).join('\n');
}
