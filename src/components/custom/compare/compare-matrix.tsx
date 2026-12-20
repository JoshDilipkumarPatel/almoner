// Subcomponent of `<CompareIsland/>`. Two layouts:
//
//   - >= md : single sticky-headed table (7 columns: Capability, Almoner,
//             Stripe Agentic Commerce Suite, Coinbase x402, Skyfire,
//             Nevermined, Awaiting brief #1, Awaiting brief #2). The
//             Almoner column is rendered in the brand color with the same
//             full-text cells the previous page used; the five
//             capability rows list each entrant's level as a small
//             colored badge (`support` / `partial` / `none` / `n/a`).
//   - < md  : collapses to per-entrant <Card>s listing each card's slot
//             one-liner and capability badges — readable on phones where
//             a 7-column table scrolls too aggressively.

'use client';

import { Badge } from '@/components/ui/badge';
import { Card } from '@/components/ui/card';
import type { CapabilityLevel, CompareBrief, CompareEntrant } from '@/lib/contracts/compare-brief';
import { siteName } from '@/lib/site';

// Almoner is not represented as an entrant in the static payload — the
// pitch is "every entrant vs. us", with Almoner's cell text supplied by
// this canonical map, keyed by capability row id. Matches the COPY of the
// previous page's table for the same five capabilities.
const ALMONER_CELLS: Readonly<Record<string, string>> = {
  'payment-identity':
    'Issued at connect, derived from agent identity, reproducible across systems.',
  'spend-caps':
    'Daily, weekly, per-task, and per-tool caps, evaluated in the API at authorization.',
  'vendor-allow-list':
    'Allow-list is a first-class primitive — denied counterparties never receive a token.',
  'tamper-evident-log': 'Append-only signed entries on every authorization and settlement.',
  'mcp-round-trip':
    'discover → authorize → settle in a single typed call, no out-of-band approval.',
};

const LEVEL_LABEL: Readonly<Record<CapabilityLevel, string>> = {
  support: 'Supported',
  partial: 'Partial',
  none: 'Not yet',
  'n/a': '—',
};

const LEVEL_CLASS: Readonly<Record<CapabilityLevel, string>> = {
  support:
    'border-transparent bg-brand-600 text-primary-foreground shadow-sm dark:bg-brand-400 dark:text-brand-950',
  partial:
    'border-brand-300 bg-brand-50 text-brand-800 dark:border-brand-700 dark:bg-brand-950 dark:text-brand-200',
  none: 'border-border bg-background text-muted-foreground',
  'n/a': 'border-dashed border-border bg-transparent text-muted-foreground/60',
};

function LevelBadge({ level }: { level: CapabilityLevel }) {
  return (
    <Badge variant="outline" className={LEVEL_CLASS[level]}>
      {LEVEL_LABEL[level]}
    </Badge>
  );
}

export function CompareMatrix({ brief }: { brief: CompareBrief }) {
  const { rows, entrants } = brief;

  return (
    <>
      <DesktopMatrix rows={rows} entrants={entrants} />
      <MobileMatrix rows={rows} entrants={entrants} />
    </>
  );
}

function DesktopMatrix({
  rows,
  entrants,
}: {
  rows: CompareBrief['rows'];
  entrants: CompareBrief['entrants'];
}) {
  return (
    <section
      aria-label="Capability comparison"
      className="hidden overflow-x-auto rounded-xl border border-border bg-card shadow-sm md:block"
    >
      <table className="w-full min-w-[1000px] border-separate border-spacing-0 text-left">
        <thead>
          <tr>
            <th
              scope="col"
              className="sticky left-0 z-10 border-b border-r border-border bg-card/95 px-5 py-4 text-left align-bottom font-mono text-caption uppercase tracking-[0.06em] text-muted-foreground"
            >
              Capability
            </th>
            <th
              scope="col"
              className="border-b border-r border-border bg-brand-50/40 px-4 py-4 text-left align-bottom text-foreground dark:bg-brand-950/30"
            >
              <div className="flex flex-col gap-1">
                <span className="font-mono text-caption uppercase tracking-[0.06em] text-brand-700 dark:text-brand-300">
                  {siteName}
                </span>
                <span className="text-small leading-snug text-muted-foreground">
                  Wallet + spending control, in one API call.
                </span>
              </div>
            </th>
            {entrants.map((entrant) => (
              <th
                key={entrant.id}
                scope="col"
                className="border-b border-border bg-card px-4 py-4 text-left align-bottom"
              >
                <div className="flex min-w-[170px] flex-col gap-1">
                  <span className="font-mono text-small font-semibold tracking-tight text-foreground">
                    {entrant.name}
                  </span>
                  <span className="text-caption leading-snug text-muted-foreground">
                    {entrant.oneLine}
                  </span>
                </div>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.id} className="align-top">
              <th
                scope="row"
                className="sticky left-0 z-10 border-b border-r border-border bg-card/95 px-5 py-5 text-left align-top"
              >
                <div className="flex flex-col gap-1">
                  <span className="text-body font-medium text-foreground">{row.label}</span>
                  <span className="text-caption leading-snug text-muted-foreground">
                    {row.description}
                  </span>
                </div>
              </th>
              <td className="border-b border-r border-brand-200/70 bg-brand-50/30 px-4 py-5 align-top text-small leading-relaxed text-foreground dark:border-brand-800/40 dark:bg-brand-950/20">
                {ALMONER_CELLS[row.id] ?? '—'}
              </td>
              {entrants.map((entrant) => {
                const level =
                  (entrant.capabilities[row.id] as CapabilityLevel | undefined) ?? 'none';
                return (
                  <td
                    key={`${entrant.id}-${row.id}`}
                    className="border-b border-border px-4 py-5 align-top"
                  >
                    <LevelBadge level={level} />
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}

function MobileMatrix({
  rows,
  entrants,
}: {
  rows: CompareBrief['rows'];
  entrants: CompareBrief['entrants'];
}) {
  return (
    <section aria-label="Capability comparison" className="flex flex-col gap-6 md:hidden">
      <Card className="border-brand-200/70 bg-brand-50/30 shadow-sm dark:border-brand-800/40 dark:bg-brand-950/20">
        <div className="flex flex-col gap-3 p-5">
          <Badge variant="outline" className="w-fit text-brand-700 dark:text-brand-300">
            {siteName}
          </Badge>
          <p className="text-body leading-relaxed text-foreground">
            Wallet + spending control, evaluated in one API call at authorization.{' '}
            <span className="text-muted-foreground">Compared against each entrant below.</span>
          </p>
        </div>
      </Card>
      {entrants.map((entrant) => (
        <EntrantCard key={entrant.id} entrant={entrant} rows={rows} />
      ))}
    </section>
  );
}

function EntrantCard({ entrant, rows }: { entrant: CompareEntrant; rows: CompareBrief['rows'] }) {
  const isPending = entrant.id === 'pending-1' || entrant.id === 'pending-2';
  return (
    <Card className="bg-card text-card-foreground shadow-sm">
      <div className="flex flex-col gap-4 p-5">
        <div className="flex items-center justify-between gap-3">
          <h3 className="text-body-lg font-semibold tracking-tight text-foreground">
            {entrant.name}
          </h3>
          <Badge variant="outline" className="text-foreground">
            {entrant.lastMoved}
          </Badge>
        </div>
        <p className="text-small leading-relaxed text-muted-foreground">{entrant.slot}</p>
        <ul
          className={
            isPending
              ? 'flex flex-col gap-2 pt-2'
              : 'flex flex-col gap-2 border-t border-border pt-3'
          }
        >
          {rows.map((row) => {
            const level = (entrant.capabilities[row.id] as CapabilityLevel | undefined) ?? 'none';
            return (
              <li
                key={`${entrant.id}-${row.id}`}
                className="flex items-center justify-between gap-3 text-small text-foreground"
              >
                <span className="leading-snug">{row.label}</span>
                <LevelBadge level={level} />
              </li>
            );
          })}
        </ul>
      </div>
    </Card>
  );
}
