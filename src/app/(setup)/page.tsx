// this route group before adding another page that resolves to /.

import { ArrowRight } from 'lucide-react';
import type { Metadata } from 'next';
import { WaitlistCtaSection } from '@/components/custom/waitlist-cta-section';
import { Button } from '@/components/ui/button';
import { OG_CARD_PATH } from '@/lib/brand';
import { siteDescription, siteName } from '@/lib/site';

// Keep this a Server Component so it can export metadata. Zero data fetches
// here — the waitlist client island handles its own POST through /api.
export const metadata: Metadata = {
  title: { absolute: siteName },
  description: siteDescription,
  openGraph: {
    title: siteName,
    description: siteDescription,
    images: [{ url: OG_CARD_PATH, width: 1200, height: 630, alt: siteName }],
  },
  twitter: {
    card: 'summary_large_image',
    title: siteName,
    description: siteDescription,
    images: [OG_CARD_PATH],
  },
  alternates: { canonical: '/' },
};

const PRIMITIVES: Array<{ title: string; copy: string }> = [
  {
    title: 'Budget',
    copy: 'Per-agent, per-tool, per-period caps baked into the wallet. The cap and the remaining allowance are part of the wallet itself.',
  },
  {
    title: 'Vendor allow-list',
    copy: 'Restrict which counterparties an agent can transact with. The agent acts autonomously within the policy and reaches no further.',
  },
  {
    title: 'Audit log',
    copy: 'Every charge appended to a tamper-evident, signed ledger that finance and security can audit end-to-end.',
  },
];

export default function SetupPlaceholder() {
  return (
    <main className="relative">
      {/* === HERO ============================================================ */}
      <section id="top" className="section-lg relative overflow-hidden border-b border-border">
        {/* faint ambient tint behind the hero — derived from brand tokens, flips in dark mode */}
        <div className="pointer-events-none absolute inset-0 -z-10 bg-[radial-gradient(ellipse_at_top,hsl(48_70%_92%/0.55),transparent_60%)] dark:bg-[radial-gradient(ellipse_at_top,hsl(48_45%_18%/0.65),transparent_60%)]" />

        <div className="container-page flex animate-in fade-in slide-in-from-bottom-2 flex-col items-start gap-7 duration-700 ease-out">
          <span className="text-eyebrow inline-flex w-fit items-center gap-2">
            <span
              aria-hidden
              className="size-1.5 rounded-full bg-primary motion-safe:animate-pulse"
            />
            Programmable financial infrastructure for autonomous agents
          </span>

          <h1 className="max-w-4xl text-display font-display tracking-tight text-foreground">
            Every autonomous agent gets a{' '}
            <span className="text-brand-600 dark:text-brand-400">wallet with rules</span>,
            <br />
            so machines can spend on behalf of people.
          </h1>

          <p className="max-w-2xl text-body-lg text-muted-foreground">
            Almoner issues every agent a deterministic wallet bounded by explicit policy — budget
            caps, a vendor allow-list, and an append-only signed log of every charge. Platform
            owners give agents the keys without inheriting unbounded liability.
          </p>

          <div className="flex flex-wrap items-center gap-3">
            <Button asChild size="lg">
              <a href="#waitlist" aria-label="Join the Almoner early-access list">
                Join the waitlist
                <ArrowRight className="size-4" aria-hidden />
              </a>
            </Button>
            <Button asChild variant="ghost" size="lg">
              <a href="/docs">Read the docs</a>
            </Button>
          </div>
        </div>
      </section>

      {/* === THREE PRIMITIVES =============================================== */}
      <section
        id="primitives"
        className="section border-b border-border bg-muted/30 dark:bg-muted/20"
      >
        <div className="container-page flex flex-col gap-12">
          <div className="flex flex-col gap-5">
            <span className="text-eyebrow">Three primitives. One wallet.</span>
            <h2 className="max-w-3xl text-h2 font-display tracking-tight text-foreground">
              The same three controls apply to every charge an agent attempts.
            </h2>
          </div>

          <ol className="grid gap-6 md:grid-cols-3">
            {PRIMITIVES.map((item, i) => (
              <li
                key={item.title}
                className="group flex flex-col gap-4 rounded-xl border border-border bg-card p-6 shadow-sm transition-shadow duration-200 ease-out-expo hover:shadow-md"
              >
                <span className="inline-flex w-fit items-center gap-2 font-mono text-caption text-brand-700 dark:text-brand-300">
                  <span
                    aria-hidden
                    className="inline-block size-1.5 rounded-full bg-primary motion-safe:animate-pulse"
                  />
                  primitive {(i + 1).toString().padStart(2, '0')}
                </span>
                <h3 className="text-body-lg font-semibold tracking-tight text-foreground">
                  {item.title}
                </h3>
                <p className="text-small leading-relaxed text-muted-foreground">{item.copy}</p>
              </li>
            ))}
          </ol>

          <p className="max-w-2xl text-body text-muted-foreground">
            An agent calls{' '}
            <code className="rounded bg-background px-1.5 py-0.5 font-mono text-small text-foreground">
              almoner.budget
            </code>
            . It returns the cap, the remaining allowance, and the policy it lives under — so the
            wallet is the single source of truth for what an agent can spend, where, and on whom.
          </p>
        </div>
      </section>

      {/* === OUTGOING LINK STRIP ============================================ */}
      <section id="learn-more" className="section border-b border-border">
        <div className="container-page flex flex-wrap items-center justify-center gap-3">
          <Button asChild variant="ghost" size="sm">
            <a href="/docs">Read the docs →</a>
          </Button>
          <Button asChild variant="ghost" size="sm">
            <a href="/pricing">Pricing →</a>
          </Button>
          <Button asChild variant="ghost" size="sm">
            <a href="/faq">FAQ →</a>
          </Button>
        </div>
      </section>

      {/* === WAITLIST CTA ==================================================== */}
      <section id="waitlist" className="section-lg">
        <div className="container-page mx-auto flex max-w-3xl flex-col items-center gap-8 text-center">
          <span className="text-eyebrow">Early access</span>
          <h2 className="text-h1 font-display tracking-tight text-foreground md:text-display">
            Let your agents spend.
            <br />
            Don&rsquo;t let them spend freely.
          </h2>
          <p className="max-w-xl text-body-lg text-muted-foreground">
            We&rsquo;re onboarding a small first cohort of platform teams. Drop your work email and
            we&rsquo;ll get back within a working day.
          </p>

          <div className="w-full max-w-md">
            <WaitlistCtaSection />
          </div>

          <p className="text-small text-muted-foreground/70">
            Direct line: <span className="font-mono text-foreground"></span>
          </p>
        </div>
      </section>
    </main>
  );
}
