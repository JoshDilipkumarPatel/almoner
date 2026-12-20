// contrasting Almoner-by-design with the "bolt an MCP endpoint onto an
// existing invoice dashboard" pattern (Workday / Salesforce-class incumbents)
// across five evaluation axes. Pure authored copy, no app data — no
// apiFetch, no DB read.

import { ArrowRight } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';
import { Separator } from '@/components/ui/separator';
import { OG_CARD_PATH } from '@/lib/brand';
import { siteName } from '@/lib/site';

const PAGE_DESCRIPTION =
  `${siteName} vs the "bolt an MCP endpoint onto an existing billing dashboard" pattern ` +
  `(Workday, Salesforce, Coupa-class incumbents). Five axes: authorization model, settlement ` +
  `speed, audit shape, agent identity, and policy surface.`;

export const metadata: Metadata = {
  title: 'Why Almoner',
  description: PAGE_DESCRIPTION,
  openGraph: {
    title: `Why ${siteName}`,
    description: PAGE_DESCRIPTION,
    images: [{ url: OG_CARD_PATH, width: 1200, height: 630, alt: siteName }],
  },
  twitter: {
    card: 'summary_large_image',
    title: `Why ${siteName}`,
    description: PAGE_DESCRIPTION,
    images: [OG_CARD_PATH],
  },
  alternates: { canonical: '/why-almoner' },
};

const AXES = [
  {
    label: 'Authorization model',
    incumbent:
      "OAuth + RBAC bolted onto an invoice admin; perms were modelled for humans, retro-fitted to agents (workarounds like 'service users', shared secrets).",
    almoner:
      'Policy declared at connect, evaluated in the API at authorization. The model is agents-first — every call hits /authorize and gets allow/deny before any token reaches the wire.',
  },
  {
    label: 'Settlement speed',
    incumbent:
      'Native cadence of the underlying ledger — monthly invoice close, vendor-payment batch, then reconciliation against an export. By the time the spend shows up, the agent has long since moved on.',
    almoner:
      'Settle in the same API call as authorize. The signed log entry is the settlement record, not a derivative, so finance sees the charge the instant it clears.',
  },
  {
    label: 'Audit shape',
    incumbent:
      'Audit is a downstream export from the invoice system — denormalized, reconciled monthly, with parallel ledgers (procurement vs finance vs security) that have to be matched at month-end.',
    almoner:
      'One append-only, signed, tamper-evident log written on every authorize + settle. The same record is what finance, security, and the platform team read — no reconciliation, no parallel ledgers.',
  },
  {
    label: 'Agent identity',
    incumbent:
      "Identity is shared: an agent uses a human's SSO, a service principal, or a card-on-file — none identifiable as 'this agent'. A spend by agent A and a spend by agent B look the same upstream.",
    almoner:
      'Every connecting agent is issued a deterministic wallet derived from its identity. The wallet is the auditable unit, reproducible across systems, and any counterparty can verify the spender is who it claims to be.',
  },
  {
    label: 'Policy surface',
    incumbent:
      "Policy lives in the invoice system's admin UI (clause language, approval workflows). An agent's policy is a SQL-join away and drifts every time procurement updates a clause.",
    almoner:
      'Policy is code — daily / weekly / per-task caps, per-tool allowances, vendor allow-list — all written at connect and evaluated in the API. The same artifact spreads to dashboard, CLI, and MCP surface.',
  },
] as const;

export default function WhyAlmonerPage() {
  return (
    <main className="container-page mx-auto max-w-5xl px-6 py-16">
      {/* === HERO =========================================================== */}
      <header className="flex flex-col gap-5">
        <span className="text-eyebrow">Why Almoner</span>
        <h1 className="text-h1 font-display tracking-tight text-foreground">
          Agent-wallet-by-design, not an MCP verb on top of an invoice system.
        </h1>
        <p className="text-body-lg max-w-3xl text-muted-foreground">
          The Workday / Salesforce / Coupa-class incumbents are starting to ship payment endpoints
          for autonomous agents. They are doing it the same way they shipped the last decade of
          spend tooling: by bolting a new MCP verb onto an existing invoice or AP dashboard.{' '}
          {siteName} takes a different starting point.
        </p>
      </header>

      <Separator className="my-10 bg-border" />

      {/* === COMPARISON BODY ================================================ */}
      <section
        aria-label="Incumbent bolt-on vs Almoner-by-design"
        className="grid gap-4 md:grid-cols-[1fr_1fr]"
      >
        {/* COLUMN HEADERS */}
        <div className="hidden flex-col gap-3 rounded-xl border border-border bg-muted/40 p-5 md:flex">
          <Badge variant="outline" className="w-fit text-foreground">
            Incumbent bolt-on
          </Badge>
          <p className="text-small leading-relaxed text-muted-foreground">
            An MCP endpoint added on top of an invoice, AP, or expense dashboard — Workday,
            Salesforce, Coupa-class systems — whose core accounting model predates agents.
          </p>
        </div>
        <div className="hidden flex-col gap-3 rounded-xl border border-brand-300 bg-brand-50/60 p-5 md:flex dark:border-brand-700 dark:bg-brand-900/20">
          <Badge
            variant="outline"
            className="w-fit border-brand-300 text-brand-700 dark:border-brand-700 dark:text-brand-300"
          >
            Almoner-by-design
          </Badge>
          <p className="text-small leading-relaxed text-muted-foreground">
            A wallet, settlement, and policy primitive built for agents first; the model is
            agents-first by design, not an admin panel retrofitted to the work.
          </p>
        </div>

        {/* MOBILE LEGEND (visible &lt; md) */}
        <p className="text-small text-muted-foreground md:hidden">
          <span className="font-semibold text-foreground">Incumbent bolt-on →</span> an MCP endpoint
          added on top of an invoice, AP, or expense dashboard with a human-shaped core.
        </p>
        <p className="text-small text-muted-foreground md:hidden">
          <span className="font-semibold text-foreground">Almoner-by-design →</span> a wallet built
          for agents first; the model is agents-first by design.
        </p>

        {/* PER-AXIS ROWS — incumbent column =====
        ################################################################### */}
        {AXES.map((axis, i) => (
          <AxisRow key={`${axis.label}-${i}`} axis={axis} index={i + 1} />
        ))}
      </section>

      {/* Closing — implicit ordering is preserved by AXES order; visual separation
          is provided by the per-row borders + a final Separator. */}
      <Separator className="my-14 bg-border" />

      {/* === CLOSING ARGUMENT =============================================== */}
      <section className="flex flex-col gap-5">
        <span className="text-eyebrow">Closing argument</span>
        <h2 className="text-h2 font-display tracking-tight text-foreground">
          The wallet is the design axis — not the verb.
        </h2>
        <p className="text-body-lg max-w-3xl text-muted-foreground">
          Agents are the new unit of spend, and the four primitives a platform team reaches for at
          connect — payment identity, spend caps, per-tool allowances, vendor allow-list — are the
          shape of the spend surface itself. Bolting a new MCP verb onto a 1990s invoice system
          works against the geometry you actually need; a wallet built agents-first reads the same
          geometry forward.
        </p>
        <p className="text-body max-w-3xl text-muted-foreground">
          That is the wedge {siteName} occupies, and the one the {siteName} docs and quickstart walk
          end-to-end.
        </p>
      </section>

      {/* === DEPTH LINKS ===================================================== */}
      <Separator className="my-10 bg-border" />

      <section className="grid gap-4 sm:grid-cols-2">
        <Link
          href="/docs"
          className="group flex flex-col gap-3 rounded-xl border border-border bg-card p-6 shadow-sm transition-shadow duration-200 ease-out-expo hover:shadow-md"
        >
          <div className="flex items-center gap-3">
            <Badge variant="outline" className="text-foreground">
              Docs
            </Badge>
            <h2 className="text-body-lg font-semibold tracking-tight text-foreground">
              The four primitives
            </h2>
          </div>
          <Card className="border-0 bg-transparent shadow-none">
            <CardContent className="p-0">
              <p className="text-small leading-relaxed text-muted-foreground">
                What an agent receives on connect: deterministic payment identity, spend caps,
                per-tool allowances, and a vendor allow-list — the geometry one column above.
              </p>
              <span className="mt-3 inline-flex items-center gap-1 font-medium text-foreground underline-offset-4 group-hover:underline">
                Open docs
                <ArrowRight className="size-3.5" aria-hidden />
              </span>
            </CardContent>
          </Card>
        </Link>

        <Link
          href="/faq"
          className="group flex flex-col gap-3 rounded-xl border border-border bg-card p-6 shadow-sm transition-shadow duration-200 ease-out-expo hover:shadow-md"
        >
          <div className="flex items-center gap-3">
            <Badge variant="outline" className="text-foreground">
              FAQ
            </Badge>
            <h2 className="text-body-lg font-semibold tracking-tight text-foreground">
              The five objections before procurement opens
            </h2>
          </div>
          <Card className="border-0 bg-transparent shadow-none">
            <CardContent className="p-0">
              <p className="text-small leading-relaxed text-muted-foreground">
                Liability, who issues the wallet, audit-trail completeness, refund flow, and how a
                human overrides — answered against the same primitives.
              </p>
              <span className="mt-3 inline-flex items-center gap-1 font-medium text-foreground underline-offset-4 group-hover:underline">
                Open FAQ
                <ArrowRight className="size-3.5" aria-hidden />
              </span>
            </CardContent>
          </Card>
        </Link>
      </section>
    </main>
  );
}

/** Render one axis row with incumbent on the left (md col 1) and Almoner on
 *  the right (md col 2). Each axis is a `<dl>` mini-table inside its column. */
function AxisRow({ axis, index }: { axis: (typeof AXES)[number]; index: number }) {
  return (
    <>
      <article
        // incumbent
        className="flex flex-col gap-3 rounded-xl border border-border bg-card p-5 shadow-sm transition-shadow duration-200 ease-out-expo hover:shadow-md"
      >
        <header className="flex items-center gap-3">
          <span className="font-mono text-caption tabular-nums text-brand-700 dark:text-brand-300">
            {index.toString().padStart(2, '0')}
          </span>
          <h3 className="text-body-lg font-display font-semibold tracking-tight text-foreground">
            {axis.label}
          </h3>
        </header>
        <dl className="flex flex-col gap-1.5">
          <dt className="text-small font-semibold uppercase tracking-[0.08em] text-muted-foreground">
            Incumbent bolt-on
          </dt>
          <dd className="text-body leading-relaxed text-muted-foreground">{axis.incumbent}</dd>
        </dl>
      </article>
      <article
        // almoner
        className="flex flex-col gap-3 rounded-xl border border-brand-300 bg-card p-5 shadow-sm transition-shadow duration-200 ease-out-expo hover:shadow-md dark:border-brand-700"
      >
        <header className="flex items-center gap-3">
          <span className="font-mono text-caption tabular-nums text-brand-700 dark:text-brand-300">
            {index.toString().padStart(2, '0')}
          </span>
          <h3 className="text-body-lg font-display font-semibold tracking-tight text-foreground">
            {axis.label}
          </h3>
        </header>
        <dl className="flex flex-col gap-1.5">
          <dt className="text-small font-semibold uppercase tracking-[0.08em] text-brand-700 dark:text-brand-300">
            Almoner-by-design
          </dt>
          <dd className="text-body leading-relaxed text-muted-foreground">{axis.almoner}</dd>
        </dl>
      </article>
    </>
  );
}
