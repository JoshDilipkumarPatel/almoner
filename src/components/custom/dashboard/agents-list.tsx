// owned agents from `/api/agents` via `apiFetch` + `AgentList`. Renders one
// row per agent (agentId + createdAt) each linking to `/dashboard/agents/<id>`.
// Renders loading / empty / error states.

'use client';

import { ArrowRight, Bot, Loader2 } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { DashboardCard } from '@/components/custom/dashboard/dashboard-card';
import { Button } from '@/components/ui/button';
import { apiFetch } from '@/lib/api-client';
import { AgentList } from '@/lib/contracts/agents';

type Phase =
  | { kind: 'loading' }
  | { kind: 'ready'; items: Array<import('@/lib/contracts/agents').AgentItem> }
  | { kind: 'error'; message: string };

function formatDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short' });
}

export function AgentsList() {
  const [phase, setPhase] = useState<Phase>({ kind: 'loading' });

  useEffect(() => {
    let cancelled = false;
    apiFetch('/api/agents', { schema: AgentList })
      .then((data) => {
        if (!cancelled) setPhase({ kind: 'ready', items: data.items });
      })
      .catch((error: unknown) => {
        if (cancelled) return;
        const message =
          error instanceof Error ? error.message : 'Failed to load agents. Please retry.';
        setPhase({ kind: 'error', message });
      });
    return () => {
      cancelled = true;
    };
  }, []);

  if (phase.kind === 'loading') {
    return (
      <DashboardCard title="Agents" description="Loading the agents you have minted.">
        <div className="flex items-center gap-2 text-small text-muted-foreground">
          <Loader2 aria-hidden className="size-3.5 animate-spin" />
          Reading the list&hellip;
        </div>
      </DashboardCard>
    );
  }

  if (phase.kind === 'error') {
    return (
      <DashboardCard title="Agents unavailable" description={phase.message}>
        <p className="text-small text-muted-foreground">
          Refresh the page in a few seconds. If the issue persists, sign out and back in.
        </p>
      </DashboardCard>
    );
  }

  if (phase.items.length === 0) {
    return (
      <DashboardCard
        title="No agents yet"
        description="Mint a new agent from the dashboard to issue a one-time API key."
      >
        <Button asChild size="sm" className="w-fit">
          <Link href="/dashboard">
            <ArrowRight aria-hidden className="size-3.5" />
            Back to the dashboard
          </Link>
        </Button>
      </DashboardCard>
    );
  }

  return (
    <DashboardCard
      title="Agents"
      description={`${phase.items.length} agent${phase.items.length === 1 ? '' : 's'} minted for this account. Newest first.`}
    >
      <ul className="flex flex-col divide-y divide-border/70 rounded-lg border border-border/70 bg-background/40">
        {phase.items.map((item) => (
          <li key={item.id} className="grid grid-cols-[auto_1fr_auto] items-center gap-4 px-4 py-3">
            <span
              aria-hidden
              className="flex size-9 items-center justify-center rounded-md border border-border bg-card text-brand-700 dark:text-brand-300"
            >
              <Bot className="size-4" aria-hidden />
            </span>
            <div className="flex min-w-0 flex-col gap-0.5">
              <span className="truncate font-mono text-small font-medium text-foreground">
                {item.agentId}
              </span>
              <span className="text-caption text-muted-foreground">
                Created {formatDate(item.createdAtIso)} · fingerprint{' '}
                <span className="font-mono text-foreground">{item.keyFingerprintShort}</span>
              </span>
            </div>
            <Button asChild size="sm" variant="ghost">
              <Link href={`/dashboard/agents/${item.id}`} aria-label={`Open ${item.agentId}`}>
                Open
                <ArrowRight aria-hidden className="size-3.5" />
              </Link>
            </Button>
          </li>
        ))}
      </ul>
    </DashboardCard>
  );
}
