// navigation tiles only. The matrix body is fetched as JSON through
// `<CompareIsland/>` (which calls `/api/compare-brief`); nothing app-data
// is read inline. TIED cards below remain navigation tiles (pure `<Link>`),
// not data, and stay in-page so they're rendered even while the island is
// loading.

import { ArrowRight } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { CompareIsland } from '@/components/custom/compare/compare-island';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';
import { Separator } from '@/components/ui/separator';
import { OG_CARD_PATH } from '@/lib/brand';
import { siteName } from '@/lib/site';

const PAGE_DESCRIPTION =
  `${siteName} compared side-by-side with the six new agent-payment entrants from the recent ` +
  `research brief — Stripe Agentic Commerce Suite, Coinbase x402, Skyfire, Nevermined, ` +
  `and two reserved slots — on the wallet × spending-control wedge.`;

export const metadata: Metadata = {
  title: 'Compare',
  description: PAGE_DESCRIPTION,
  openGraph: {
    title: `Compare · ${siteName}`,
    description: PAGE_DESCRIPTION,
    images: [{ url: OG_CARD_PATH, width: 1200, height: 630, alt: siteName }],
  },
  twitter: {
    card: 'summary_large_image',
    title: `Compare · ${siteName}`,
    description: PAGE_DESCRIPTION,
    images: [OG_CARD_PATH],
  },
  alternates: { canonical: '/compare' },
};

const TIED: ReadonlyArray<{ title: string; href: string; body: string; badge: string }> = [
  {
    title: 'Pricing',
    href: '/pricing',
    body: 'Caps, not per-seat — three tiers sized by the weekly volume and agent count they cover.',
    badge: 'Tiers',
  },
  {
    title: 'Sim',
    href: '/sim',
    body: 'Try out a recommended policy block before you wire it into a real agent.',
    badge: 'Try it',
  },
  {
    title: 'FAQ',
    href: '/faq',
    body: 'The five objections a platform team hits first — liability, audit, overrides, refund flow.',
    badge: 'Objections',
  },
  {
    title: 'Docs',
    href: '/docs',
    body: 'What an agent receives on connect: identity, cap, tool allowances, vendor list.',
    badge: 'Primitives',
  },
];

export default function ComparePage() {
  return (
    <main className="container-page mx-auto max-w-5xl px-6 py-16">
      {/* === HERO =========================================================== */}
      <header className="flex flex-col gap-5">
        <span className="text-eyebrow">Compare</span>
        <h1 className="text-h1 font-display tracking-tight text-foreground">
          Wallet × spending control, not just wallet.
        </h1>
        <p className="text-body-lg max-w-3xl text-muted-foreground">
          The recent agent-commerce research brief documented six new entrants moving into the
          wallet-with-rules slot {siteName} occupies. The matrix below reads where each one lands on
          the wedge — the wallet, the cap, the allow-list, the signed log, and the MCP round trip —
          and where each one breaks.
        </p>
        <div className="flex flex-wrap items-center gap-2 pt-1">
          <Badge variant="outline" className="text-foreground">
            Entrants covered
          </Badge>
          <span className="text-small text-muted-foreground">
            Stripe Agentic Commerce Suite · Coinbase x402 · Skyfire · Nevermined ·{' '}
            <span className="text-foreground">Awaiting brief × 2</span>
          </span>
        </div>
      </header>

      <Separator className="my-10 bg-border" />

      {/* === COMPARISON BRIEF BODY (client island) ========================== */}
      <CompareIsland />

      <Separator className="my-12 bg-border" />

      {/* === TIED-IN ROUTES ================================================= */}
      <section className="grid gap-4 sm:grid-cols-2">
        {TIED.map((tile) => (
          <Link
            key={tile.href}
            href={tile.href}
            className="group flex flex-col gap-4 rounded-xl border border-border bg-card p-6 text-card-foreground shadow-sm transition-shadow duration-200 ease-out-expo hover:shadow-md"
          >
            <div className="flex items-center gap-3">
              <Badge variant="outline" className="text-foreground">
                {tile.badge}
              </Badge>
              <h2 className="text-body-lg font-semibold tracking-tight text-foreground">
                {tile.title}
              </h2>
            </div>
            <Card className="border-0 bg-transparent shadow-none">
              <CardContent className="p-0">
                <p className="text-small leading-relaxed text-muted-foreground">{tile.body}</p>
                <span className="mt-3 inline-flex items-center gap-1 font-medium text-foreground underline-offset-4 group-hover:underline">
                  Open {tile.title.toLowerCase()}
                  <ArrowRight className="size-3.5" aria-hidden />
                </span>
              </CardContent>
            </Card>
          </Link>
        ))}
      </section>
    </main>
  );
}
