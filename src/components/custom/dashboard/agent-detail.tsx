//
// Owns the single GET to `/api/agents/<id>`, parses through the
// `AgentDetail` zod contract, and feeds five small client-island siblings
// (identity, API-key + rotate, spend-rules editor, spend-cap strip, recent
// activity). State resets on re-mount (navigating between two agent detail
// pages). Loading / 404 / error states are preserved.

'use client';

import { ArrowLeft, Loader2 } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { AgentApiKeyCard } from '@/components/custom/dashboard/agent-api-key-card';
import { AgentIdentityCard } from '@/components/custom/dashboard/agent-identity-card';
import { AgentRecentActivityCard } from '@/components/custom/dashboard/agent-recent-activity-card';
import { AgentSpendCapCard } from '@/components/custom/dashboard/agent-spend-cap-card';
import { AgentSpendRulesCard } from '@/components/custom/dashboard/agent-spend-rules-card';
import { DashboardCard } from '@/components/custom/dashboard/dashboard-card';
import { Button } from '@/components/ui/button';
import { apiFetch } from '@/lib/api-client';
import { AgentDetail as AgentDetailContract } from '@/lib/contracts/agents';

type Phase =
  | { kind: 'loading' }
  | { kind: 'ready'; data: AgentDetailContract }
  | { kind: 'not-found' }
  | { kind: 'error'; message: string };

interface AgentDetailProps {
  agentId: string;
}

export function AgentDetail({ agentId }: AgentDetailProps) {
  const [phase, setPhase] = useState<Phase>({ kind: 'loading' });

  function updateDetail(patch: Partial<AgentDetailContract>) {
    setPhase((state) =>
      state.kind === 'ready' ? { kind: 'ready', data: { ...state.data, ...patch } } : state,
    );
  }

  useEffect(() => {
    let cancelled = false;
    if (!agentId) {
      setPhase({ kind: 'not-found' });
      return () => {};
    }
    setPhase({ kind: 'loading' });
    apiFetch(`/api/agents/${encodeURIComponent(agentId)}`, { schema: AgentDetailContract })
      .then((data) => {
        if (cancelled) return;
        setPhase({ kind: 'ready', data });
      })
      .catch((error: unknown) => {
        if (cancelled) return;
        const status = (error as { cause?: { status?: number } } | undefined)?.cause?.status ?? 0;
        if (status === 404) {
          setPhase({ kind: 'not-found' });
          return;
        }
        const message = error instanceof Error ? error.message : 'Failed to load the agent.';
        setPhase({ kind: 'error', message });
      });
    return () => {
      cancelled = true;
    };
  }, [agentId]);

  if (phase.kind === 'loading') {
    return (
      <DashboardCard title="Loading…" description="Fetching the agent record.">
        <div className="flex items-center gap-2 text-small text-muted-foreground">
          <Loader2 aria-hidden className="size-3.5 animate-spin" />
          Reading&hellip;
        </div>
      </DashboardCard>
    );
  }

  if (phase.kind === 'not-found') {
    return (
      <DashboardCard
        title="Agent not found"
        description="This agent either does not exist, was deleted, or belongs to another account."
      >
        <Button asChild size="sm">
          <Link href="/dashboard/agents">
            <ArrowLeft aria-hidden className="size-3.5" />
            Back to agents
          </Link>
        </Button>
      </DashboardCard>
    );
  }

  if (phase.kind === 'error') {
    return (
      <DashboardCard title="Agent unavailable" description={phase.message}>
        <p className="text-small text-muted-foreground">
          Refresh the page in a few seconds. If the issue persists, sign out and back in.
        </p>
      </DashboardCard>
    );
  }

  const detail = phase.data;
  return (
    <div className="flex flex-col gap-5">
      <AgentIdentityCard agent={detail} />

      <AgentSpendCapCard agentRowId={detail.id} settings={detail} onSaved={updateDetail} />

      <AgentApiKeyCard
        agentRowId={detail.id}
        agentId={detail.agentId}
        maskedKey={detail.maskedKey}
        keyFingerprintShort={detail.keyFingerprintShort}
        onRotated={updateDetail}
      />

      <AgentSpendRulesCard
        agentRowId={detail.id}
        availableTools={detail.availableTools.items}
        initial={detail.spendRules}
        onSaved={(spendRules) => updateDetail({ spendRules })}
      />

      <AgentRecentActivityCard
        transactions={detail.recentTransactions}
        walletAgentId={detail.walletAgentId}
      />

      <div className="flex items-center justify-between gap-3 pt-1">
        <Button asChild variant="ghost" size="sm">
          <Link href="/dashboard/agents">
            <ArrowLeft aria-hidden className="size-3.5" />
            All agents
          </Link>
        </Button>
      </div>
    </div>
  );
}
