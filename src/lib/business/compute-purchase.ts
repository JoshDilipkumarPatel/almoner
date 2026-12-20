import 'server-only';
import { createHmac, randomUUID, timingSafeEqual } from 'node:crypto';
import { z } from 'zod';

export const COMPUTE_VENDOR = 'sandbox.compute';
const RATE_UNITS = 10;
const QUOTE_MS = 120_000;
const seconds = z.number().int().min(1).max(3600);
export const ComputeQuoteParams = z.object({ maxSeconds: seconds }).strict();
export const ComputeReserveParams = z.object({ quote: z.string().max(1024).min(1) }).strict();
export const ComputeSettleParams = z
  .object({ authorization: z.string().regex(/^az_[0-9a-f]{32}$/), usedSeconds: seconds })
  .strict();

const termsSchema = z.object({
  quoteId: z.string().uuid(),
  maxSeconds: seconds,
  rateUnits: z.number().int().min(1).max(RATE_UNITS),
  expiresMs: z.number().int().positive(),
});
type Terms = z.infer<typeof termsSchema>;
type Scope = { userId: string; agentId: string };

function mac(payload: string, scope: Scope) {
  const key = process.env.BETTER_AUTH_SECRET;
  if (!key) throw new Error('Quote signing is not configured');
  return createHmac('sha256', key)
    .update(
      JSON.stringify(['almoner:sandbox-compute-quote:v1', scope.userId, scope.agentId, payload]),
    )
    .digest();
}

export function issueQuote(scope: Scope, maxSeconds: number, now: Date) {
  const terms: Terms = {
    quoteId: randomUUID(),
    maxSeconds,
    rateUnits: RATE_UNITS,
    expiresMs: now.getTime() + QUOTE_MS,
  };
  const payload = Buffer.from(JSON.stringify(terms)).toString('base64url');
  return {
    quote: [payload, mac(payload, scope).toString('base64url')].join('.'),
    quoteId: terms.quoteId,
    provider: COMPUTE_VENDOR,
    sandbox: true,
    maxSeconds,
    rateUnits: RATE_UNITS,
    maxChargeUnits: maxSeconds * RATE_UNITS,
    expiresAt: new Date(terms.expiresMs).toISOString(),
  };
}

export function readQuote(quote: string, scope: Scope): Terms | null {
  const match = /^([A-Za-z0-9_-]+)\.([A-Za-z0-9_-]{43})$/.exec(quote);
  const payload = match?.[1];
  const signature = match?.[2];
  if (!payload || !signature) return null;
  const provided = Buffer.from(signature, 'base64url');
  const expected = mac(payload, scope);
  if (provided.length !== expected.length || !timingSafeEqual(provided, expected)) return null;
  try {
    return termsSchema.parse(JSON.parse(Buffer.from(payload, 'base64url').toString()));
  } catch {
    return null;
  }
}

export function readReservationTerms(purpose: string | null): Terms | null {
  if (!purpose) return null;
  try {
    const parsed = termsSchema.safeParse(JSON.parse(purpose));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}
