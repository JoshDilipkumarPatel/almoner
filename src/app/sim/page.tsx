// `metadata`; the form itself is a `'use client'` island so scoring stays
// in-browser and deterministic. Per the data-plane rule, no server-side
// data fetch happens here.

import { ArrowRight } from 'lucide-react';
import type { Metadata } from 'next';
import { SimForm } from '@/components/custom/sim/sim-form';
import { Button } from '@/components/ui/button';
import { Separator } from '@/components/ui/separator';
import { siteName } from '@/lib/site';

export const metadata: Metadata = {
  title: 'Sim',
  description: `${siteName} budget simulator — paste your agent's workload, choose a spend profile, and get recommended per-agent monthly cap, per-tool allowance, and audit-log retention window. Deterministic, client-side, no account.`,
  alternates: { canonical: '/sim' },
};

export default function SimPage() {
  return (
    <main className="relative">
      {/* === HERO ============================================================ */}
      <section className="section-lg relative overflow-hidden border-b border-border">
        <div className="pointer-events-none absolute inset-0 -z-10 bg-[radial-gradient(ellipse_at_top,hsl(48_70%_92%/0.55),transparent_60%)] dark:bg-[radial-gradient(ellipse_at_top,hsl(48_45%_18%/0.65),transparent_60%)]" />

        <div className="container-page mx-auto flex max-w-4xl flex-col gap-7 text-center">
          <span className="text-eyebrow mx-auto inline-flex w-fit items-center gap-2">
            <span
              aria-hidden
              className="size-1.5 rounded-full bg-primary motion-safe:animate-pulse"
            />
            Simulator
          </span>
          <h1 className="text-display font-display tracking-tight text-foreground">
            Paste the workload.
            <br />
            See the policy block.
          </h1>
          <p className="mx-auto max-w-2xl text-body-lg text-muted-foreground">
            Two inputs — how many agents, and whether the spend is steady or burst — and {siteName}{' '}
            returns a recommended per-agent monthly cap, a per-tool allowance, and an audit-log
            retention window. Same inputs, same caps, every visitor.
          </p>
        </div>
      </section>

      {/* === SIMULATOR ====================================================== */}
      <section className="section">
        <div className="container-page mx-auto flex max-w-4xl flex-col gap-8">
          <SimForm />
        </div>
      </section>

      <Separator className="bg-border" />

      {/* === CLOSING CTA =================================================== */}
      <section className="section">
        <div className="container-page mx-auto flex max-w-3xl flex-col items-center gap-5 text-center">
          <span className="text-eyebrow">Tune to your risk tolerance</span>
          <p className="text-body-lg text-muted-foreground">
            The simulator renders the published tiers&rsquo; recommended caps. Drop your work email
            and we&rsquo;ll get back within a working day.
          </p>
          <Button asChild size="lg">
            <a href="/#waitlist" aria-label={`Join the ${siteName} early-access list from /sim`}>
              Join the waitlist
              <ArrowRight className="size-4" aria-hidden />
            </a>
          </Button>
        </div>
      </section>
    </main>
  );
}
