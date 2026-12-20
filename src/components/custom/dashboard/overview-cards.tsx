'use client';

import { ArrowRight, Loader2 } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { DashboardCard } from '@/components/custom/dashboard/dashboard-card';
import { Button } from '@/components/ui/button';
import { apiFetch } from '@/lib/api-client';
import { WalletOverview } from '@/lib/contracts/dashboard';
import { CreateAgentCard } from './create-agent-card';
import { dollars, formatUnits } from './currency';

export function OverviewCards() {
  const [overview, setOverview] = useState<WalletOverview | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    apiFetch('/api/dashboard/overview', { schema: WalletOverview, signal: controller.signal })
      .then(setOverview)
      .catch(() => {
        if (!controller.signal.aborted) setFailed(true);
      });
    return () => controller.abort();
  }, []);

  if (failed) {
    return (
      <DashboardCard title="Wallet overview unavailable">
        <p className="text-small text-muted-foreground">
          Refresh to try again. If the issue persists, sign out and back in.
        </p>
      </DashboardCard>
    );
  }
  if (!overview) {
    return (
      <div className="flex items-center gap-2 text-small text-muted-foreground">
        <Loader2 aria-hidden className="size-4 animate-spin" /> Reading the ledger…
      </div>
    );
  }

  const { agentCount, caps, spend } = overview;
  return (
    <div className="flex flex-col gap-6">
      <header className="grid gap-2">
        <p className="text-eyebrow text-muted-foreground">Account overview</p>
        <h1 className="text-h2 font-display tracking-tight text-foreground md:text-h1">
          Agent wallets
        </h1>
        <p className="max-w-2xl text-body text-muted-foreground">
          {agentCount === 0
            ? 'Create your first wallet below to start setting spending limits.'
            : 'Manage each wallet separately and track the total across all agents.'}
        </p>
      </header>
      <div className="grid gap-4 md:grid-cols-3">
        <DashboardCard title="Agent wallets" className="min-w-0">
          <p className="font-mono text-2xl font-semibold tabular-nums">{agentCount}</p>
          <Button asChild variant="link" size="sm" className="mt-2 p-0">
            <Link href="/dashboard/agents">
              Manage agents <ArrowRight aria-hidden />
            </Link>
          </Button>
        </DashboardCard>
        <DashboardCard title="Settled in the last 7 days" className="min-w-0">
          <p className="font-mono text-2xl font-semibold tabular-nums">
            {formatUnits(spend.spend7dUnits)}
          </p>
          <p className="mt-2 text-small text-muted-foreground">
            {spend.transactionCount === 0
              ? 'No settlements in this period.'
              : `${spend.transactionCount} settlement${spend.transactionCount === 1 ? '' : 's'} across all wallets`}
          </p>
        </DashboardCard>
        <DashboardCard title="Shared account limits" className="min-w-0">
          <dl className="grid gap-3 text-small">
            <CapRow label="Per day" value={caps.dailyCapCents} />
            <CapRow label="Per call" value={caps.perCallCapCents} />
            <CapRow label="Per tool per day" value={caps.perToolCapCents} />
          </dl>
        </DashboardCard>
      </div>
      <nav aria-label="Wallet tools" className="flex flex-wrap gap-3">
        <Button asChild variant="outline" size="sm">
          <Link href="/dashboard/vendors">Approved vendors</Link>
        </Button>
        <Button asChild variant="outline" size="sm">
          <Link href="/log">Transaction ledger</Link>
        </Button>
        <Button asChild variant="outline" size="sm">
          <Link href="/docs/quickstart">Quickstart</Link>
        </Button>
      </nav>
      <CreateAgentCard onCreated={() => setOverview({ ...overview, agentCount: agentCount + 1 })} />
    </div>
  );
}

function CapRow({ label, value }: { label: string; value: number }) {
  return (
    <div className="flex items-baseline justify-between gap-3">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="font-mono tabular-nums">${dollars(value)}</dd>
    </div>
  );
}
