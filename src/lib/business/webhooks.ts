// SSRF-safe URL validation for real-time Almoner spend alerts.

import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { z } from 'zod';

export const WEBHOOK_EVENT_TYPES = [
  'authorization.approved',
  'authorization.denied',
  'settlement.completed',
  'refund.completed',
  'wallet.frozen',
  'stipend.allocated',
] as const;

export type WebhookEventType = (typeof WEBHOOK_EVENT_TYPES)[number];

export const WebhookEventTypeSchema = z.enum(WEBHOOK_EVENT_TYPES);

const PRIVATE_HOST_PATTERNS = [
  /^localhost$/i,
  /^127\./,
  /^10\./,
  /^192\.168\./,
  /^169\.254\./,
  /^172\.(1[6-9]|2\d|3[0-1])\./,
  /^::1$/,
  /^fc/i,
  /^fd/i,
  /^0\.0\.0\.0$/,
  /\.local$/i,
  /\.internal$/i,
];

/** Validates that a webhook destination URL is HTTPS and not a private/loopback host. */
export function isSafeWebhookUrl(rawUrl: string): boolean {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    return false;
  }
  if (parsed.protocol !== 'https:') return false;
  if (parsed.username || parsed.password) return false;
  const host = parsed.hostname.replace(/^\[|\]$/g, '');
  if (!host) return false;
  return !PRIVATE_HOST_PATTERNS.some((pattern) => pattern.test(host));
}

export const WebhookCreateSchema = z.object({
  url: z
    .string()
    .trim()
    .url('Enter a valid HTTPS webhook URL.')
    .refine(isSafeWebhookUrl, 'Webhook URL must use HTTPS and point to a public host.'),
  events: z
    .array(WebhookEventTypeSchema)
    .min(1, 'Select at least one webhook event type.')
    .max(WEBHOOK_EVENT_TYPES.length),
});

export function mintWebhookSigningKey(): string {
  return `whsec_${randomBytes(24).toString('hex')}`;
}

/** Signs `t=<timestamp>.<bodyJson>` with HMAC-SHA256 (Stripe-style `t=...,v1=...`). */
export function signWebhookPayload(
  bodyJson: string,
  signingKey: string,
  timestampSec: number = Math.floor(Date.now() / 1000),
): string {
  const digest = createHmac('sha256', signingKey)
    .update(`${timestampSec}.${bodyJson}`)
    .digest('hex');
  return `t=${timestampSec},v1=${digest}`;
}

/** Constant-time verification of an Almoner webhook signature header. */
export function verifyWebhookSignature(
  bodyJson: string,
  signatureHeader: string,
  signingKey: string,
  toleranceSec = 300,
  nowSec: number = Math.floor(Date.now() / 1000),
): boolean {
  const parts = Object.fromEntries(
    signatureHeader.split(',').map((segment) => {
      const idx = segment.indexOf('=');
      return idx === -1
        ? [segment, '']
        : [segment.slice(0, idx).trim(), segment.slice(idx + 1).trim()];
    }),
  );
  const ts = Number.parseInt(parts.t ?? '', 10);
  const sig = parts.v1 ?? '';
  if (!Number.isFinite(ts) || !sig) return false;
  if (Math.abs(nowSec - ts) > toleranceSec) return false;

  const expected = createHmac('sha256', signingKey).update(`${ts}.${bodyJson}`).digest('hex');
  const a = Buffer.from(sig, 'hex');
  const b = Buffer.from(expected, 'hex');
  if (a.length !== b.length || a.length === 0) return false;
  return timingSafeEqual(a, b);
}
