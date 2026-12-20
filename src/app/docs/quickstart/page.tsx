import type { Metadata } from 'next';
import Link from 'next/link';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Separator } from '@/components/ui/separator';
import { siteName, siteUrl } from '@/lib/site';

export const metadata: Metadata = {
  title: 'Quickstart',
  description: `${siteName} quickstart — the canonical MCP round trip in three calls: discover the budget, authorize a $0.01 charge, and settle.`,
  alternates: { canonical: '/docs/quickstart' },
};

export default function QuickstartPage() {
  return (
    <main className="container-page mx-auto max-w-3xl px-6 py-16">
      <header className="flex flex-col gap-5">
        <span className="text-eyebrow">Quickstart</span>
        <h1 className="text-h1 font-display tracking-tight text-foreground">
          Discover. Authorize. Settle.
        </h1>
        <p className="text-body-lg text-muted-foreground">
          The canonical MCP JSON-RPC 2.0 round trip in three calls against{' '}
          <code className="font-mono text-foreground">POST /mcp</code>. Copy-paste locally or test
          live in the{' '}
          <Link
            href="/mcp#playground"
            className="font-medium text-foreground underline underline-offset-4 hover:text-brand-700 dark:hover:text-brand-300"
          >
            MCP playground
          </Link>
          .
        </p>
        <div className="flex flex-wrap items-center gap-2 pt-1">
          <Badge variant="outline" className="text-foreground">
            MCP-compliant
          </Badge>
          <Badge variant="outline" className="text-foreground">
            ~2 minutes
          </Badge>
          <Badge variant="outline" className="text-foreground">
            Typed CLI &amp; cURL
          </Badge>
        </div>
      </header>

      <Separator className="my-10 bg-border" />

      {/* === STEP 1 — DISCOVER THE BUDGET ============================== */}
      <StepSection
        id="discover"
        index="step 01"
        title="Discover the budget."
        prose={
          <>
            The agent calls <code className="font-mono text-foreground">/api/auth</code> with its
            issued key. The API returns the identity it lives under, the current spend cap, the
            remaining allowance, and the policy that governs every charge it submits from this point
            on.
          </>
        }
      >
        <CodeBlock>
          <CodeLine>
            <Prompt /> almoner auth
          </CodeLine>
        </CodeBlock>
        <CodeBlock>
          <CodeLine>
            <Prompt /> curl <Accent>-X POST</Accent> <Accent>{siteUrl}/mcp</Accent>{' '}
            <NoBreak>\</NoBreak>
          </CodeLine>
          <CodeLine indent={4}>
            <Accent>-H</Accent> &quot;Content-Type: application/json&quot; <NoBreak>\</NoBreak>
          </CodeLine>
          <CodeLine indent={4}>
            <Accent>-H</Accent> &quot;Authorization: Bearer <Accent>$ALMONER_KEY</Accent>&quot;{' '}
            <NoBreak>\</NoBreak>
          </CodeLine>
          <CodeLine indent={4}>
            <Accent>-d</Accent>{' '}
            &#39;&#123;&quot;jsonrpc&quot;:&quot;2.0&quot;,&quot;id&quot;:1,&quot;method&quot;:&quot;discover&quot;&#125;&#39;
          </CodeLine>
        </CodeBlock>
        <div className="flex flex-col gap-2 pt-1">
          <span className="text-eyebrow">Response · 200 OK</span>
          <CodeBlock>
            <CodeLine>{'{'}</CodeLine>
            <CodeLine indent={2}>{'"identity":   "agent_4x9b2f7a",'}</CodeLine>
            <CodeLine indent={2}>
              {'"cap":        { "total": 100000, "daily": 2000, "weekly": 5000, "perTask": 100 },'}
            </CodeLine>
            <CodeLine indent={2}>{'"remaining":  99900,'}</CodeLine>
            <CodeLine indent={2}>
              {'"policy":     { "allowlist": ["example.fetch"], "currency": "USD" }'}
            </CodeLine>
            <CodeLine>{'}'}</CodeLine>
          </CodeBlock>
        </div>
      </StepSection>

      <Separator className="my-12 bg-border" />

      {/* === STEP 2 — AUTHORIZE $0.01 ================================== */}
      <StepSection
        id="authorize"
        index="step 02"
        title={
          <>
            Authorize <span className="font-mono text-brand-700 dark:text-brand-300">$0.01</span>.
          </>
        }
        prose={
          <>
            Submit the would-be charge — counterparty, amount, currency, purpose. The API returns{' '}
            <code className="font-mono text-foreground">allow</code>,{' '}
            <code className="font-mono text-foreground">deny</code>, or{' '}
            <code className="font-mono text-foreground">allowed-by-policy</code> in one round trip.
            Amount is the <em>smallest billable unit</em>:{' '}
            <span className="font-mono text-foreground">100</span> = one cent.
          </>
        }
      >
        <CodeBlock>
          <CodeLine>
            <Prompt /> almoner authorize <NoBreak>\</NoBreak>
          </CodeLine>
          <CodeLine indent={4}>
            <Accent>--amount</Accent> 0.01 <NoBreak>\</NoBreak>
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
            <Prompt /> curl <Accent>-X POST</Accent> <Accent>{siteUrl}/mcp</Accent>{' '}
            <NoBreak>\</NoBreak>
          </CodeLine>
          <CodeLine indent={4}>
            <Accent>-H</Accent> &quot;Content-Type: application/json&quot; <NoBreak>\</NoBreak>
          </CodeLine>
          <CodeLine indent={4}>
            <Accent>-H</Accent> &quot;Authorization: Bearer <Accent>$ALMONER_KEY</Accent>&quot;{' '}
            <NoBreak>\</NoBreak>
          </CodeLine>
          <CodeLine indent={4}>
            <Accent>-d</Accent>{' '}
            &#39;&#123;&quot;jsonrpc&quot;:&quot;2.0&quot;,&quot;id&quot;:2,&quot;method&quot;:&quot;authorize&quot;,&quot;params&quot;:&#123;&quot;agent&quot;:&quot;
            <Accent>$AGENT_ID</Accent>&quot;,&quot;amount&quot;:<Accent>100</Accent>
            ,&quot;currency&quot;:&quot;USD&quot;,&quot;tool&quot;:&quot;example.fetch&quot;&#125;&#125;&#39;
          </CodeLine>
        </CodeBlock>
        <div className="flex flex-col gap-3 pt-1">
          <span className="text-eyebrow">Response · 200 OK</span>
          <CodeBlock>
            <CodeLine>{'{'}</CodeLine>
            <CodeLine indent={2}>{'"decision":      "allow",'}</CodeLine>
            <CodeLine indent={2}>
              {'"authorization": "az_8c4d2e9f7a1b3d5e6f8a0c2b4d6e8f10"'}
            </CodeLine>
            <CodeLine>{'}'}</CodeLine>
          </CodeBlock>
          <p className="text-caption text-muted-foreground">
            Or on deny (HTTP 402 — cap exceeded):
          </p>
          <CodeBlock>
            <CodeLine>
              <Accent>402</Accent> Payment Required
            </CodeLine>
            <CodeLine>{'{'}</CodeLine>
            <CodeLine indent={2}>{'"decision": "deny",'}</CodeLine>
            <CodeLine indent={2}>{'"reason":   "cap_exceeded"'}</CodeLine>
            <CodeLine>{'}'}</CodeLine>
          </CodeBlock>
        </div>
      </StepSection>

      <Separator className="my-12 bg-border" />

      {/* === STEP 3 — SETTLE =========================================== */}
      <StepSection
        id="settle"
        index="step 03"
        title="Settle."
        prose={
          <>
            On approval the authorization token clears against the wallet and a signed, append-only
            entry is written to the system-wide transaction log. The same signed record is what
            every downstream party — finance, security, your audit pipeline — will read.
          </>
        }
      >
        <CodeBlock>
          <CodeLine>
            <Prompt /> almoner settle <Accent>--authorization</Accent> &quot;$AUTH_TOKEN&quot;
          </CodeLine>
        </CodeBlock>
        <CodeBlock>
          <CodeLine>
            <Prompt /> curl <Accent>-X POST</Accent> <Accent>{siteUrl}/mcp</Accent>{' '}
            <NoBreak>\</NoBreak>
          </CodeLine>
          <CodeLine indent={4}>
            <Accent>-H</Accent> &quot;Content-Type: application/json&quot; <NoBreak>\</NoBreak>
          </CodeLine>
          <CodeLine indent={4}>
            <Accent>-H</Accent> &quot;Authorization: Bearer <Accent>$ALMONER_KEY</Accent>&quot;{' '}
            <NoBreak>\</NoBreak>
          </CodeLine>
          <CodeLine indent={4}>
            <Accent>-d</Accent>{' '}
            &#39;&#123;&quot;jsonrpc&quot;:&quot;2.0&quot;,&quot;id&quot;:3,&quot;method&quot;:&quot;settle&quot;,&quot;params&quot;:&#123;&quot;authorization&quot;:&quot;
            <Accent>$AUTH_TOKEN</Accent>&quot;&#125;&#125;&#39;
          </CodeLine>
        </CodeBlock>
        <div className="flex flex-col gap-3 pt-1">
          <span className="text-eyebrow">Response · 200 OK</span>
          <CodeBlock>
            <CodeLine>{'{'}</CodeLine>
            <CodeLine indent={2}>{'"settlement": "st_1f8b4c2e7a9d3f5b6c8e0a2d4f6b8c10",'}</CodeLine>
            <CodeLine indent={2}>
              {'"logEntry":  "0xa3f1b2c4d6e8f0a2b4c6d8e0f2a4b6c8d0e2f4a6"'}
            </CodeLine>
            <CodeLine>{'}'}</CodeLine>
          </CodeBlock>
          <p className="text-caption text-muted-foreground">Or on expired token (HTTP 410):</p>
          <CodeBlock>
            <CodeLine>
              <Accent>410</Accent> Gone
            </CodeLine>
            <CodeLine>authorization token expired</CodeLine>
          </CodeBlock>
        </div>
      </StepSection>

      <Separator className="my-12 bg-border" />

      {/* === CLOSING =================================================== */}
      <section className="flex flex-col gap-4 rounded-xl border border-border bg-card p-6 shadow-sm sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-col gap-2">
          <Badge variant="outline" className="w-fit text-foreground">
            Next
          </Badge>
          <p className="text-body text-muted-foreground">
            Try the live JSON-RPC loop on <code className="font-mono text-foreground">/mcp</code> or
            read <code className="font-mono text-foreground">/docs/reference</code> for the full
            policy schema.
          </p>
        </div>
        <div className="flex shrink-0 flex-wrap gap-2">
          <Button asChild variant="outline" size="sm">
            <Link href="/docs/reference">API reference</Link>
          </Button>
          <Button asChild size="sm">
            <Link href="/mcp#playground">Open MCP playground</Link>
          </Button>
        </div>
      </section>
    </main>
  );
}

/* ---------- in-file presentation components ---------- */

function StepSection({
  id,
  index,
  title,
  prose,
  children,
}: {
  id: string;
  index: string;
  title: React.ReactNode;
  prose: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <section id={id} className="flex flex-col gap-5">
      <div className="flex items-center gap-3">
        <span className="font-mono text-caption tabular-nums text-brand-700 dark:text-brand-300">
          {index}
        </span>
        <span aria-hidden className="h-px flex-1 bg-border" />
      </div>
      <h2 className="text-h2 font-display tracking-tight text-foreground">{title}</h2>
      <p className="text-body text-muted-foreground">{prose}</p>

      <Card className="bg-muted/40">
        <CardContent className="flex flex-col gap-3 p-5 sm:p-6">{children}</CardContent>
      </Card>
    </section>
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
