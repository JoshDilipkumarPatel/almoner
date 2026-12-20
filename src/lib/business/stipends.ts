// Zero Prisma / server-only deps so unit tests can import directly.

import { UNITS_PER_CENT } from '@/lib/business/mcp-authorize';

/** Returns the UTC billing period key `YYYY-MM` (e.g. `"2026-09"`). */
export function stipendPeriodKey(now: Date = new Date()): string {
  const year = now.getUTCFullYear();
  const month = String(now.getUTCMonth() + 1).padStart(2, '0');
  return `${year}-${month}`;
}

export interface StipendStatus {
  period: string;
  monthlyStipendCents: number | null;
  monthlyStipendUnits: number | null;
  spentThisMonthUnits: number;
  remainingStipendUnits: number | null;
  exhausted: boolean;
}

/**
 * Evaluates an agent's recurring monthly stipend status for the current UTC
 * month in exact smallest billable units (`100` = `$0.01`).
 */
export function evaluateStipendStatus(params: {
  monthlyStipendCents: number | null;
  spentThisMonthUnits: number;
  now?: Date;
}): StipendStatus {
  const period = stipendPeriodKey(params.now);
  if (params.monthlyStipendCents === null) {
    return {
      period,
      monthlyStipendCents: null,
      monthlyStipendUnits: null,
      spentThisMonthUnits: params.spentThisMonthUnits,
      remainingStipendUnits: null,
      exhausted: false,
    };
  }
  const monthlyStipendUnits = Math.max(0, params.monthlyStipendCents) * UNITS_PER_CENT;
  const remainingStipendUnits = Math.max(0, monthlyStipendUnits - params.spentThisMonthUnits);
  return {
    period,
    monthlyStipendCents: params.monthlyStipendCents,
    monthlyStipendUnits,
    spentThisMonthUnits: params.spentThisMonthUnits,
    remainingStipendUnits,
    exhausted: remainingStipendUnits === 0 && monthlyStipendUnits > 0,
  };
}
