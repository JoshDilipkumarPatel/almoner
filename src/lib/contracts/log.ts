import { z } from 'zod';

const AgentId = z
  .string()
  .regex(/^agt_[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/, 'Select an issued agent ID.');
const Sequence = z.number().int().positive().max(2_147_483_647);
export const LogKind = z.enum(['authorized', 'denied', 'settled', 'refunded', 'expired', 'policy']);

export const LogLookup = z
  .object({
    agentId: AgentId,
    before: z
      .union([
        Sequence,
        z
          .string()
          .regex(/^[1-9]\d*$/)
          .transform(Number)
          .pipe(Sequence),
      ])
      .optional(),
    kind: LogKind.optional(),
    from: z.string().date().optional(),
  })
  .strict();

// Allowlist the fields an owner can export. Never serialize authorization tokens or API keys.
export const LogEntry = z.object({
  id: z.string(),
  sequence: Sequence,
  createdAt: z.string().datetime(),
  kind: LogKind,
  tool: z.string(),
  purpose: z.string().nullable(),
  reason: z.string().nullable(),
  amountUnits: z.number().int().nonnegative(),
  authorizationId: z.string().nullable(),
  settlementId: z.string().nullable(),
  policy: z.record(z.unknown()),
  previousHash: z.string().nullable(),
  hash: z.string(),
  signature: z.string().nullable(),
  entryValid: z.boolean(),
  linkValid: z.boolean(),
});

export const LogList = z.object({
  agentId: AgentId,
  entries: z.array(LogEntry),
  nextBefore: Sequence.nullable(),
});

export type LogEntry = z.infer<typeof LogEntry>;
export type LogList = z.infer<typeof LogList>;
