// The visitor lands here after Stripe redirects from a successful checkout;
// the URL carries `?session_id={CHECKOUT_SESSION_ID}` so any follow-on
// fulfillment (subscription status, receipt) can key on it. The static copy
// is enough to satisfy "land them on a thanks page"; the polling-island
// enhancement documented in the stripe-payments skill doc can be layered on
// top of this without breaking the redirect flow.

import { ArrowRight, CheckCircle2, CreditCard } from 'lucide-react';
import type { Metadata } from 'next';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Separator } from '@/components/ui/separator';
import { OG_CARD_PATH } from '@/lib/brand';
import { siteName } from '@/lib/site';

export const metadata: Metadata = {
  title: `Thanks · ${siteName}`,
  description: `Your Team checkout for ${siteName} is underway. We confirm the subscription as soon as Stripe writes the record back.`,
  openGraph: {
    title: `Thanks · ${siteName}`,
    description: `Your Team checkout for ${siteName} is underway. We confirm the subscription as soon as Stripe writes the record back.`,
    images: [{ url: OG_CARD_PATH, width: 1200, height: 630, alt: siteName }],
  },
  twitter: {
    card: 'summary_large_image',
    title: `Thanks · ${siteName}`,
    description: `Your Team checkout for ${siteName} is underway. We confirm the subscription as soon as Stripe writes the record back.`,
    images: [OG_CARD_PATH],
  },
  alternates: { canonical: '/thanks' },
  robots: { index: false, follow: true },
};

export default function ThanksPage() {
  return (
    <main className="container-page mx-auto flex max-w-3xl flex-col gap-10 px-6 py-16">
      {/* === HERO ============================================================ */}
      <header className="flex flex-col items-center gap-4 text-center">
        <span
          aria-hidden
          className="inline-flex size-12 items-center justify-center rounded-full bg-brand-100 text-brand-700 dark:bg-brand-800 dark:text-brand-200"
        >
          <CheckCircle2 className="size-6" />
        </span>
        <span className="text-eyebrow">Thanks — Team checkout in flight</span>
        <h1 className="text-display font-display tracking-tight text-foreground">
          Redirecting to Stripe… we&apos;ll meet you back here.
        </h1>
        <p className="max-w-2xl text-body-lg text-muted-foreground">
          Stripe is processing your Team subscription. We confirm the seat and write the onboarding
          note from <span className="font-mono text-foreground"></span> as soon as the record lands
          (typically within a few seconds).
        </p>
      </header>

      <Separator className="bg-border" />

      {/* === WHAT HAPPENS NEXT =============================================== */}
      <Card className="overflow-hidden border-brand-300 bg-card shadow-sm dark:border-brand-700">
        <CardContent className="space-y-6 p-6 sm:p-8">
          <div className="flex flex-col gap-2">
            <Badge variant="outline" className="w-fit text-foreground">
              What happens next
            </Badge>
            <h2 className="text-h3 font-display tracking-tight text-foreground">
              Three short steps before your team is onboarded.
            </h2>
          </div>

          <ol className="flex flex-col gap-5">
            <li className="grid grid-cols-[auto_1fr] items-start gap-4">
              <span
                aria-hidden
                className="inline-flex size-9 items-center justify-center rounded-md border border-border bg-muted/40 text-brand-700 dark:text-brand-300"
              >
                <CreditCard className="size-4" />
              </span>
              <div className="flex flex-col gap-1">
                <p className="text-small font-semibold uppercase tracking-[0.08em] text-muted-foreground">
                  Step 01
                </p>
                <p className="text-body-lg font-semibold tracking-tight text-foreground">
                  Stripe confirms the subscription.
                </p>
                <p className="text-small leading-relaxed text-muted-foreground">
                  Paid checkout is not available during early access.
                </p>
              </div>
            </li>
            <li className="grid grid-cols-[auto_1fr] items-start gap-4">
              <span
                aria-hidden
                className="inline-flex size-9 items-center justify-center rounded-md border border-border bg-muted/40 text-brand-700 dark:text-brand-300"
              >
                <CheckCircle2 className="size-4" />
              </span>
              <div className="flex flex-col gap-1">
                <p className="text-small font-semibold uppercase tracking-[0.08em] text-muted-foreground">
                  Step 02
                </p>
                <p className="text-body-lg font-semibold tracking-tight text-foreground">
                  We email the cohort lead.
                </p>
                <p className="text-small leading-relaxed text-muted-foreground">
                  A one-page spec sheet — agent count, monthly spend profile, vendor surface — and a
                  30-minute working session to key your policy primitives.
                </p>
              </div>
            </li>
          </ol>
        </CardContent>
      </Card>

      {/* === FOOTER LINK ===================================================== */}
      <div className="flex items-center justify-center gap-2">
        <Button asChild variant="ghost" size="sm" type="button">
          <a href="/pricing">
            Back to pricing
            <ArrowRight className="size-4" aria-hidden />
          </a>
        </Button>
      </div>
    </main>
  );
}
