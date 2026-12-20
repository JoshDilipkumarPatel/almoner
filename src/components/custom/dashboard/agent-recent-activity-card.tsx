//
// Renders the top-five wallet transactions from the GET handler. Each row
// deep-links to `/log?agentId=<walletAgentId>` so the audit log re-renders for
// the same wallet whose per-agent ledger is being shown on this card.

'use client';

import { ArrowUpRight, History, Loader2 } from 'lucide-react';
import Link from 'next/link';
import { DashboardCard } from '@/components/custom/dashboard/dashboard-card';
import type { AgentTransactions } from '@/lib/contracts/agents';

import { formatUnits } from './currency';

function formatDateTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '-';
  return d.toLocaleString('en-US', {
    dateStyle: 'medium',
    timeStyle: 'short',
  });
}

interface AgentRecentActivityCardProps {
  transactions: AgentTransactions;
  walletAgentId: string;
  loading?: boolean;
}

export function AgentRecentActivityCard({
  transactions,
  walletAgentId,
  loading = false,
}: AgentRecentActivityCardProps) {
  const items = transactions.items;
  const href = `/log?agentId=${encodeURIComponent(walletAgentId)}`;

  return (
    <DashboardCard
      title="Recent activity"
      description="The five most recent settlements for this wallet."
      action={
        <Link
          href={href}
          className="inline-flex items-center gap-1 rounded-full border border-border/70 bg-card px-2.5 py-1 text-caption font-medium text-muted-foreground transition-colors hover:text-foreground"
        >
          <History aria-hidden className="size-3.5 text-brand-700 dark:text-brand-300" />
          View ledger
          <ArrowUpRight aria-hidden className="size-3" />
        </Link>
      }
    >
      {loading ? (
        <EmptyRow>
          <Loader2 aria-hidden className="size-3.5 animate-spin" />
          Loading&hellip;
        </EmptyRow>
      ) : items.length === 0 ? (
        <EmptyState href={href} />
      ) : (
        <ol className="flex flex-col divide-y divide-border/60 overflow-hidden rounded-lg border border-border/70">
          {items.map((row) => (
            <li key={row.id}>
              <Link
                href={href}
                className="group flex items-center justify-between gap-4 px-4 py-3 transition-colors hover:bg-muted/40"
              >
                <div className="grid gap-0.5">
                  <span className="font-mono text-small font-medium text-foreground">
                    {row.vendor}
                  </span>
                  <span className="text-caption text-muted-foreground">
                    {formatDateTime(row.tsIso)}
                  </span>
                </div>
                <span className="inline-flex items-center gap-1 font-mono text-small font-semibold tabular-nums text-foreground">
                  {formatUnits(row.amountUnits)}
                  <ArrowUpRight
                    aria-hidden
                    className="size-3.5 text-muted-foreground transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-foreground"
                  />
                </span>
              </Link>
            </li>
          ))}
        </ol>
      )}
    </DashboardCard>
  );
}

function EmptyState({ href }: { href: string }) {
  return (
    <div className="flex flex-col gap-3 rounded-lg border border-dashed border-border/80 bg-muted/30 px-4 py-5 text-small text-muted-foreground">
      <p>No wallet transactions yet for this agent.</p>
      <Link
        href={href}
        className="inline-flex w-fit items-center gap-1 text-foreground underline-offset-2 hover:underline"
      >
        View ledger
        <ArrowUpRight aria-hidden className="size-3" />
      </Link>
    </div>
  );
}

function EmptyRow({ children }: { children: React.ReactNode }) {
  return <div className="flex items-center gap-2 text-small text-muted-foreground">{children}</div>;
}
