import { ArrowRight } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { WaitlistCtaSection } from '@/components/custom/waitlist-cta-section';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';
import { Separator } from '@/components/ui/separator';
import { OG_CARD_PATH } from '@/lib/brand';
import { siteName } from '@/lib/site';

export const metadata: Metadata = {
  title: 'Docs',
  description: `${siteName} — what an agent receives on connect: a deterministic wallet identity, a budget, per-tool spend caps, a vendor allow-list, and a tamper-evident transaction log.`,
  openGraph: {
    title: `Docs · ${siteName}`,
    description: `${siteName} — what an agent receives on connect: a deterministic wallet identity, a budget, per-tool spend caps, a vendor allow-list, and a tamper-evident transaction log.`,
    images: [{ url: OG_CARD_PATH, width: 1200, height: 630, alt: siteName }],
  },
  twitter: {
    card: 'summary_large_image',
    title: `Docs · ${siteName}`,
    description: `${siteName} — what an agent receives on connect: a deterministic wallet identity, a budget, per-tool spend caps, a vendor allow-list, and a tamper-evident transaction log.`,
    images: [OG_CARD_PATH],
  },
  alternates: { canonical: '/docs' },
};

export default function DocsPage() {
  return (
    <main className="container-page mx-auto max-w-3xl px-6 py-16">
      {/* === HERO ============================================================ */}
      <header className="flex flex-col gap-5">
        <span className="text-eyebrow">Docs</span>
        <h1 className="text-h1 font-display tracking-tight text-foreground">
          What an agent receives on connect.
        </h1>
        <p className="text-body-lg text-muted-foreground">
          When an autonomous agent connects to {siteName} it receives five primitives: a
          deterministic wallet identity, a budget, per-tool spend caps, a vendor allow-list, and a
          tamper-evident transaction log. Together they define the perimeter inside which the agent
          spends &mdash; and the perimeter inside which the platform team keeps the liability.
        </p>
      </header>

      <Separator className="my-10 bg-border" />

      {/* === ILLUSTRATIVE BANNER ============================================= */}
      <Card className="border-brand-300 bg-brand-50/60 dark:border-brand-700 dark:bg-brand-900/20">
        <CardContent className="flex flex-col gap-3 p-5 sm:p-6">
          <Badge
            variant="outline"
            className="w-fit border-brand-300 text-brand-700 dark:border-brand-700 dark:text-brand-300"
          >
            Illustrative shape
          </Badge>
          <p className="text-body text-muted-foreground">
            The snippets below show the request / response a connected agent sees at each step. They
            are illustrations of the geometry of each primitive, not a typed API reference or a
            specification. For the canonical three-call round trip and the formal request / response
            contract, see the{' '}
            <Link
              href="/docs/quickstart"
              className="font-medium text-foreground underline-offset-4 hover:underline"
            >
              quickstart
            </Link>{' '}
            and the{' '}
            <Link
              href="/docs/reference"
              className="font-medium text-foreground underline-offset-4 hover:underline"
            >
              reference
            </Link>
            .
          </p>
        </CardContent>
      </Card>

      <Separator className="my-12 bg-border" />

      {/* === 01 — BUDGET ====================================================== */}
      <section id="budget" className="flex flex-col gap-5">
        <div className="flex items-center gap-3">
          <span className="font-mono text-caption tabular-nums text-brand-700 dark:text-brand-300">
            01
          </span>
          <span aria-hidden className="h-px flex-1 bg-border" />
        </div>
        <h2 className="text-h2 font-display tracking-tight text-foreground">Budget.</h2>
        <p className="text-body text-muted-foreground">
          A budget attaches to the identity at connect. It can be expressed as a total, a daily cap,
          a weekly cap, or a per-task allowance &mdash; written in code, evaluated in the API at the
          moment of authorization. The same cap decrements on every successful charge and bounces
          spend the instant it would breach.
        </p>

        <Card className="bg-muted/40">
          <CardContent className="flex flex-col gap-3 p-5 sm:p-6">
            <div className="flex items-center justify-between gap-3">
              <span className="font-mono text-caption text-brand-700 dark:text-brand-300">
                GET /api/budget
              </span>
              <Badge variant="outline" className="text-foreground">
                Illustrative
              </Badge>
            </div>
            <CodeBlock>
              <CodeLine>
                <Accent>GET</Accent> /api/budget
              </CodeLine>
              <CodeLine>{'{'}</CodeLine>
              <CodeLine indent={2}>{'"cap":       { "daily": 2000, "total": 10000 },'}</CodeLine>
              <CodeLine indent={2}>{'"remaining": 1580,'}</CodeLine>
              <CodeLine indent={2}>{'"policy":    { … }'}</CodeLine>
              <CodeLine>{'}'}</CodeLine>
            </CodeBlock>
          </CardContent>
        </Card>
      </section>

      <Separator className="my-12 bg-border" />

      {/* === 02 — SPEND CAPS ================================================= */}
      <section id="caps" className="flex flex-col gap-5">
        <div className="flex items-center gap-3">
          <span className="font-mono text-caption tabular-nums text-brand-700 dark:text-brand-300">
            02
          </span>
          <span aria-hidden className="h-px flex-1 bg-border" />
        </div>
        <h2 className="text-h2 font-display tracking-tight text-foreground">Spend caps.</h2>
        <p className="text-body text-muted-foreground">
          Caps are not advisory. The agent submits the would-be charge and the API decides{' '}
          <code className="font-mono text-foreground">allow</code>,{' '}
          <code className="font-mono text-foreground">deny</code>, or{' '}
          <code className="font-mono text-foreground">allowed-by-policy</code> in one round trip. On
          deny the agent receives no token, the spend never settles, and the cap stays intact for
          the next legitimate attempt.
        </p>

        <Card className="bg-muted/40">
          <CardContent className="flex flex-col gap-3 p-5 sm:p-6">
            <div className="flex items-center justify-between gap-3">
              <span className="font-mono text-caption text-brand-700 dark:text-brand-300">
                POST /api/authorize
              </span>
              <Badge variant="outline" className="text-foreground">
                Illustrative
              </Badge>
            </div>
            <CodeBlock>
              <CodeLine>POST /api/authorize</CodeLine>
              <CodeLine>
                <Accent>402</Accent> Payment Required
              </CodeLine>
              <CodeLine>{'{'}</CodeLine>
              <CodeLine indent={2}>{'"decision": "deny",'}</CodeLine>
              <CodeLine indent={2}>{'"reason":   "cap_exceeded"'}</CodeLine>
              <CodeLine>{'}'}</CodeLine>
            </CodeBlock>
          </CardContent>
        </Card>
      </section>

      <Separator className="my-12 bg-border" />

      {/* === 03 — VENDOR ALLOW-LIST ========================================== */}
      <section id="allow-list" className="flex flex-col gap-5">
        <div className="flex items-center gap-3">
          <span className="font-mono text-caption tabular-nums text-brand-700 dark:text-brand-300">
            03
          </span>
          <span aria-hidden className="h-px flex-1 bg-border" />
        </div>
        <h2 className="text-h2 font-display tracking-tight text-foreground">Vendor allow-list.</h2>
        <p className="text-body text-muted-foreground">
          Counterparties can be restricted. Any charge to a vendor outside the curated list is
          denied at authorization &mdash; even if the amount clears the cap. The agent acts
          autonomously within the policy and reaches no further.
        </p>

        <Card className="bg-muted/40">
          <CardContent className="flex flex-col gap-3 p-5 sm:p-6">
            <div className="flex items-center justify-between gap-3">
              <span className="font-mono text-caption text-brand-700 dark:text-brand-300">
                POST /api/authorize
              </span>
              <Badge variant="outline" className="text-foreground">
                Illustrative
              </Badge>
            </div>
            <CodeBlock>
              <CodeLine>POST /api/authorize</CodeLine>
              <CodeLine>
                <Accent>409</Accent> Conflict
              </CodeLine>
              <CodeLine>{'{'}</CodeLine>
              <CodeLine indent={2}>{'"decision": "deny",'}</CodeLine>
              <CodeLine indent={2}>{'"reason":   "vendor_not_on_allow_list"'}</CodeLine>
              <CodeLine>{'}'}</CodeLine>
            </CodeBlock>
          </CardContent>
        </Card>
      </section>

      <Separator className="my-12 bg-border" />

      {/* === 04 — TRANSACTION LOG ============================================ */}
      <section id="log" className="flex flex-col gap-5">
        <div className="flex items-center gap-3">
          <span className="font-mono text-caption tabular-nums text-brand-700 dark:text-brand-300">
            04
          </span>
          <span aria-hidden className="h-px flex-1 bg-border" />
        </div>
        <h2 className="text-h2 font-display tracking-tight text-foreground">
          Tamper-evident transaction log.
        </h2>
        <p className="text-body text-muted-foreground">
          On settlement the same authorization writes a signed, append-only entry to the
          tamper-evident log &mdash; finance, security, and your audit pipeline read from that one
          ledger, not a monthly export. Every entry is chained (hash, prevHash, signature) so a
          tampering attempt is detectable on the next read.
        </p>

        <Card className="bg-muted/40">
          <CardContent className="flex flex-col gap-3 p-5 sm:p-6">
            <div className="flex items-center justify-between gap-3">
              <span className="font-mono text-caption text-brand-700 dark:text-brand-300">
                GET /api/log
              </span>
              <Badge variant="outline" className="text-foreground">
                Illustrative
              </Badge>
            </div>
            <CodeBlock>
              <CodeLine>
                <Accent>GET</Accent> /api/log?from=2026-08-17
              </CodeLine>
              <CodeLine>{'{'}</CodeLine>
              <CodeLine indent={2}>{'"hash":      "0xa3f1…",'}</CodeLine>
              <CodeLine indent={2}>{'"prevHash":  "0x9c12…",'}</CodeLine>
              <CodeLine indent={2}>{'"signature": "ed25519:3f…"'}</CodeLine>
              <CodeLine>{'}'}</CodeLine>
            </CodeBlock>
          </CardContent>
        </Card>
      </section>

      <Separator className="my-12 bg-border" />

      {/* === CLOSING BRIDGE ================================================= */}
      <section aria-label="Continue from /docs" className="grid gap-3 sm:grid-cols-3">
        <Link
          href="/docs/quickstart"
          className="group flex flex-col gap-3 rounded-xl border border-border bg-card p-6 shadow-sm transition-shadow duration-200 ease-out-expo hover:shadow-md"
        >
          <Badge variant="outline" className="w-fit text-foreground">
            Next
          </Badge>
          <p className="text-body text-muted-foreground">
            See those primitives in motion over a single MCP round trip in the{' '}
            <span className="inline-flex items-center gap-1 font-medium text-foreground underline-offset-4 group-hover:underline">
              quickstart
              <ArrowRight className="size-3.5" aria-hidden />
            </span>
            .
          </p>
        </Link>
        <Link
          href="/docs/reference"
          className="group flex flex-col gap-3 rounded-xl border border-border bg-card p-6 shadow-sm transition-shadow duration-200 ease-out-expo hover:shadow-md"
        >
          <Badge variant="outline" className="w-fit text-foreground">
            Reference
          </Badge>
          <p className="text-body text-muted-foreground">
            The three endpoints an MCP round trip hits — auth, authorize, settle — their
            request/response shape, side-effects, and{' '}
            <span className="inline-flex items-center gap-1 font-medium text-foreground underline-offset-4 group-hover:underline">
              error codes
              <ArrowRight className="size-3.5" aria-hidden />
            </span>
            .
          </p>
        </Link>
        <Link
          href="/faq"
          className="group flex flex-col gap-3 rounded-xl border border-border bg-card p-6 shadow-sm transition-shadow duration-200 ease-out-expo hover:shadow-md"
        >
          <Badge variant="outline" className="w-fit text-foreground">
            FAQ
          </Badge>
          <p className="text-body text-muted-foreground">
            The five objections every platform team hits first &mdash; liability, who issues the
            wallet, audit trail, refunds, and human override{' '}
            <span className="inline-flex items-center gap-1 font-medium text-foreground underline-offset-4 group-hover:underline">
              answered
              <ArrowRight className="size-3.5" aria-hidden />
            </span>
            .
          </p>
        </Link>
      </section>

      <Separator className="my-12 bg-border" />

      {/* === WAITLIST CTA — IN-PAGE FOOTER ================================== */}
      <section
        id="waitlist"
        aria-label="Join the early-access list"
        className="flex flex-col items-center gap-6 text-center"
      >
        <span className="text-eyebrow">Early access</span>
        <h2 className="text-h2 font-display tracking-tight text-foreground">
          Read the primitives. Run them.
        </h2>
        <p className="max-w-xl text-body-lg text-muted-foreground">
          We&rsquo;re onboarding a small first cohort of platform teams. Drop your work email and
          we&rsquo;ll get back within a working day with sandbox keys and a 30-minute mapping
          session.
        </p>
        <div className="w-full max-w-md">
          <WaitlistCtaSection />
        </div>
      </section>
    </main>
  );
}

/* ---------- in-file presentation components ---------- */

function CodeBlock({ children }: { children: React.ReactNode }) {
  return (
    <div className="rounded-lg border border-border bg-background/60 p-4 overflow-x-auto">
      <pre className="m-0 font-mono text-small leading-relaxed text-foreground">{children}</pre>
    </div>
  );
}

function CodeLine({ children, indent = 0 }: { children: React.ReactNode; indent?: number }) {
  return (
    <span
      className="block whitespace-pre"
      style={indent ? { paddingLeft: `${indent}px` } : undefined}
    >
      {children}
    </span>
  );
}

function Accent({ children }: { children: React.ReactNode }) {
  return <span className="text-brand-700 dark:text-brand-300">{children}</span>;
}
