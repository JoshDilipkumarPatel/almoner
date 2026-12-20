// Paid checkout is intentionally disabled during early access.
import 'server-only';
import type {
  CheckoutSessionResult,
  CheckoutVerificationResult,
  CreateCheckoutSessionInput,
  PaymentEventsResult,
  SubscriptionStatusResult,
} from '@/lib/stripe-billing/schema';
export class StripeBillingConfigurationError extends Error {}
export class StripeBillingNotEnabledError extends Error {
  constructor() {
    super('Paid checkout is not available during early access.');
  }
}
export class StripeBillingOnboardingError extends Error {
  constructor(readonly code: 'stripe_not_configured' | 'stripe_not_onboarded') {
    super('Billing is not configured.');
  }
}
export interface VerifyCheckoutSessionInput {
  sessionId: string;
}
export interface GetSubscriptionStatusInput {
  email: string;
}
export interface ListPaymentEventsInput {
  sinceCursor?: number;
  limit?: number;
}
export async function verifyCheckoutSession(
  _input: VerifyCheckoutSessionInput,
): Promise<CheckoutVerificationResult> {
  throw new StripeBillingNotEnabledError();
}
export async function getSubscriptionStatus(
  _input: GetSubscriptionStatusInput,
): Promise<SubscriptionStatusResult> {
  throw new StripeBillingNotEnabledError();
}
export async function createCheckoutSession(
  _input: CreateCheckoutSessionInput,
): Promise<CheckoutSessionResult> {
  throw new StripeBillingNotEnabledError();
}
export async function listPaymentEvents(
  _input: ListPaymentEventsInput,
): Promise<PaymentEventsResult> {
  throw new StripeBillingNotEnabledError();
}
