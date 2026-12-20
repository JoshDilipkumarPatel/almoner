// surface (`discover`, `authorize`, `settle`, and `tools/list`).
// Safe to import from client or server (zod only).

import { z } from 'zod';

export const JsonRpcId = z.union([z.string(), z.number().int(), z.null()]);

export const JsonRpcRequestEnvelope = z.object({
  jsonrpc: z.literal('2.0'),
  id: JsonRpcId.optional(),
  method: z.string().min(1),
  params: z.unknown().optional(),
});

/** `discover` result matching `/docs/quickstart` and `/docs/reference`. */
export const McpDiscoverResult = z.object({
  identity: z.string().min(1),
  cap: z.object({
    daily: z.number().int().nonnegative(),
    perTask: z.number().int().nonnegative(),
  }),
  frozen: z.boolean(),
  remaining: z.number().int().nonnegative(),
  policy: z.object({
    allowlist: z.array(z.string()),
    tools: z.array(
      z.object({
        tool: z.string(),
        perCall: z.number().int().nonnegative(),
        remaining: z.number().int().nonnegative(),
      }),
    ),
    currency: z.literal('USD'),
  }),
});

/**
 * `authorize` method params matching `/docs/quickstart` and `/docs/reference`:
 *   { amount: 100, currency: "USD", tool: "example.fetch", agent: "agt_..." }
 * Also accepts `vendor` as an alias for `tool` and `agentId` as an alias for `agent`.
 * `amount` is in the smallest billable unit (`100` = $0.01 USD).
 */
export const McpAuthorizeParams = z
  .object({
    agent: z.string().trim().min(1).max(120).optional(),
    agentId: z.string().trim().min(1).max(120).optional(),
    tool: z.string().trim().min(1).max(120).optional(),
    vendor: z.string().trim().min(1).max(120).optional(),
    amount: z
      .number()
      .int('Amount must be a positive integer in the smallest billable unit (100 = $0.01).')
      .positive('Amount must be a positive integer in the smallest billable unit (100 = $0.01).')
      .max(2_147_483_647, 'Amount exceeds maximum supported charge.'),
    currency: z.literal('USD').default('USD'),
    idempotencyKey: z.string().trim().min(1).max(128).optional(),
    purpose: z.string().trim().max(240).optional(),
  })
  .superRefine((val, ctx) => {
    const resolvedAgent = val.agent ?? val.agentId;
    if (!resolvedAgent) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['agent'],
        message: 'Agent ID is required (`agent`).',
      });
    } else if (!/^(?:agt|agent)_[a-z0-9_-]{4,}$/i.test(resolvedAgent)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['agent'],
        message: 'Agent ID must match `agt_<id>` or `agent_<id>`.',
      });
    }

    const resolvedTool = val.tool ?? val.vendor;
    if (!resolvedTool) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['tool'],
        message: 'Vendor / tool identifier is required (`tool` or `vendor`).',
      });
    }
  })
  .transform((val) => ({
    agent: (val.agent ?? val.agentId) as string,
    tool: (val.tool ?? val.vendor) as string,
    amount: val.amount,
    currency: val.currency,
    purpose: val.purpose,
    idempotencyKey: val.idempotencyKey,
  }));

export const McpAuthorizeResult = z.object({
  decision: z.enum(['allow', 'allowed-by-policy']),
  authorization: z
    .string()
    .regex(/^az_[0-9a-f]{32}$/, 'authorization token must match `az_<32 hex chars>`'),
  expiresAt: z.string().min(1),
  remainingUnits: z.number().int().nonnegative(),
});

/**
 * `settle` method params matching `/docs/quickstart` and `/docs/reference`:
 *   { authorization: "az_..." }
 * Optionally accepts `vendor`/`tool` and `amount` to enforce strict match
 * against the persisted authorization record.
 */
export const McpSettleParams = z
  .object({
    authorization: z.string().trim().min(1, 'Authorization token is required (`authorization`).'),
    tool: z.string().trim().min(1).max(120).optional(),
    vendor: z.string().trim().min(1).max(120).optional(),
    amount: z.number().int().positive().optional(),
  })
  .transform((val) => ({
    authorization: val.authorization,
    vendor: val.tool ?? val.vendor,
    amountUnits: val.amount,
  }));

/** `settle` result matching `/docs/quickstart` and `/docs/reference`. */
export const McpSettleResult = z.object({
  settlement: z.string().regex(/^st_[0-9a-f]{32}$/, 'settlement id must match `st_<32 hex chars>`'),
  signature: z.string().nullable(),
  logEntry: z.string().regex(/^0x[0-9a-f]{64}$/, 'logEntry must match `0x<64 hex chars>`'),
  settledAt: z.string().min(1),
  amountUnits: z.number().int().positive(),
  tool: z.string().min(1),
  providerPaymentId: z.string().optional(),
  providerStatus: z.enum(['confirmed', 'pending', 'failed', 'refunded']).optional(),
});

export const McpRefundParams = z.object({
  settlement: z
    .string()
    .trim()
    .regex(/^st_[0-9a-f]{32}$/, 'settlement id must match `st_<32 hex chars>`'),
  reason: z.string().trim().max(240).optional(),
});

export const McpRefundResult = z.object({
  refundId: z.string().regex(/^ref_sbx_[0-9a-f]{32}$/),
  settlement: z.string().regex(/^st_[0-9a-f]{32}$/),
  status: z.literal('refunded'),
  refundedAt: z.string().min(1),
  logEntry: z.string().regex(/^0x[0-9a-f]{64}$/),
  signature: z.string().nullable(),
  amountUnits: z.number().int().positive(),
  tool: z.string().min(1),
});

export const JsonRpcSuccessResponse = z.object({
  jsonrpc: z.literal('2.0'),
  id: JsonRpcId,
  result: McpAuthorizeResult,
});

export const JsonRpcDiscoverSuccessResponse = z.object({
  jsonrpc: z.literal('2.0'),
  id: JsonRpcId,
  result: McpDiscoverResult,
});

export const JsonRpcSettleSuccessResponse = z.object({
  jsonrpc: z.literal('2.0'),
  id: JsonRpcId,
  result: McpSettleResult,
});

export const JsonRpcRefundSuccessResponse = z.object({
  jsonrpc: z.literal('2.0'),
  id: JsonRpcId,
  result: McpRefundResult,
});

export const JsonRpcErrorObject = z.object({
  code: z.number().int(),
  message: z.string().min(1),
  data: z
    .object({
      httpStatus: z.number().int(),
      decision: z.literal('deny'),
      reason: z.string().min(1),
    })
    .passthrough()
    .optional(),
});

export const JsonRpcErrorResponse = z.object({
  jsonrpc: z.literal('2.0'),
  id: JsonRpcId,
  error: JsonRpcErrorObject,
});

export type JsonRpcId = z.infer<typeof JsonRpcId>;
export type McpDiscoverResult = z.infer<typeof McpDiscoverResult>;
export type McpAuthorizeParamsInput = z.input<typeof McpAuthorizeParams>;
export type McpAuthorizeParams = z.output<typeof McpAuthorizeParams>;
export type McpAuthorizeResult = z.infer<typeof McpAuthorizeResult>;
export type McpSettleParamsInput = z.input<typeof McpSettleParams>;
export type McpSettleParams = z.output<typeof McpSettleParams>;
export type McpSettleResult = z.infer<typeof McpSettleResult>;
export type McpRefundParams = z.output<typeof McpRefundParams>;
export type McpRefundResult = z.infer<typeof McpRefundResult>;
export type JsonRpcSuccessResponse = z.infer<typeof JsonRpcSuccessResponse>;
export type JsonRpcDiscoverSuccessResponse = z.infer<typeof JsonRpcDiscoverSuccessResponse>;
export type JsonRpcSettleSuccessResponse = z.infer<typeof JsonRpcSettleSuccessResponse>;
export type JsonRpcRefundSuccessResponse = z.infer<typeof JsonRpcRefundSuccessResponse>;
export type JsonRpcErrorResponse = z.infer<typeof JsonRpcErrorResponse>;
