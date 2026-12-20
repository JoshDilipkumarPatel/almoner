//
// POST /api/checkout/team — runtime checkout for the /pricing Team tier.
//
// Creates a Stripe Checkout session via the installed stripe-billing module
// and returns the hosted checkout URL. The Team monthly price is decided on
// the server (NOT from the request body); the operator sets the actual USD
// amount in `/the deployment configuration` under `module_overrides.stripe-billing`
// so a real `price_*` id is wired up before publish.
//
// Lives under /api (no auth — visitor-click is pre-account-creation; Stripe
// collects the buyer's email at checkout).

import 'server-only';
import { NextResponse } from 'next/server';
import { TeamCheckoutResult } from '@/lib/contracts/team-checkout';
import { env } from '@/lib/env';
import {
  createCheckoutSession,
  StripeBillingConfigurationError,
  StripeBillingNotEnabledError,
  StripeBillingOnboardingError,
} from '@/lib/stripe-billing/client';

export const dynamic = 'force-dynamic';

// Server-side Team monthly price. Operator confirms before publish — replace
// the placeholders in /the deployment configuration and update this when wired.
const TEAM_MONTHLY_USD = 49;

function resolveOrigin(req: Request): string {
  const origin = req.headers.get('origin');
  if (origin) return origin.replace(/\/+$/, '');
  const host = req.headers.get('x-forwarded-host') ?? req.headers.get('host');
  if (host) {
    const proto = req.headers.get('x-forwarded-proto') ?? 'https';
    return `${proto}://${host}`;
  }
  return env.NEXT_PUBLIC_APP_URL.replace(/\/+$/, '');
}

export async function POST(req: Request) {
  const origin = resolveOrigin(req);
  // Stripe substitutes {CHECKOUT_SESSION_ID}; the success page passes it to
  // /api/stripe-billing/verify for polling.
  const successUrl = `${origin}/thanks?session_id={CHECKOUT_SESSION_ID}`;
  const cancelUrl = `${origin}/pricing`;

  try {
    const session = await createCheckoutSession({
      amountUsd: TEAM_MONTHLY_USD,
      name: 'Team',
      // Subscriptions: per-month billing. Switch to a one-time charge by
      // dropping `recurring` if Team caps a single deposit + quota.
      recurring: { interval: 'month' },
      successUrl,
      cancelUrl,
      allowPromotionCodes: true,
    });
    return NextResponse.json(TeamCheckoutResult.parse({ url: session.url }), { status: 201 });
  } catch (err) {
    if (err instanceof StripeBillingNotEnabledError) {
      return NextResponse.json({ error: 'payments_not_enabled' }, { status: 503 });
    }
    if (err instanceof StripeBillingOnboardingError) {
      return NextResponse.json({ error: err.code }, { status: 503 });
    }
    if (err instanceof StripeBillingConfigurationError) {
      return NextResponse.json({ error: 'stripe_billing_not_configured' }, { status: 503 });
    }
    return NextResponse.json({ error: 'Failed to start checkout' }, { status: 500 });
  }
}
