//
// Single source of truth used by:
//   • the route handlers at `src/app/api/agents/route.ts` and
//     `src/app/api/agents/[id]/route.ts` (server, parses on write)
//   • the client islands under `src/components/custom/dashboard/*`
//     (parses on read via `apiFetch({ schema })`)
//
// zod-only: safe to import from a `'use client'` file. No server-only deps.

import { z } from 'zod';

export const AgentItem = z.object({
  id: z.string().min(1),
  agentId: z.string().regex(/^agt_[0-9a-f-]{8,}$/i, 'agentId must look like `agt_<uuid>`'),
  keyPrefix: z.string().min(1),
  keyFingerprintShort: z.string().length(8),
  createdAtIso: z.string().min(1),
  lastUsedAtIso: z.string().nullable(),
});

export const AgentList = z.object({
  items: z.array(AgentItem),
});

export const AgentCreate = z.object({}).strict();

/**
 * 201 response body from POST /api/agents — extends `AgentItem` with the
 * one-time plaintext `apiKey`. This is the only place the plaintext ever
 * crosses the wire; the GET surface only returns the safe `AgentItem`.
 */
export const AgentCreated = AgentItem.extend({
  apiKey: z
    .string()
    .regex(/^almoner_[0-9a-f]{64}$/, 'apiKey must look like `almoner_<64 hex chars>`'),
});

const cents = z.number().int().nonnegative().max(2_147_483_647);

export const AgentCaps = z.object({
  dailyCapCents: cents,
  perCallCapCents: cents,
  perToolCapCents: cents,
});

// Separate commands so saving limits in a stale tab can never unfreeze a wallet.
export const WalletUpdate = z.union([
  z.object({ frozen: z.boolean() }).strict(),
  z.object({ caps: AgentCaps.strict() }).strict(),
]);

export const WalletSettings = z.object({
  frozen: z.boolean(),
  caps: AgentCaps,
  accountCaps: AgentCaps,
});

/** Recent wallet transaction — denormalised for the per-agent activity card.
 *  Distinct from `LogEntry`: this carries only the spend-ledger shape. */
export const AgentTransaction = z.object({
  id: z.string().min(1),
  tsIso: z.string().min(1),
  vendor: z.string().min(1),
  amountUnits: z.number().int().nonnegative(),
});

export const AgentTransactions = z.object({
  items: z.array(AgentTransaction),
});

/** Per-tool allowance row, edit-lifecycle lives on /dashboard/agents/[id].
 *  `toolName` matches either an existing `Vendor.name` OR a free-form label
 *  the user plans to use ahead of any allowlist entry. */
export const AgentSpendRule = z.object({
  toolName: z.string().trim().min(1, 'Enter a tool name.').max(120),
  monthlyCapCents: cents,
  perCallCapCents: cents,
});

/** Tool limits only. Legacy stipend values stay untouched in storage. */
export const AgentSpendRules = z.object({
  items: z.array(AgentSpendRule),
});

/** Tool suggestions from the owner's vendor list. */
export const AgentAvailableTools = z.object({
  items: z.array(z.string().min(1)),
});

export const AgentSpendRulesUpdate = AgentSpendRules.strict().superRefine(({ items }, ctx) => {
  const names = new Set<string>();
  items.forEach(({ toolName }, index) => {
    const key = toolName.toLowerCase();
    if (names.has(key)) {
      ctx.addIssue({
        code: 'custom',
        path: ['items', index, 'toolName'],
        message: 'Use one limit per tool.',
      });
    }
    names.add(key);
  });
});

/**
 * GET /api/agents/[id] → AgentDetail. Same safe surface as `AgentItem` but
 * also exposes `maskedKey` (keyPrefix + trailing dots, no plaintext) plus the
 * per-agent wallet caps + recent settlements for context. Key controls live
 * inside `agentApiKey` paths in the client island; this is the read shape.
 */
export const AgentDetail = AgentItem.extend({
  maskedKey: z.string().min(1),
  walletAgentId: z.string().regex(/^agt_[a-z0-9_-]+$/i, 'walletAgentId must be an `agt_…` token'),
  ...WalletSettings.shape,
  recentTransactions: AgentTransactions,
  spendRules: AgentSpendRules,
  availableTools: AgentAvailableTools,
});

/**
 * POST /api/agents/[id]/rotate-key → AgentKeyRotated. The rotate handler
 * mints a fresh plaintext, writes the new `apiKeyHash + keyPrefix` to the
 * row (server-side invalidation of the old plaintext), and reveals the new
 * `apiKey` exactly once via this envelope — same one-time pattern as mint.
 */
export const AgentKeyRotated = AgentDetail.extend({
  apiKey: z
    .string()
    .regex(/^almoner_[0-9a-f]{64}$/, 'apiKey must look like `almoner_<64 hex chars>`'),
});

export type AgentItem = z.infer<typeof AgentItem>;
export type AgentList = z.infer<typeof AgentList>;
export type AgentCreate = z.infer<typeof AgentCreate>;
export type AgentCreated = z.infer<typeof AgentCreated>;
export type AgentCaps = z.infer<typeof AgentCaps>;
export type WalletUpdate = z.infer<typeof WalletUpdate>;
export type WalletSettings = z.infer<typeof WalletSettings>;
export type AgentTransaction = z.infer<typeof AgentTransaction>;
export type AgentTransactions = z.infer<typeof AgentTransactions>;
export type AgentSpendRule = z.infer<typeof AgentSpendRule>;
export type AgentSpendRules = z.infer<typeof AgentSpendRules>;
export type AgentSpendRulesUpdate = z.infer<typeof AgentSpendRulesUpdate>;
export type AgentAvailableTools = z.infer<typeof AgentAvailableTools>;
export type AgentDetail = z.infer<typeof AgentDetail>;
export type AgentKeyRotated = z.infer<typeof AgentKeyRotated>;
