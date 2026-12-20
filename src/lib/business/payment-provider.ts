// ledger-to-provider reconciliation helpers.
//
// Pure TypeScript (no Prisma import) so both `/api/mcp`, `/api/admin/reconciliation`,
// and Vitest unit tests can import it directly.

import { randomBytes } from 'node:crypto';

export type PaymentExecutionStatus = 'pending' | 'confirmed' | 'failed' | 'refunded';

export interface SandboxPaymentRequest {
  settlementId: string;
  vendor: string;
  amountUnits: number;
  currency: 'USD';
  now?: Date;
}

export interface SandboxPaymentResult {
  ok: true;
  provider: 'sandbox';
  providerPaymentId: string;
  status: 'confirmed';
  confirmedAt: Date;
}

export interface SandboxRefundResult {
  ok: true;
  provider: 'sandbox';
  refundId: string;
  status: 'refunded';
  refundedAt: Date;
}

export function mintSandboxPaymentId(): string {
  return `pay_sbx_${randomBytes(16).toString('hex')}`;
}

export function mintSandboxRefundId(): string {
  return `ref_sbx_${randomBytes(16).toString('hex')}`;
}

/**
 * Executes a deterministic sandbox vendor payment confirmation.
 * Live rail execution (card / ACH / stablecoin / provider API) plugs into this
 * same interface once compliance & custody onboarding completes.
 */
export function executeSandboxPayment(req: SandboxPaymentRequest): SandboxPaymentResult {
  const confirmedAt = req.now ?? new Date();
  return {
    ok: true,
    provider: 'sandbox',
    providerPaymentId: mintSandboxPaymentId(),
    status: 'confirmed',
    confirmedAt,
  };
}

/** Executes a sandbox refund / reversal for a previously confirmed payment. */
export function executeSandboxRefund(now: Date = new Date()): SandboxRefundResult {
  return {
    ok: true,
    provider: 'sandbox',
    refundId: mintSandboxRefundId(),
    status: 'refunded',
    refundedAt: now,
  };
}

export interface LedgerSettlementSnapshot {
  settlementId: string;
  agentId: string;
  tool: string;
  amountUnits: number;
}

export interface ProviderExecutionSnapshot {
  settlementId: string;
  providerPaymentId: string;
  vendor: string;
  amountUnits: number;
  status: string;
}

export interface ReconciliationReport {
  totalSettledLedgerEntries: number;
  totalProviderExecutions: number;
  matchedCount: number;
  coveragePct: number;
  missingProviderExecutions: string[];
  orphanProviderExecutions: string[];
  vendorMismatches: Array<{ settlementId: string; ledgerVendor: string; providerVendor: string }>;
  invalidProviderStatuses: Array<{ settlementId: string; status: string }>;
  amountMismatches: Array<{
    settlementId: string;
    ledgerAmountUnits: number;
    providerAmountUnits: number;
  }>;
}

/**
 * Reconciles settled ledger entries against provider payment executions and
 * reports exact coverage % plus any missing, orphan, or mismatched records.
 */
export function reconcileLedgerAndPayments(
  ledgerSettlements: ReadonlyArray<LedgerSettlementSnapshot>,
  providerExecutions: ReadonlyArray<ProviderExecutionSnapshot>,
): ReconciliationReport {
  const bySettlementId = new Map<string, ProviderExecutionSnapshot>();
  for (const exec of providerExecutions) {
    bySettlementId.set(exec.settlementId, exec);
  }

  const seenLedgerIds = new Set<string>();
  const missingProviderExecutions: string[] = [];
  const amountMismatches: ReconciliationReport['amountMismatches'] = [];
  const vendorMismatches: ReconciliationReport['vendorMismatches'] = [];
  const invalidProviderStatuses: ReconciliationReport['invalidProviderStatuses'] = [];
  let matchedCount = 0;

  for (const entry of ledgerSettlements) {
    seenLedgerIds.add(entry.settlementId);
    const exec = bySettlementId.get(entry.settlementId);
    if (!exec) {
      missingProviderExecutions.push(entry.settlementId);
      continue;
    }
    const amountMatches = exec.amountUnits === entry.amountUnits;
    const vendorMatches = exec.vendor === entry.tool;
    const validStatus = exec.status === 'confirmed' || exec.status === 'refunded';
    if (!amountMatches) {
      amountMismatches.push({
        settlementId: entry.settlementId,
        ledgerAmountUnits: entry.amountUnits,
        providerAmountUnits: exec.amountUnits,
      });
    }
    if (!vendorMatches) {
      vendorMismatches.push({
        settlementId: entry.settlementId,
        ledgerVendor: entry.tool,
        providerVendor: exec.vendor,
      });
    }
    if (!validStatus)
      invalidProviderStatuses.push({ settlementId: entry.settlementId, status: exec.status });
    if (amountMatches && vendorMatches && validStatus) matchedCount += 1;
  }

  const orphanProviderExecutions = providerExecutions
    .filter((exec) => !seenLedgerIds.has(exec.settlementId))
    .map((exec) => exec.settlementId);

  const total = ledgerSettlements.length;
  const coveragePct = total === 0 ? 100 : Math.round((matchedCount / total) * 10000) / 100;

  return {
    totalSettledLedgerEntries: total,
    totalProviderExecutions: providerExecutions.length,
    matchedCount,
    coveragePct,
    missingProviderExecutions,
    orphanProviderExecutions,
    amountMismatches,
    vendorMismatches,
    invalidProviderStatuses,
  };
}
