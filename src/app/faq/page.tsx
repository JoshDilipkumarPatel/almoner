// <details> disclosure, no JS state necessary.

import type { Metadata } from 'next';
import Link from 'next/link';
import { ContactForm } from '@/components/custom/contact-form';
import { Separator } from '@/components/ui/separator';
import { OG_CARD_PATH } from '@/lib/brand';
import { siteName } from '@/lib/site';

export const metadata: Metadata = {
  title: 'FAQ',
  description: `${siteName} — liability, who issues the wallet, audit trail completeness, refunds, and how a human overrides an agent's spend.`,
  openGraph: {
    title: `FAQ · ${siteName}`,
    description: `${siteName} — liability, who issues the wallet, audit trail completeness, refunds, and how a human overrides an agent's spend.`,
    images: [{ url: OG_CARD_PATH, width: 1200, height: 630, alt: siteName }],
  },
  twitter: {
    card: 'summary_large_image',
    title: `FAQ · ${siteName}`,
    description: `${siteName} — liability, who issues the wallet, audit trail completeness, refunds, and how a human overrides an agent's spend.`,
    images: [OG_CARD_PATH],
  },
  alternates: { canonical: '/faq' },
};

const FAQ: Array<{ q: string; a: React.ReactNode }> = [
  {
    q: 'If something goes wrong — say the agent overspends or gets tricked — who is liable?',
    a: (
      <>
        Liability is the budget you signed off on at connect: caps, per-tool allowances, and the
        vendor allow-list together put a hard ceiling on what an agent can charge. Because
        authorization is evaluated in the API at the moment of settlement, an agent cannot spend
        beyond the ceiling — so the worst case is “the worst case you already approved”, not an
        unbounded charge. The full rule of thumb lives in{' '}
        <Link
          href="/docs"
          className="text-brand-700 underline-offset-4 hover:underline dark:text-brand-300"
        >
          /docs
        </Link>
        ; the vendor allow-list contract is in{' '}
        <Link
          href="/docs/reference"
          className="text-brand-700 underline-offset-4 hover:underline dark:text-brand-300"
        >
          /docs/reference
        </Link>
        .
      </>
    ),
  },
  {
    q: 'Who actually issues the wallet?',
    a: (
      <>
        {siteName} issues every connecting agent a deterministic wallet derived from its identity,
        so the same input reproduces the same wallet across systems. Any counterparty can verify
        end-to-end that a payment came from the agent it claims to come from — before, during, and
        after authorization. The wallet lives at the API, not on a card in someone’s pocket. The
        identity and wallet primitives are in{' '}
        <Link
          href="/docs"
          className="text-brand-700 underline-offset-4 hover:underline dark:text-brand-300"
        >
          /docs
        </Link>
        , and the cross-system verifiability contract is worked out in{' '}
        <Link
          href="/docs/reference"
          className="text-brand-700 underline-offset-4 hover:underline dark:text-brand-300"
        >
          /docs/reference
        </Link>
        .
      </>
    ),
  },
  {
    q: 'How complete is the audit trail?',
    a: (
      <>
        Every authorization decision and every settlement writes a signed, append-only entry to one
        tamper-evident transaction log that finance, security, and platform teams read downstream.
        By design there is no off-log spend: if a charge settled against an {siteName} wallet, it is
        in the log, with the policy, the counterparty, and the remaining cap at the moment it
        cleared. No nightly ETL, no parallel ledger to reconcile at month-end. The signed,
        append-only log contract lives in{' '}
        <Link
          href="/docs/reference"
          className="text-brand-700 underline-offset-4 hover:underline dark:text-brand-300"
        >
          /docs/reference
        </Link>
        .
      </>
    ),
  },
  {
    q: 'How do refunds work?',
    a: (
      <>
        A refund is an inverse settlement against the same agent identity, evaluated against the
        same policy and the same vendor list — so a refund to a counterparty outside the allow-list
        is denied at authorization, just like a charge. It writes to the same append-only log as the
        original charge, so refund and original sit in one record together. Refunds are not a
        back-channel — they are a first-class settlement with the same audit story. The
        inverse-settlement primitive is documented in{' '}
        <Link
          href="/docs/reference"
          className="text-brand-700 underline-offset-4 hover:underline dark:text-brand-300"
        >
          /docs/reference
        </Link>
        .
      </>
    ),
  },
  {
    q: "Can a human override an agent's spend?",
    a: (
      <>
        Yes, and without a manual approval step in the loop: rewrite the cap on the agent&apos;s
        identity (tighten it, freeze the wallet, or revoke a tool), and the API enforces the new
        policy on the very next call. The platform owner&apos;s surface is the same one agents use —
        typed CLI, MCP, or dashboard — so escalation is a policy change, not a phone call to
        engineering. The CLI / MCP / dashboard surfaces are listed in{' '}
        <Link
          href="/docs"
          className="text-brand-700 underline-offset-4 hover:underline dark:text-brand-300"
        >
          /docs
        </Link>
        , and a step-by-step “rewrite the cap” walkthrough is in{' '}
        <Link
          href="/docs/quickstart"
          className="text-brand-700 underline-offset-4 hover:underline dark:text-brand-300"
        >
          /docs/quickstart
        </Link>
        .
      </>
    ),
  },
];

export default function FaqPage() {
  return (
    <main className="container-page mx-auto max-w-3xl px-6 py-16">
      <header className="flex flex-col gap-5">
        <span className="text-eyebrow">FAQ</span>
        <h1 className="text-h1 font-display tracking-tight text-foreground">
          The five questions every platform team asks before they hand an agent a wallet.
        </h1>
        <p className="text-body-lg text-muted-foreground">
          Liability, who issues the wallet, the audit trail, refunds, and how a human steps in when
          something looks off. Each answer below pairs the objection to the {siteName} primitive
          that handles it.
        </p>
      </header>

      <Separator className="my-10 bg-border" />

      <div className="flex flex-col gap-8">
        {FAQ.map((item, i) => (
          <details
            // Stable key — order is the only axis we vary here.
            key={item.q}
            className="group rounded-xl border border-border bg-card p-6 shadow-sm transition-shadow duration-200 ease-out-expo hover:shadow-md [&_summary::-webkit-details-marker]:hidden"
          >
            <summary className="flex cursor-pointer list-none items-start justify-between gap-4 text-left">
              <span className="flex items-start gap-4">
                <span className="font-mono text-caption tabular-nums text-brand-700 dark:text-brand-300">
                  Q{(i + 1).toString().padStart(2, '0')}
                </span>
                <span className="text-body-lg font-display font-semibold tracking-tight text-foreground">
                  {item.q}
                </span>
              </span>
              <span
                aria-hidden
                className="mt-1 inline-block size-5 shrink-0 rounded-full border border-border text-center font-mono text-caption leading-5 text-muted-foreground transition-transform duration-200 ease-out-expo group-open:rotate-45"
              >
                +
              </span>
            </summary>
            <div className="mt-4 flex flex-col gap-3 border-t border-border pt-4">
              <span className="font-mono text-caption tabular-nums text-brand-700 dark:text-brand-300">
                A{(i + 1).toString().padStart(2, '0')}
              </span>
              <p className="text-body leading-relaxed text-muted-foreground">{item.a}</p>
            </div>
          </details>
        ))}
      </div>

      <Separator className="my-12 bg-border" />

      <section aria-labelledby="faq-cta" className="flex flex-col gap-5">
        <span id="faq-cta" className="text-eyebrow">
          Want to talk it through?
        </span>
        <h2 className="text-h2 font-display tracking-tight text-foreground">
          Tell us what you&apos;re building and we&apos;ll walk you through it.
        </h2>
        <p className="text-body text-muted-foreground">
          Five answers above is the public-FAQ cut. The honest version — how the budget composes
          with your procurement, what finance sees in the log, what a refund against your actual
          counterparty looks like — needs a 30-minute call.
        </p>
        <ContactForm />
      </section>
    </main>
  );
}
