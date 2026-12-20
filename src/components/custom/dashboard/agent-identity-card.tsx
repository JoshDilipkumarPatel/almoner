//
// Pure presentational card; the orchestrator (`agent-detail.tsx`) passes it
// the safe fields from the GET response.

'use client';

import { CalendarClock, KeyRound } from 'lucide-react';
import { DashboardCard } from '@/components/custom/dashboard/dashboard-card';
import type { AgentItem } from '@/lib/contracts/agents';

function formatDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '-';
  return d.toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short' });
}

interface AgentIdentityCardProps {
  agent: AgentItem;
}

export function AgentIdentityCard({ agent }: AgentIdentityCardProps) {
  return (
    <DashboardCard
      title="Identity"
      description="This payment identity stays the same when you rotate the API key."
    >
      <dl className="grid gap-4 md:grid-cols-3">
        <Field label="Agent ID" icon={<KeyRound aria-hidden className="size-3.5" />}>
          <code className="select-all break-all font-mono text-small leading-relaxed text-foreground">
            {agent.agentId}
          </code>
        </Field>
        <Field label="Created" icon={<CalendarClock aria-hidden className="size-3.5" />}>
          <span className="text-small text-foreground">{formatDate(agent.createdAtIso)}</span>
        </Field>
        <Field label="Last used">
          <span className="text-small text-foreground">
            {agent.lastUsedAtIso ? formatDate(agent.lastUsedAtIso) : 'Never'}
          </span>
        </Field>
      </dl>
    </DashboardCard>
  );
}

function Field({
  label,
  icon,
  children,
}: {
  label: string;
  icon?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <dt className="flex items-center gap-1.5 font-mono text-caption uppercase tracking-wide text-muted-foreground">
        {icon}
        {label}
      </dt>
      <dd>{children}</dd>
    </div>
  );
}
