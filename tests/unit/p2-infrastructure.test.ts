// @vitest-environment node
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  computeUsageAnalytics,
  formatExactUsd,
  ledgerEntriesToCsv,
} from '@/lib/business/analytics';
import { evaluateStipendStatus, stipendPeriodKey } from '@/lib/business/stipends';
import {
  isSafeWebhookUrl,
  mintWebhookSigningKey,
  signWebhookPayload,
  verifyWebhookSignature,
  WebhookCreateSchema,
} from '@/lib/business/webhooks';
import { PolicyDocument } from '@/lib/contracts/policy-as-code';

describe('P2 Webhooks signing & SSRF protection', () => {
  it('signs and verifies payloads with HMAC-SHA256 and rejects tampered or stale signatures', () => {
    const key = mintWebhookSigningKey();
    expect(key).toMatch(/^whsec_[0-9a-f]{48}$/);

    const body = JSON.stringify({ type: 'settlement.completed', amountUnits: 250 });
    const ts = 1_780_000_000;
    const header = signWebhookPayload(body, key, ts);

    expect(verifyWebhookSignature(body, header, key, 300, ts + 10)).toBe(true);
    expect(verifyWebhookSignature(`${body} `, header, key, 300, ts + 10)).toBe(false);
    expect(verifyWebhookSignature(body, header, 'whsec_wrong', 300, ts + 10)).toBe(false);
    expect(verifyWebhookSignature(body, header, key, 300, ts + 600)).toBe(false);
  });

  it('blocks non-HTTPS and private/loopback SSRF URLs while accepting public HTTPS URLs', () => {
    expect(isSafeWebhookUrl('https://hooks.example.com/almoner')).toBe(true);
    expect(isSafeWebhookUrl('http://hooks.example.com/almoner')).toBe(false);
    expect(isSafeWebhookUrl('https://localhost/hook')).toBe(false);
    expect(isSafeWebhookUrl('https://127.0.0.1/hook')).toBe(false);
    expect(isSafeWebhookUrl('https://169.254.169.254/latest/meta-data')).toBe(false);
    expect(isSafeWebhookUrl('https://10.0.0.5/internal')).toBe(false);

    expect(
      WebhookCreateSchema.safeParse({
        url: 'https://hooks.example.com/almoner',
        events: ['authorization.denied', 'settlement.completed'],
      }).success,
    ).toBe(true);
    expect(
      WebhookCreateSchema.safeParse({
        url: 'http://127.0.0.1/hook',
        events: ['authorization.denied'],
      }).success,
    ).toBe(false);
  });
});

describe('P2 Recurring stipends & scheduled allocation', () => {
  it('computes UTC stipend periods and exact remaining balances', () => {
    const now = new Date('2026-09-01T00:00:00.000Z');
    expect(stipendPeriodKey(now)).toBe('2026-09');

    const active = evaluateStipendStatus({
      monthlyStipendCents: 50_00, // $50 = 500,000 units
      spentThisMonthUnits: 125_000, // $12.50
      now,
    });
    expect(active.remainingStipendUnits).toBe(375_000);
    expect(active.exhausted).toBe(false);

    const exhausted = evaluateStipendStatus({
      monthlyStipendCents: 10_00,
      spentThisMonthUnits: 100_000,
      now,
    });
    expect(exhausted.remainingStipendUnits).toBe(0);
    expect(exhausted.exhausted).toBe(true);

    const root = process.cwd();
    const toml = readFileSync(join(root, 'ops/schedules.toml'), 'utf-8');
    expect(toml).toContain('name = "allocate-monthly-stipends"');
    expect(existsSync(join(root, 'jobs', 'allocate-monthly-stipends.mjs'))).toBe(true);
  });
});

describe('P2 Policy-as-Code contract', () => {
  it('validates a declarative v1 policy document', () => {
    const parsed = PolicyDocument.parse({
      version: '1',
      vendors: [
        {
          name: 'openai.com',
          paymentEndpoint: 'https://api.openai.com/v1',
          dailyCapCents: 50_00,
          perCallCapCents: 5_00,
          allowTags: ['llm'],
        },
      ],
      agents: [
        {
          agentId: 'agt_11111111-1111-4111-8111-111111111111',
          monthlyStipendCents: 100_00,
          rules: [{ toolName: 'openai.com', monthlyCapCents: 50_00, perCallCapCents: 5_00 }],
        },
      ],
    });
    expect(parsed.version).toBe('1');
    expect(parsed.vendors).toHaveLength(1);
    expect(parsed.agents[0]?.rules).toHaveLength(1);
  });
});

describe('P2 Usage analytics & exact accounting CSV export', () => {
  it('aggregates exact micropayment spend, refunds, denials, and produces valid CSV', () => {
    expect(formatExactUsd(1)).toBe('0.0001');
    expect(formatExactUsd(100)).toBe('0.0100');
    expect(formatExactUsd(123_456)).toBe('12.3456');

    const now = new Date('2026-09-10T12:00:00.000Z');
    const entries = [
      {
        sequence: 1,
        createdAt: now,
        agentId: 'agt_1',
        kind: 'settled',
        tool: 'openai.com',
        amountUnits: 250,
        settlementId: 'st_1',
        reason: null,
        hash: '0xaaa',
        signature: 'sig_1',
      },
      {
        sequence: 2,
        createdAt: now,
        agentId: 'agt_1',
        kind: 'refunded',
        tool: 'openai.com',
        amountUnits: 50,
        settlementId: null,
        reason: 'partial_refund',
        hash: '0xbbb',
        signature: 'sig_2',
      },
      {
        sequence: 3,
        createdAt: now,
        agentId: 'agt_2',
        kind: 'denied',
        tool: 'unlisted.vendor',
        amountUnits: 100,
        settlementId: null,
        reason: 'vendor_not_allowed',
        hash: '0xccc',
        signature: 'sig_3',
      },
    ];

    const summary = computeUsageAnalytics(entries);
    expect(summary.settledUnits).toBe(250);
    expect(summary.refundedUnits).toBe(50);
    expect(summary.netSettledUnits).toBe(200);
    expect(summary.netSettledUsd).toBe('0.0200');
    expect(summary.denialsByReason).toEqual({ vendor_not_allowed: 1 });
    expect(summary.spendByVendor[0]).toMatchObject({ vendor: 'openai.com', netUsd: '0.0200' });

    const csv = ledgerEntriesToCsv(entries);
    const lines = csv.split('\n');
    expect(lines).toHaveLength(4);
    expect(lines[0]).toContain('amount_units,amount_usd,settlement_id');
    expect(lines[1]).toContain('250,0.0250,st_1');
  });
});
