import type { Metadata } from 'next';
import Link from 'next/link';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';
import { Separator } from '@/components/ui/separator';
import { OG_CARD_PATH } from '@/lib/brand';
import { siteName } from '@/lib/site';

export const metadata: Metadata = {
  title: 'Reference',
  description: `${siteName} API reference — discover (issue/detach the deterministic payment identity), authorize (spend-cap decision with side-effects), and settle (append-only signed settlement). cURL and Almoner CLI for each.`,
  openGraph: {
    title: `Reference · ${siteName}`,
    description: `${siteName} API reference — discover (issue/detach the deterministic payment identity), authorize (spend-cap decision with side-effects), and settle (append-only signed settlement). cURL and Almoner CLI for each.`,
    images: [{ url: OG_CARD_PATH, width: 1200, height: 630, alt: siteName }],
  },
  twitter: {
    card: 'summary_large_image',
    title: `Reference · ${siteName}`,
    description: `${siteName} API reference — discover (issue/detach the deterministic payment identity), authorize (spend-cap decision with side-effects), and settle (append-only signed settlement). cURL and Almoner CLI for each.`,
    images: [OG_CARD_PATH],
  },
  alternates: { canonical: '/docs/reference' },
};

const API_BASE = 'https://api.almoner.app';

export default function ReferencePage() {
  return (
    <main className="container-page mx-auto max-w-5xl px-6 py-16">
      <header className="flex flex-col gap-5">
        <span className="text-eyebrow">Reference</span>
        <h1 className="text-h1 font-display tracking-tight text-foreground">API reference.</h1>
        <p className="text-body-lg text-muted-foreground">
          The three endpoints an MCP server or agent hits on a round trip —{' '}
          <code className="font-mono text-foreground">discover</code>,{' '}
          <code className="font-mono text-foreground">authorize</code>, and{' '}
          <code className="font-mono text-foreground">settle</code>. Request shape, response shape,
          side-effects, and error codes for each.
        </p>
        <p className="text-body text-muted-foreground">
          Every request authenticates with the bearer key documented in the{' '}
          <a
            href="#authentication"
            className="font-mono text-foreground underline-offset-4 hover:underline"
          >
            authentication
          </a>{' '}
          section above.
        </p>
        <div className="flex flex-wrap items-center gap-2 pt-1">
          <Badge variant="outline" className="text-foreground">
            Discover · Authorize · Settle
          </Badge>
          <Badge variant="outline" className="text-foreground">
            cURL + almoner CLI
          </Badge>
          <Badge variant="outline" className="text-foreground">
            {siteName} API v1
          </Badge>
        </div>
      </header>

      <Separator className="my-10 bg-border" />

      <div className="grid gap-10 lg:grid-cols-[14rem_minmax(0,1fr)] lg:gap-14">
        {/* === LEFT RAIL ================================================ */}
        <ReferenceAside>
          <ReferenceNav />
        </ReferenceAside>

        {/* === CONTENT ================================================== */}
        <div className="flex min-w-0 flex-col gap-0">
          {/* === 00 — AUTHENTICATION ==================================== */}
          <ReferenceSection index="00" id="authentication" title="authentication — bearer key.">
            <p className="text-body text-muted-foreground">
              Every request authenticates with a single{' '}
              <code className="font-mono text-foreground">Authorization</code> header. The key is
              issued at agent provisioning, lives in the dashboard, and is bound to a single
              identity for its lifetime — it is not rotated, the wallet is detached on revoke. Never
              log the key: treat it like a password.
            </p>
            <p className="text-body text-muted-foreground">
              Header format:{' '}
              <code className="font-mono text-foreground">
                Authorization: Bearer &lt;ALMONER_KEY&gt;
              </code>
              . The same key is the only identifier the endpoint accepts — present it on every call,
              including CLI invocations, and the API responds with the identity and policy the key
              carries.
            </p>

            <Card className="bg-muted/40">
              <CardContent className="flex flex-col gap-3 p-5 sm:p-6">
                <CodeBlock>
                  <CodeLine>
                    <Prompt /> almoner auth <Accent>--key</Accent> &quot;$ALMONER_KEY&quot;
                  </CodeLine>
                </CodeBlock>
                <CodeBlock>
                  <CodeLine>
                    <Prompt /> curl <Accent>{API_BASE}/api/auth</Accent> <NoBreak>\</NoBreak>
                  </CodeLine>
                  <CodeLine indent={4}>
                    <Accent>-H</Accent> &quot;Authorization: Bearer <Accent>$ALMONER_KEY</Accent>
                    &quot;
                  </CodeLine>
                </CodeBlock>
              </CardContent>
            </Card>

            <ReferenceMeta
              sideEffect="None — the key is opaque to the API and is never logged or echoed in responses. Revoke from the dashboard to detach the wallet it carries."
              errors={[
                ['401', 'Missing or invalid key.'],
                ['403', 'Key revoked or detached.'],
              ]}
            />
          </ReferenceSection>

          <Separator className="my-12 bg-border" />

          {/* === 01 — DISCOVER ========================================= */}
          <ReferenceSection index="01" id="discover" title="discover — issue the payment identity.">
            <p className="text-body text-muted-foreground">
              The agent calls <code className="font-mono text-foreground">GET /api/auth</code> with
              its issued key and receives the deterministic payment identity it lives under, the
              current spend cap, the remaining allowance, and the policy that governs every charge
              it submits from this point on. Endpoint path:{' '}
              <code className="font-mono text-foreground">GET /api/auth</code>. The same call
              detaches a revoked identity on subsequent{' '}
              <code className="font-mono text-foreground">deny</code> — the wallet is never reused.
            </p>
            <p className="text-body text-muted-foreground">
              Payload shape:{' '}
              <code className="font-mono text-foreground">
                {`{ identity: string, cap: { total, daily, weekly, perTask }, remaining: number, policy: { … } }`}
              </code>
              . <span className="text-caption text-foreground">No request body.</span>
            </p>

            <Card className="bg-muted/40">
              <CardContent className="flex flex-col gap-3 p-5 sm:p-6">
                <CodeBlock>
                  <CodeLine>
                    <Prompt /> almoner auth
                  </CodeLine>
                </CodeBlock>
                <CodeBlock>
                  <CodeLine>
                    <Prompt /> curl <Accent>{API_BASE}/api/auth</Accent> <NoBreak>\</NoBreak>
                  </CodeLine>
                  <CodeLine indent={4}>
                    <Accent>-H</Accent> &quot;Authorization: Bearer <Accent>$ALMONER_KEY</Accent>
                    &quot;
                  </CodeLine>
                </CodeBlock>
              </CardContent>
            </Card>

            <ReferenceMeta
              sideEffect="Issues the deterministic payment identity on first call; on a revoked key, detaches the wallet so it cannot be reused."
              errors={[
                ['401', 'Missing or invalid key.'],
                ['403', 'Identity revoked.'],
                ['429', 'Rate-limited.'],
              ]}
            />
          </ReferenceSection>

          <Separator className="my-12 bg-border" />

          {/* === 02 — AUTHORIZE ======================================== */}
          <ReferenceSection index="02" id="authorize" title="authorize — spend-cap decision.">
            <p className="text-body text-muted-foreground">
              Submit the would-be charge — counterparty, amount, currency, purpose. The API returns{' '}
              <code className="font-mono text-foreground">allow</code>,{' '}
              <code className="font-mono text-foreground">deny</code>, or{' '}
              <code className="font-mono text-foreground">allowed-by-policy</code> in one round
              trip, with a signed authorization token on the affirmative path. Amount is the{' '}
              <em>smallest billable unit</em>:{' '}
              <span className="font-mono text-foreground">100</span> = one cent.
            </p>
            <p className="text-body text-muted-foreground">
              Payload shape:{' '}
              <code className="font-mono text-foreground">
                {`{ amount: number, currency: 'USD', tool: string, agent: string }`}
              </code>
              . Authorized response carries{' '}
              <code className="font-mono text-foreground">
                &#123; decision: 'allow' | 'deny' | 'allowed-by-policy', authorization: string
                &#125;
              </code>
              .
            </p>

            <Card className="bg-muted/40">
              <CardContent className="flex flex-col gap-3 p-5 sm:p-6">
                <CodeBlock>
                  <CodeLine>
                    <Prompt /> almoner authorize <NoBreak>\</NoBreak>
                  </CodeLine>
                  <CodeLine indent={4}>
                    <Accent>--amount</Accent> 100 <NoBreak>\</NoBreak>
                  </CodeLine>
                  <CodeLine indent={4}>
                    <Accent>--tool</Accent> example.fetch <NoBreak>\</NoBreak>
                  </CodeLine>
                  <CodeLine indent={4}>
                    <Accent>--agent</Accent> &quot;$AGENT_ID&quot;
                  </CodeLine>
                </CodeBlock>
                <CodeBlock>
                  <CodeLine>
                    <Prompt /> curl <Accent>-X POST</Accent>{' '}
                    <Accent>{API_BASE}/api/authorize</Accent> <NoBreak>\</NoBreak>
                  </CodeLine>
                  <CodeLine indent={4}>
                    <Accent>-H</Accent>
                    &quot;Authorization: Bearer <Accent>$ALMONER_KEY</Accent>&quot;{' '}
                    <NoBreak>\</NoBreak>
                  </CodeLine>
                  <CodeLine indent={4}>
                    <Accent>-d</Accent> &#123;&quot;amount&quot;: <Accent>100</Accent>,{' '}
                    &quot;currency&quot;: &quot;USD&quot;, &quot;tool&quot;: &quot;
                    example.fetch&quot;, &quot;agent&quot;: &quot;$AGENT_ID&quot;&#125;
                  </CodeLine>
                </CodeBlock>
              </CardContent>
            </Card>

            <ReferenceMeta
              sideEffect="On allow, returns a signed authorization token AND decrements the remaining cap. On deny, no token is issued and the spend never settles."
              errors={[
                ['401', 'Missing or invalid key.'],
                ['402', 'Cap exceeded — remaining goes to zero.'],
                ['409', 'Vendor not on the allow-list.'],
                ['422', 'Amount must be a non-negative integer in the smallest billable unit.'],
              ]}
            />
          </ReferenceSection>

          <Separator className="my-12 bg-border" />

          {/* === 03 — SETTLE ============================================ */}
          <ReferenceSection index="03" id="settle" title="settle — append the signed record.">
            <p className="text-body text-muted-foreground">
              On approval the authorization token clears against the wallet and a signed,
              append-only entry is written to the system-wide transaction log. The same signed
              record is what every downstream party — finance, security, your audit pipeline — will
              read.
            </p>
            <p className="text-body text-muted-foreground">
              Payload shape:{' '}
              <code className="font-mono text-foreground">{`{ authorization: string }`}</code> (the
              token returned by <code className="font-mono text-foreground">/api/authorize</code>).
              Response:{' '}
              <code className="font-mono text-foreground">
                {`{ settlement: string, logEntry: string }`}
              </code>
              .
            </p>

            <Card className="bg-muted/40">
              <CardContent className="flex flex-col gap-3 p-5 sm:p-6">
                <CodeBlock>
                  <CodeLine>
                    <Prompt /> almoner settle <Accent>--authorization</Accent>{' '}
                    &quot;$AUTH_TOKEN&quot;
                  </CodeLine>
                </CodeBlock>
                <CodeBlock>
                  <CodeLine>
                    <Prompt /> curl <Accent>-X POST</Accent> <Accent>{API_BASE}/api/settle</Accent>{' '}
                    <NoBreak>\</NoBreak>
                  </CodeLine>
                  <CodeLine indent={4}>
                    <Accent>-H</Accent>
                    &quot;Authorization: Bearer <Accent>$ALMONER_KEY</Accent>&quot;{' '}
                    <NoBreak>\</NoBreak>
                  </CodeLine>
                  <CodeLine indent={4}>
                    <Accent>-d</Accent> &#123;&quot;authorization&quot;: &quot;
                    <Accent>$AUTH_TOKEN</Accent>&quot;&#125;
                  </CodeLine>
                </CodeBlock>
              </CardContent>
            </Card>

            <ReferenceMeta
              sideEffect="Writes a signed, append-only entry to the tamper-evident log. Tokens are single-use — a second settle against the same authorization returns 404."
              errors={[
                ['401', 'Missing or invalid key.'],
                ['404', 'Authorization unknown or already settled.'],
                ['410', 'Authorization token expired.'],
              ]}
            />
          </ReferenceSection>

          <Separator className="my-12 bg-border" />

          {/* === CLOSING ================================================ */}
          <section className="flex flex-col gap-3 rounded-xl border border-border bg-card p-6 shadow-sm">
            <Badge variant="outline" className="w-fit text-foreground">
              See also
            </Badge>
            <p className="text-body text-muted-foreground">
              The conceptual overview lives at{' '}
              <Link
                href="/docs"
                className="font-medium text-foreground underline-offset-4 hover:underline"
              >
                /docs
              </Link>
              , and the canonical three-call round trip that ties these endpoints together is at{' '}
              <Link
                href="/docs/quickstart"
                className="font-medium text-foreground underline-offset-4 hover:underline"
              >
                /docs/quickstart
              </Link>
              .
            </p>
          </section>
        </div>
      </div>
    </main>
  );
}

/* ---------- in-file presentation components ---------- */

function ReferenceAside({ children }: { children: React.ReactNode }) {
  return (
    <aside className="hidden lg:block">
      <div className="sticky top-24">{children}</div>
    </aside>
  );
}

function ReferenceNav() {
  const items: Array<{ id: string; index: string; label: string }> = [
    { id: 'authentication', index: '00', label: 'authentication' },
    { id: 'discover', index: '01', label: 'discover' },
    { id: 'authorize', index: '02', label: 'authorize' },
    { id: 'settle', index: '03', label: 'settle' },
  ];
  return (
    <nav aria-label="Reference" className="flex flex-col gap-4">
      <span className="text-eyebrow">Endpoints</span>
      <ul className="flex flex-col gap-2">
        {items.map((item) => (
          <li key={item.id}>
            <a
              href={`#${item.id}`}
              className="group flex items-center gap-3 rounded-md px-2 py-1.5 text-body text-muted-foreground transition-colors duration-150 ease-out-expo hover:bg-muted/60 hover:text-foreground"
            >
              <span className="font-mono text-caption tabular-nums text-brand-700 dark:text-brand-300">
                {item.index}
              </span>
              <span className="font-mono">{item.label}</span>
            </a>
          </li>
        ))}
      </ul>
    </nav>
  );
}

function ReferenceSection({
  id,
  index,
  title,
  children,
}: {
  id: string;
  index: string;
  title: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <section id={id} className="flex scroll-mt-24 flex-col gap-5">
      <div className="flex items-center gap-3">
        <span className="font-mono text-caption tabular-nums text-brand-700 dark:text-brand-300">
          {index}
        </span>
        <span aria-hidden className="h-px flex-1 bg-border" />
      </div>
      <h2 className="text-h2 font-display tracking-tight text-foreground">{title}</h2>
      {children}
    </section>
  );
}

function ReferenceMeta({
  sideEffect,
  errors,
}: {
  sideEffect: string;
  errors: Array<[code: string, meaning: string]>;
}) {
  return (
    <div className="flex flex-col gap-4 rounded-lg border border-border bg-background/60 p-4 sm:p-5">
      <div className="flex flex-col gap-2">
        <span className="text-eyebrow">Side-effect</span>
        <p className="text-body text-muted-foreground">{sideEffect}</p>
      </div>
      <ErrorTable errors={errors} />
    </div>
  );
}

function ErrorTable({ errors }: { errors: Array<[code: string, meaning: string]> }) {
  return (
    <div className="flex flex-col gap-2">
      <span className="text-eyebrow">Errors</span>
      <table className="w-full border-separate border-spacing-y-1 text-body">
        <tbody>
          {errors.map(([code, meaning]) => (
            <tr key={code}>
              <td className="w-14 whitespace-nowrap align-top font-mono text-foreground">{code}</td>
              <td className="text-muted-foreground">{meaning}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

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

function Prompt() {
  return (
    <span className="text-brand-700 dark:text-brand-300" aria-hidden>
      ${' '}
    </span>
  );
}

function NoBreak({ children }: { children: React.ReactNode }) {
  return <span className="whitespace-nowrap">{children}</span>;
}
