// authorize, settle, exposed as a typed server any agent runtime can attach
// to. The matrix below mirrors the API reference and is meant as the entry
// point for an integrator choosing MCP over the REST + typed CLI routes.

import { ArrowRight } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { McpPlayground } from '@/components/custom/mcp/mcp-playground';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Separator } from '@/components/ui/separator';
import { OG_CARD_PATH } from '@/lib/brand';
import { siteName } from '@/lib/site';

export const metadata: Metadata = {
  title: 'MCP',
  description: `${siteName} MCP surface — discover, authorize, and settle as a typed MCP server any agent runtime can attach to. Three verbs, one round trip, no out-of-band approval.`,
  openGraph: {
    title: `MCP · ${siteName}`,
    description: `${siteName} MCP surface — discover, authorize, and settle as a typed MCP server any agent runtime can attach to. Three verbs, one round trip, no out-of-band approval.`,
    images: [{ url: OG_CARD_PATH, width: 1200, height: 630, alt: siteName }],
  },
  twitter: {
    card: 'summary_large_image',
    title: `MCP · ${siteName}`,
    description: `${siteName} MCP surface — discover, authorize, and settle as a typed MCP server any agent runtime can attach to. Three verbs, one round trip, no out-of-band approval.`,
    images: [OG_CARD_PATH],
  },
  alternates: { canonical: '/mcp' },
};

/* ---------- static, file-local registry/metadata constants ---------- */

const TOOL_NAME = 'almoner-mcp';
const TOOL_VERSION = '1.0.0';
const API_BASE = 'https://api.almoner.app';
const MCP_ENDPOINT = `${API_BASE}/mcp`;

const RATE_LIMITS = {
  discover: { rpm: 100, burst: 120, surface: '429 with retry-after' },
  authorize: { rpm: 600, burst: 800, surface: '429 with retry-after' },
  settle: { rpm: 60, burst: 100, surface: '429 with retry-after' },
} as const;

const TAGS = [
  'payments',
  'agents',
  'policy',
  'spending',
  'vendor-allow-list',
  'tamper-evident-log',
] as const;

const REGISTRY_MANIFEST_JSON = `{
  "name": ${JSON.stringify(TOOL_NAME)},
  "display_name": ${JSON.stringify(`${siteName} MCP`)},
  "version": ${JSON.stringify(TOOL_VERSION)},
  "description": "Spending rails for AI agents: discover the wallet's budget, authorize the charge, settle and emit a tamper-evident log entry.",
  "homepage": "https://almoner.app/mcp",
  "endpoint": ${JSON.stringify(MCP_ENDPOINT)},
  "transport": ["stdio", "sse", "streamable-http"],
  "auth": {
    "schemes": ["bearer", "agent"],
    "header": "Authorization: Bearer $ALMONER_KEY",
    "body_field": "agent"
  },
  "tools": [
    { "name": "discover",  "method": "GET",  "path": "/api/auth" },
    { "name": "authorize", "method": "POST", "path": "/api/authorize" },
    { "name": "settle",    "method": "POST", "path": "/api/settle" }
  ],
  "rate_limits": {
    "discover":  { "rpm": ${RATE_LIMITS.discover.rpm},  "burst": ${RATE_LIMITS.discover.burst}  },
    "authorize": { "rpm": ${RATE_LIMITS.authorize.rpm}, "burst": ${RATE_LIMITS.authorize.burst} },
    "settle":    { "rpm": ${RATE_LIMITS.settle.rpm},    "burst": ${RATE_LIMITS.settle.burst}    }
  },
  "tags": ${JSON.stringify(TAGS)}
}`;

const REGISTRY_MANIFEST_YAML = `name: ${TOOL_NAME}
display_name: ${siteName} MCP
version: ${TOOL_VERSION}
description: >
  Spending rails for AI agents: discover the wallet's budget,
  authorize the charge, settle and emit a tamper-evident log entry.
homepage: https://almoner.app/mcp
endpoint: ${MCP_ENDPOINT}
transport:
  - stdio
  - sse
  - streamable-http
auth:
  schemes: [bearer, agent]
  header: "Authorization: Bearer $ALMONER_KEY"
  body_field: agent
tools:
  - { name: discover,  method: GET,  path: /api/auth }
  - { name: authorize, method: POST, path: /api/authorize }
  - { name: settle,    method: POST, path: /api/settle }
rate_limits:
  discover:  { rpm: ${RATE_LIMITS.discover.rpm},  burst: ${RATE_LIMITS.discover.burst}  }
  authorize: { rpm: ${RATE_LIMITS.authorize.rpm}, burst: ${RATE_LIMITS.authorize.burst} }
  settle:    { rpm: ${RATE_LIMITS.settle.rpm},    burst: ${RATE_LIMITS.settle.burst}    }
tags:
  - payments
  - agents
  - policy
  - spending
  - vendor-allow-list
  - tamper-evident-log`;

type Tool = {
  verb: string;
  intent: string;
  requestShape: string;
  responseShape: string;
};

const TOOLS: readonly Tool[] = [
  {
    verb: 'discover',
    intent: 'Resolve the budget attached to the connecting agent identity.',
    requestShape: '/* no request body */',
    responseShape: `{
  "identity":  string,
  "cap":      { total: integer, daily: integer, weekly: integer, perTask: integer },
  "remaining": integer,
  "policy":   { allowlist: string[], currency: 'USD' }
}`,
  },
  {
    verb: 'authorize',
    intent: 'Decide whether the would-be charge clears policy.',
    requestShape: `{
  "amount":   integer,        // smallest billable unit (e.g. 100 = $0.01)
  "currency": 'USD',
  "tool":     string,         // counterparty / vendor
  "agent":    string          // the deterministic identity (the body's "$AGENT_ID")
}`,
    responseShape: `{
  "decision":       'allow' | 'deny' | 'allowed-by-policy',
  "authorization":  string     // signed token — present only on the affirmative path
}`,
  },
  {
    verb: 'settle',
    intent: 'Settle an approved charge against the agent wallet.',
    requestShape: `{
  "authorization": string  // the token returned by /api/authorize
}`,
    responseShape: `{
  "settlement": string,
  "logEntry":  string     // signed, append-only entry on the tamper-evident log
}`,
  },
];

const RELATED: ReadonlyArray<{ title: string; href: string; body: string; badge: string }> = [
  {
    title: 'Quickstart',
    href: '/docs/quickstart',
    body: 'The canonical MCP round trip in three calls — copy/paste-able.',
    badge: 'Start here',
  },
  {
    title: 'FAQ',
    href: '/faq',
    body: 'Liability, who issues the wallet, audit completeness — answered before a procurement loop opens.',
    badge: 'Objections',
  },
  {
    title: 'Sim',
    href: '/sim',
    body: 'Paste a workload, see the policy block drop out before wiring it to a real agent.',
    badge: 'Try it',
  },
];

export default function McpPage() {
  return (
    <main className="container-page mx-auto max-w-4xl px-6 py-16">
      <header className="flex flex-col gap-5">
        <span className="text-eyebrow">MCP</span>
        <h1 className="text-h1 font-display tracking-tight text-foreground">
          One model. Three verbs. No out-of-band approval.
        </h1>
        <p className="text-body-lg text-muted-foreground">
          {siteName} exposes an MCP server with three tools &mdash; <code>discover</code>,{' '}
          <code>authorize</code>, and <code>settle</code> &mdash; shaped to match the way machines
          already work: a typed round trip an agent can call without a browser or a human approval
          step in the loop.
        </p>
        <div className="flex flex-wrap items-center gap-2 pt-1">
          <Badge variant="outline" className="text-foreground">
            Server identity
          </Badge>
          <Badge variant="outline" className="text-foreground">
            Three verbs
          </Badge>
          <Badge variant="outline" className="text-foreground">
            MCP-compliant
          </Badge>
        </div>
      </header>

      <Separator className="my-10 bg-border" />

      {/* === SERVER METADATA STRIP =========================================== */}
      <section aria-label="Server identity" className="flex flex-col gap-3">
        <span className="text-eyebrow">Server identity</span>
        <Card className="border-brand-300 bg-brand-50/60 dark:border-brand-700 dark:bg-brand-900/20">
          <CardContent className="grid gap-x-6 gap-y-3 p-5 sm:p-6 sm:grid-cols-2">
            <MetaField
              label="Tool"
              value={
                <>
                  <code className="font-mono text-foreground">{TOOL_NAME}</code>
                  <span className="ml-2 font-mono text-caption text-muted-foreground">
                    v{TOOL_VERSION}
                  </span>
                </>
              }
            />
            <MetaField
              label="Endpoint"
              value={<code className="font-mono text-foreground break-all">{MCP_ENDPOINT}</code>}
            />
            <MetaField
              label="Transport"
              value={
                <span className="font-mono text-foreground text-small">
                  stdio · sse · streamable-http
                </span>
              }
            />
            <MetaField
              label="API"
              value={
                <code className="font-mono text-foreground">
                  {siteName} API v1 ({API_BASE})
                </code>
              }
            />
          </CardContent>
        </Card>
      </section>

      <Separator className="my-12 bg-border" />

      {/* === AUTHENTICATION ================================================== */}
      <section id="authentication" className="flex flex-col gap-5">
        <div className="flex items-center gap-3">
          <span className="font-mono text-caption tabular-nums text-brand-700 dark:text-brand-300">
            00
          </span>
          <span aria-hidden className="h-px flex-1 bg-border" />
        </div>
        <h2 className="text-h2 font-display tracking-tight text-foreground">
          Authentication — API key + agent ID token.
        </h2>
        <p className="text-body text-muted-foreground">
          Every call presents two credentials: a bearer{' '}
          <code className="font-mono text-foreground">ALMONER_KEY</code> in the{' '}
          <code className="font-mono text-foreground">Authorization</code> header, and the
          agent&rsquo;s deterministic identity in the request body. The key is provisioned in the
          dashboard, opaque, and bound to a single identity for its lifetime. The body identity is
          the value <code className="font-mono text-foreground">discover</code> returned on the
          calling agent&rsquo;s last round trip.
        </p>

        <Card className="bg-muted/40">
          <CardContent className="flex flex-col gap-4 p-5 sm:p-6">
            <div className="flex flex-col gap-1">
              <span className="font-mono text-caption text-brand-700 dark:text-brand-300">
                Header · bearer key
              </span>
              <p className="text-small text-muted-foreground">
                Present the issued key on every request, including CLI invocations.
              </p>
            </div>
            <CodeBlock>
              <CodeLine>
                <Prompt /> curl <Accent>{API_BASE}/api/auth</Accent> <NoBreak>\</NoBreak>
              </CodeLine>
              <CodeLine indent={4}>
                <Accent>-H</Accent> &quot;Authorization: Bearer <Accent>$ALMONER_KEY</Accent>
                &quot;
              </CodeLine>
            </CodeBlock>
            <div className="flex flex-col gap-1 pt-2">
              <span className="font-mono text-caption text-brand-700 dark:text-brand-300">
                Body · agent identity
              </span>
              <p className="text-small text-muted-foreground">
                The deterministic identity{' '}
                <code className="font-mono text-foreground">discover</code> returned on the calling
                round trip &mdash; sent as the{' '}
                <code className="font-mono text-foreground">agent</code> field on{' '}
                <code className="font-mono text-foreground">/api/authorize</code> and{' '}
                <code className="font-mono text-foreground">/api/settle</code>.
              </p>
            </div>
            <CodeBlock>
              <CodeLine>
                <Prompt /> curl <Accent>-X POST</Accent> <Accent>{API_BASE}/api/authorize</Accent>{' '}
                <NoBreak>\</NoBreak>
              </CodeLine>
              <CodeLine indent={4}>
                <Accent>-H</Accent> &quot;Authorization: Bearer <Accent>$ALMONER_KEY</Accent>
                &quot; <NoBreak>\</NoBreak>
              </CodeLine>
              <CodeLine indent={4}>
                <Accent>-d</Accent> &#123;&quot;amount&quot;: <Accent>100</Accent>, &quot;
                currency&quot;: &quot;USD&quot;, &quot;tool&quot;: &quot;example.fetch&quot;,
                &quot;agent&quot;: &quot;<Accent>$AGENT_ID</Accent>&quot;&#125;
              </CodeLine>
            </CodeBlock>
          </CardContent>
        </Card>
      </section>

      <Separator className="my-12 bg-border" />

      {/* === TOOLS ============================================================ */}
      <section id="tools" className="flex flex-col gap-5">
        <div className="flex items-center gap-3">
          <span className="font-mono text-caption tabular-nums text-brand-700 dark:text-brand-300">
            01
          </span>
          <span aria-hidden className="h-px flex-1 bg-border" />
        </div>
        <h2 className="text-h2 font-display tracking-tight text-foreground">Tools.</h2>
        <p className="text-body text-muted-foreground">
          Three verbs, one round trip. High-level input/output shapes per tool, in the order a
          connected agent calls them.
        </p>

        <div className="flex flex-col gap-0 divide-y divide-border rounded-xl border border-border bg-card text-card-foreground shadow-sm">
          {TOOLS.map((tool, i) => (
            <article
              key={tool.verb}
              className="grid grid-cols-[auto_1fr] items-start gap-x-6 gap-y-3 px-5 py-6 sm:px-7"
            >
              <span className="font-mono text-small tabular-nums text-brand-700 dark:text-brand-300">
                {(i + 1).toString().padStart(2, '0')}
              </span>
              <div className="flex flex-col gap-4">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="text-body-lg font-semibold tracking-tight text-foreground">
                    <code className="font-mono">{tool.verb}</code>
                  </h3>
                  <Badge variant="outline" className="text-foreground">
                    MCP tool
                  </Badge>
                </div>
                <p className="text-body text-muted-foreground">{tool.intent}</p>
                <div className="grid gap-4 sm:grid-cols-2">
                  <ShapeBlock label="Request" body={tool.requestShape} />
                  <ShapeBlock label="Response" body={tool.responseShape} />
                </div>
              </div>
            </article>
          ))}
        </div>
      </section>

      <Separator className="my-12 bg-border" />

      {/* === RATE LIMITS ====================================================== */}
      <section id="rate-limits" className="flex flex-col gap-5">
        <div className="flex items-center gap-3">
          <span className="font-mono text-caption tabular-nums text-brand-700 dark:text-brand-300">
            02
          </span>
          <span aria-hidden className="h-px flex-1 bg-border" />
        </div>
        <h2 className="text-h2 font-display tracking-tight text-foreground">Rate limits.</h2>
        <p className="text-body text-muted-foreground">
          Per-tool RPM ceilings and their 429 surface (carries a retry-after so a client can back
          off evenly). Quotas are evaluated against the key, not the identity.
        </p>

        <Card className="bg-muted/40">
          <CardContent className="flex flex-col gap-3 p-5 sm:p-6">
            <RateLimitsTable />
          </CardContent>
        </Card>
      </section>

      <Separator className="my-12 bg-border" />

      {/* === REGISTRY MANIFEST =============================================== */}
      <section id="registry" className="flex flex-col gap-5">
        <div className="flex items-center gap-3">
          <span className="font-mono text-caption tabular-nums text-brand-700 dark:text-brand-300">
            03
          </span>
          <span aria-hidden className="h-px flex-1 bg-border" />
        </div>
        <h2 className="text-h2 font-display tracking-tight text-foreground">
          Registry manifest — copy/paste into your MCP directory.
        </h2>
        <p className="text-body text-muted-foreground">
          For partner agent marketplaces and tool directories. The JSON below is the registry
          descriptor a directory can read without casts; the YAML equivalent follows for curators
          who prefer declarative files.
        </p>

        {/* JSON */}
        <div className="flex flex-col gap-2">
          <span className="text-eyebrow">JSON · registry.json</span>
          <CodeBlock>
            <CodeLine>{REGISTRY_MANIFEST_JSON}</CodeLine>
          </CodeBlock>
        </div>

        {/* YAML */}
        <div className="flex flex-col gap-2 pt-2">
          <span className="text-eyebrow">YAML · registry.yaml</span>
          <CodeBlock>
            <CodeLine>{REGISTRY_MANIFEST_YAML}</CodeLine>
          </CodeBlock>
        </div>
      </section>

      <Separator className="my-12 bg-border" />

      {/* === LIVE PLAYGROUND ================================================== */}
      <McpPlayground />

      <Separator className="my-12 bg-border" />

      {/* === CLOSING CTA ====================================================== */}
      <section className="flex flex-col gap-3 rounded-xl border border-brand-300 bg-brand-50/60 p-6 text-card-foreground shadow-sm sm:p-7 dark:border-brand-700 dark:bg-brand-900/20">
        <Badge variant="outline" className="w-fit text-foreground">
          For curators
        </Badge>
        <h2 className="text-h3 font-display tracking-tight text-foreground">
          Ready the endpoint reference.
        </h2>
        <p className="text-body text-muted-foreground">
          The manifest above is a directory entry &mdash; the canonical request/response shapes, the
          auth matrix, and the error codes live at{' '}
          <code className="font-mono text-foreground">/docs/reference</code>. Pair with the
          three-call round trip at{' '}
          <code className="font-mono text-foreground">/docs/quickstart</code> for the canonical
          agent flow.
        </p>
        <div className="pt-1">
          <Button asChild size="lg">
            <Link href="/docs/reference">
              Open the endpoint reference
              <ArrowRight className="size-4" aria-hidden />
            </Link>
          </Button>
        </div>
      </section>

      <Separator className="my-12 bg-border" />

      {/* === RELATED ========================================================== */}
      <section className="grid gap-4 sm:grid-cols-3">
        {RELATED.map((tile) => (
          <Link
            key={tile.href}
            href={tile.href}
            className="group flex flex-col gap-3 rounded-xl border border-border bg-card p-6 text-card-foreground shadow-sm transition-shadow duration-200 ease-out-expo hover:shadow-md"
          >
            <div className="flex items-center gap-3">
              <Badge variant="outline" className="text-foreground">
                {tile.badge}
              </Badge>
              <h3 className="text-body-lg font-semibold tracking-tight text-foreground">
                {tile.title}
              </h3>
            </div>
            <p className="text-small leading-relaxed text-muted-foreground">{tile.body}</p>
            <span className="inline-flex items-center gap-1 font-medium text-foreground underline-offset-4 group-hover:underline">
              Open {tile.title.toLowerCase()}
              <ArrowRight className="size-3.5" aria-hidden />
            </span>
          </Link>
        ))}
      </section>
    </main>
  );
}

/* ---------- in-file presentation components ---------- */

function MetaField({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-1">
      <span className="text-caption uppercase tracking-[0.06em] text-muted-foreground">
        {label}
      </span>
      <span className="text-body text-foreground">{value}</span>
    </div>
  );
}

function ShapeBlock({ label, body }: { label: string; body: string }) {
  return (
    <div className="rounded-lg border border-border bg-background/60 p-4">
      <div className="flex items-center justify-between gap-3 pb-2">
        <span className="font-mono text-caption text-brand-700 dark:text-brand-300">{label}</span>
      </div>
      <pre className="m-0 overflow-x-auto font-mono text-small leading-relaxed text-foreground">
        {body}
      </pre>
    </div>
  );
}

function RateLimitsTable() {
  const rows: ReadonlyArray<{
    verb: string;
    rpm: number;
    burst: number;
    surface: string;
  }> = [
    { verb: 'discover', ...RATE_LIMITS.discover },
    { verb: 'authorize', ...RATE_LIMITS.authorize },
    { verb: 'settle', ...RATE_LIMITS.settle },
  ];
  return (
    <div className="flex flex-col gap-2">
      <span className="text-eyebrow">Per-tool ceilings</span>
      <table className="w-full border-separate border-spacing-y-1 text-body">
        <thead>
          <tr className="text-caption uppercase tracking-[0.06em] text-muted-foreground">
            <th className="px-2 pb-2 text-left font-normal">Tool</th>
            <th className="px-2 pb-2 text-right font-normal">RPM</th>
            <th className="px-2 pb-2 text-right font-normal">Burst</th>
            <th className="px-2 pb-2 text-left font-normal">429 surface</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.verb}>
              <td className="whitespace-nowrap align-top px-2">
                <code className="font-mono text-foreground">{row.verb}</code>
              </td>
              <td className="px-2 text-right font-mono tabular-nums text-foreground">{row.rpm}</td>
              <td className="px-2 text-right font-mono tabular-nums text-foreground">
                {row.burst}
              </td>
              <td className="px-2 font-mono text-small text-muted-foreground">{row.surface}</td>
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
