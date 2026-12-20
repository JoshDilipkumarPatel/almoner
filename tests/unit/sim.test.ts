import { describe, expect, it } from 'vitest';

import { runSim } from '../../src/lib/business/sim';

describe('sim · runSim — single-agent defaults', () => {
  it('1 agent, recurring, empty use-case → $300 cap, $50 floor allowance, 365d', () => {
    const r = runSim({ numberOfAgents: 1, recurring: true, useCase: '' });
    expect(r.perAgentMonthlyCapUSDCents).toBe(30_000);
    expect(r.totalFleetMonthlyUSDCents).toBe(30_000);
    // 10% of 30000 = 3000 → floor at 50¢ isn't binding, so 3000.
    expect(r.perToolAllowanceUSDCents).toBe(3_000);
    expect(r.auditLogRetentionWindowDays).toBe(365);
    expect(r.recurring).toBe(true);
  });

  it('1 agent, one-off, empty use-case → $900 cap, 30d retention', () => {
    const r = runSim({ numberOfAgents: 1, recurring: false, useCase: '' });
    expect(r.perAgentMonthlyCapUSDCents).toBe(90_000);
    expect(r.totalFleetMonthlyUSDCents).toBe(90_000);
    expect(r.auditLogRetentionWindowDays).toBe(30);
    expect(r.recurring).toBe(false);
  });
});

describe('sim · runSim — fleet-scale economies of scale', () => {
  it('4 agents, recurring → no discount yet, fleet cap matches 1-agent floor', () => {
    const r = runSim({ numberOfAgents: 4, recurring: true, useCase: '' });
    // multiplier = min(1, 8 / (4 + 4) = 1) → 1 — no discount.
    expect(r.totalFleetMonthlyUSDCents).toBe(30_000);
    expect(r.perAgentMonthlyCapUSDCents).toBe(7_500); // 30000 / 4
  });

  it('32 agents, recurring → hits the 50% floor, per-agent = ceil(15000/32)', () => {
    const r = runSim({ numberOfAgents: 32, recurring: true, useCase: '' });
    // multiplier = clamp(8/(32+4)=0.222…, 0.5, 1) = 0.5
    expect(r.totalFleetMonthlyUSDCents).toBe(15_000);
    // ceil(15000 / 32) = 469
    expect(r.perAgentMonthlyCapUSDCents).toBe(469);
    // 10% of 469 = 46.9 → ceil = 47 → floor 50 wins.
    expect(r.perToolAllowanceUSDCents).toBe(50);
  });

  it('128 agents, recurring → still floored at 50%; per-agent keeps dropping', () => {
    const r = runSim({ numberOfAgents: 128, recurring: true, useCase: '' });
    // multiplier clamps at 0.5: 8 / (128+4) ≈ 0.0606.
    expect(r.totalFleetMonthlyUSDCents).toBe(15_000);
    expect(r.perAgentMonthlyCapUSDCents).toBe(118); // ceil(15000/128)=118
  });
});

describe('sim · runSim — per-tool allowance edge', () => {
  it('clamps the per-tool allowance to the 50¢ floor when the per-agent cap is small', () => {
    const r = runSim({ numberOfAgents: 1_000, recurring: false, useCase: '' });
    // one-off $900 / 1000 agents → per-agent = ceil(90000/1000) = 90 (45_000 / 1000?).
    // raw total = ceil(90000 * 0.5) = 45000 → per-agent = ceil(45000/1000) = 45.
    expect(r.perAgentMonthlyCapUSDCents).toBe(45);
    expect(r.perToolAllowanceUSDCents).toBe(50); // floor wins.
  });

  it('keeps the 10% fraction for healthy per-agent caps', () => {
    const r = runSim({ numberOfAgents: 1, recurring: true, useCase: '' });
    // $300 → 10% = $30 → 3000 cents.
    expect(r.perToolAllowanceUSDCents).toBe(3_000);
  });
});

describe('sim · runSim — input sanitisation', () => {
  it('treats 0 / negative agents as 1 (floor)', () => {
    const zero = runSim({ numberOfAgents: 0, recurring: true, useCase: '' });
    const neg = runSim({ numberOfAgents: -5, recurring: true, useCase: '' });
    const one = runSim({ numberOfAgents: 1, recurring: true, useCase: '' });
    expect(zero).toEqual(one);
    expect(neg).toEqual(one);
  });

  it('floors fractional agents at their integer part', () => {
    const r = runSim({ numberOfAgents: 4.7, recurring: true, useCase: '' });
    // Math.floor(4.7) = 4 → no discount yet.
    expect(r.totalFleetMonthlyUSDCents).toBe(30_000);
  });
});

describe('sim · runSim — determinism + purity', () => {
  it('same input → structurally-equal output across N invocations', () => {
    const input = { numberOfAgents: 8, recurring: true, useCase: 'agent doing something' };
    const first = runSim(input);
    for (let i = 0; i < 25; i += 1) {
      expect(runSim(input)).toEqual(first);
    }
  });

  it('holds for empty useCase (the textarea is decorative)', () => {
    const a = runSim({ numberOfAgents: 6, recurring: true, useCase: '' });
    const b = runSim({ numberOfAgents: 6, recurring: true, useCase: '' });
    expect(a).toEqual(b);
  });

  it('changes when inputs change (recurring vs one-off)', () => {
    const r = runSim({ numberOfAgents: 5, recurring: true, useCase: '' });
    const o = runSim({ numberOfAgents: 5, recurring: false, useCase: '' });
    expect(r.totalFleetMonthlyUSDCents).not.toBe(o.totalFleetMonthlyUSDCents);
    expect(r.auditLogRetentionWindowDays).not.toBe(o.auditLogRetentionWindowDays);
  });
});
