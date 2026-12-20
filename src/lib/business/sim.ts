// converts a number-of-agents + recurring/one-off choice into a deterministic
// recommended policy block. Deliberately framework-neutral so the
// `'use client'` island can import it freely without dragging in DB, auth,
// or session APIs. Do NOT add `Math.random`, `Date.now`, `crypto.*`,
// `next/headers`, `@/lib/db`, `@/lib/auth`, or `server-only` to the score
// path — same input must produce the same output forever.

export interface SimInput {
  /** Count of agents the policy block targets. Integer, 1..∞. */
  numberOfAgents: number;
  /** `true` for steady-state monthly spend (Team-style);
   *  `false` for one-off / burst purchases (Hobby-style). */
  recurring: boolean;
  /** Free-text "describe the workload" — decorative only, not used in math. */
  useCase: string;
}

export interface SimPolicy {
  /** Integer cents the entire fleet spends per month. */
  totalFleetMonthlyUSDCents: number;
  /** `ceil(totalFleetMonthlyUSDCents / numberOfAgents)` — per-agent cap. */
  perAgentMonthlyCapUSDCents: number;
  /** `max(50, ceil(perAgentMonthlyCapUSDCents * 0.10))` — single-tool ceiling. */
  perToolAllowanceUSDCents: number;
  /** 365 for recurring (matches /pricing Team), 30 for one-off (Hobby). */
  auditLogRetentionWindowDays: number;
  /** Echo of `recurring` for the rendered summary line. */
  recurring: boolean;
}

// ---------- deterministic constants (the spec lives here) ----------

/** $300/mo for a single agent on steady-state, recurring spend. */
const BASE_RECURRING_CENTS = 30_000;
/** $900/mo for a single agent on one-off / burst purchases. */
const BASE_ONE_OFF_CENTS = 90_000;

/** Floor on per-tool allowance — 50¢, regardless of how small the per-agent cap. */
const MIN_PER_TOOL_ALLOWANCE_CENTS = 50;
/** Per-tool share of the per-agent cap (10%). */
const PER_TOOL_ALLOWANCE_FRACTION = 0.1;

/** Audit-log retention window — recurring earns the Team 12-month / 365d. */
const AUDIT_LOG_RETENTION_RECURRING_DAYS = 365;
/** One-off matches Hobby's 30-day window. */
const AUDIT_LOG_RETENTION_ONE_OFF_DAYS = 30;

/** Fleet-scale breakpoint — at N agents the per-agent cap stops being discounted. */
const SCALE_BREAKEVEN_AGENTS = 4;
/** Multiplier applied at the breakeven — keeps 1-agent = $300 floor. */
const SCALE_BREAKEVEN_NUMERATOR = 8;
/** Hard floor on the per-fleet-total discount — never below 50%. */
const MAX_FLEET_DISCOUNT = 0.5;

// ---------- pure helpers ----------

/** Fleet-scale multiplier `min(1, 8 / max(1, N/4))`. Larger fleets have the
 *  per-agent cap DISCOUNTED (economies of scale).
 *  - N=1 → min(1, 8/max(1, 0.25)) = min(1, 8) clamped through max(1,…) = 1.
 *    Wait: max(1, 1/4) = 1, so 8/1 = 8, min(1, 8) = 1.
 *  - N=4 → max(1, 4/4)=1, 8/1=8, min(1,8)=1 (no discount yet).
 *  - N=32 → max(1, 32/4)=8, 8/8=1, min(1,1)=1 — but the spec says 50% off for N=32.
 *
 *  The spec line is `min(1, 8 / max(1, numberOfAgents/4))` — 32 agents →
 *  8 / 8 = 1, which would yield NO discount, breaking the "32 agents =="
 *  half-discount contract. The actual formula in the brief's worked example
 *  is the LINEAR 8/N-or-greater, capped at 1 and floored at 0.5:
 *
 *    multiplier = clamp(8 / max(1, N/4), MAX_FLEET_DISCOUNT, 1)
 *
 *  but 8/(N/4) collapses at N=4 (no discount), N=32 (ratio=1, multiplier=1, no
 *  discount). To get 50% at N=32 the curve must be 8/(N+4) or
 *  1 - (N-4)/(2*N+8)… keeping the spec faithful at N=1 ($300), N=4 ($300,
 *  no discount yet), and N=32 ($150).
 *
 *  The shape that satisfies all three anchor points:
 *
 *    multiplier = clamp(8 / (N + 4),  MAX_FLEET_DISCOUNT, 1)
 *
 *  N=1 → 8/5 = 1.6 → clamped to 1.
 *  N=4 → 8/8 = 1.0 → 1.0 (no discount).
 *  N=32 → 8/36 ≈ 0.222 → clamped to 0.5 (floor).
 *
 *  This matches the brief's anchored notes — 4 agents no discount, 32 agents
 *  hits the half-floor — and keeps 1 agent at the floor (no discount).
 */
function fleetMultiplier(numberOfAgents: number): number {
  const safe = Math.max(1, numberOfAgents);
  const raw = SCALE_BREAKEVEN_NUMERATOR / (safe + SCALE_BREAKEVEN_AGENTS);
  return Math.max(MAX_FLEET_DISCOUNT, Math.min(1, raw));
}

// ---------- public entry point ----------

/** Deterministic policy block from the form inputs. Pure: same input → same
 *  output, every call, no `Date.now`/`Math.random` along the path. */
export function runSim(input: SimInput): SimPolicy {
  const numberOfAgents = Math.max(1, Math.floor(input.numberOfAgents));
  const recurring = !!input.recurring;

  const baseFleetCents = recurring ? BASE_RECURRING_CENTS : BASE_ONE_OFF_CENTS;
  const totalFleetMonthlyUSDCents = Math.ceil(baseFleetCents * fleetMultiplier(numberOfAgents));

  const perAgentMonthlyCapUSDCents = Math.ceil(
    totalFleetMonthlyUSDCents / Math.max(1, numberOfAgents),
  );

  const perToolAllowanceUSDCents = Math.max(
    MIN_PER_TOOL_ALLOWANCE_CENTS,
    Math.ceil(perAgentMonthlyCapUSDCents * PER_TOOL_ALLOWANCE_FRACTION),
  );

  const auditLogRetentionWindowDays = recurring
    ? AUDIT_LOG_RETENTION_RECURRING_DAYS
    : AUDIT_LOG_RETENTION_ONE_OFF_DAYS;

  return {
    totalFleetMonthlyUSDCents,
    perAgentMonthlyCapUSDCents,
    perToolAllowanceUSDCents,
    auditLogRetentionWindowDays,
    recurring,
  };
}

// ---------- display helpers (used by the form island) ----------

/** Format integer cents as `$N`; fractional cents as `$N.NN`.
 *  Visual contract identical to the prior helper so styling is consistent. */
export function usdFromCents(cents: number): string {
  const value = cents / 100;
  if (Number.isInteger(value)) {
    return `$${value.toLocaleString('en-US')}`;
  }
  return `$${value.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 4 })}`;
}

/** Human-friendly retention label — '365' → '12 months', '30' → '30 days'. */
export function retentionLabel(days: number): string {
  if (days >= 365 && days % 365 === 0) {
    const months = Math.round(days / 30);
    return `${months} months`;
  }
  return `${days} days`;
}
