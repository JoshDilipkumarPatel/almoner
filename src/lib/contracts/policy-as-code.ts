// applying customer vendor allow-lists and per-agent spend rules as JSON.
// Safe to import from client or server (zod only).

import { z } from 'zod';

const cents = z.number().int().min(0).max(2_147_483_647);
const stipendCents = cents.max(Math.floor(2_147_483_647 / 100));

export const PolicyVendorSpec = z.object({
  name: z.string().trim().min(1).max(120),
  paymentEndpoint: z.string().trim().max(2048).default(''),
  dailyCapCents: cents,
  perCallCapCents: cents,
  allowTags: z.array(z.string().trim().min(1).max(40)).max(100).default([]),
  denyTags: z.array(z.string().trim().min(1).max(40)).max(100).default([]),
});

export const PolicyAgentRuleSpec = z.object({
  toolName: z.string().trim().min(1).max(120),
  monthlyCapCents: cents,
  perCallCapCents: cents,
});

export const PolicyAgentSpec = z.object({
  agentId: z.string().trim().min(1).max(120),
  monthlyStipendCents: cents.nullable().default(null),
  rules: z.array(PolicyAgentRuleSpec).default([]),
});

export const PolicyDocument = z.object({
  version: z.literal('1'),
  vendors: z.array(PolicyVendorSpec).default([]),
  agents: z.array(PolicyAgentSpec).default([]),
});

export type PolicyVendorSpec = z.infer<typeof PolicyVendorSpec>;
export type PolicyAgentRuleSpec = z.infer<typeof PolicyAgentRuleSpec>;
export type PolicyAgentSpec = z.infer<typeof PolicyAgentSpec>;
export type PolicyDocument = z.infer<typeof PolicyDocument>;

// Exports can contain legacy rows. Validate stricter, bounded inputs at the import boundary.
function checkDuplicates(
  values: string[],
  path: (string | number)[],
  field: string,
  ctx: z.RefinementCtx,
) {
  const seen = new Set<string>();
  values.forEach((value, i) => {
    if (seen.has(value))
      ctx.addIssue({
        code: 'custom',
        path: [...path, i, field],
        message: 'Duplicate policy entry.',
      });
    seen.add(value);
  });
}

export const PolicyImportDocument = PolicyDocument.extend({
  vendors: z.array(PolicyVendorSpec).max(500).default([]),
  agents: z
    .array(
      PolicyAgentSpec.extend({
        monthlyStipendCents: stipendCents.nullable().default(null),
        rules: z.array(PolicyAgentRuleSpec).max(100).default([]),
      }),
    )
    .max(100)
    .default([]),
}).superRefine(({ vendors, agents }, ctx) => {
  checkDuplicates(
    vendors.map((v) => v.name.toLowerCase()),
    ['vendors'],
    'name',
    ctx,
  );
  checkDuplicates(
    agents.map((a) => a.agentId),
    ['agents'],
    'agentId',
    ctx,
  );
  agents.forEach((a, i) => {
    checkDuplicates(
      a.rules.map((r) => r.toolName.toLowerCase()),
      ['agents', i, 'rules'],
      'toolName',
      ctx,
    );
  });
});
