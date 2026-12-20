//
// Fetches `/api/admin/engagement` via `apiFetch` + `AdminEngagementResponse`.
// Displays:
//   1. Summary KPIs (waitlist signups, account conversions, quickstart completions, funnel)
//   2. Filterable table of landing-page waitlist emails + their quickstart progress
//   3. Filterable table of users & minted agents + their quickstart progress

'use client';

import { CheckCircle2, Circle, Download, RefreshCw, Search } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import { DashboardCard } from '@/components/custom/dashboard/dashboard-card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { apiFetch } from '@/lib/api-client';
import {
  AdminEngagementResponse,
  type AgentEngagementRow,
  type EngagementStatus,
  type QuickstartProgress,
  type WaitlistEngagementRow,
} from '@/lib/contracts/admin-engagement';

type Phase =
  | { kind: 'loading' }
  | { kind: 'ready'; data: AdminEngagementResponse }
  | { kind: 'error'; message: string };

type StatusFilter = 'all' | 'completed' | 'in_progress' | 'not_started';
type ActiveTab = 'waitlist' | 'agents';

function formatShortDate(iso: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

function formatPct(numerator: number, denominator: number): string {
  if (denominator <= 0) return '0%';
  return `${Math.round((numerator / denominator) * 100)}%`;
}

function matchesStatusFilter(status: EngagementStatus, filter: StatusFilter): boolean {
  if (filter === 'all') return true;
  if (filter === 'completed') return status === 'completed';
  if (filter === 'in_progress') return status === 'in_progress';
  return status === 'waitlist_only' || status === 'account_created' || status === 'no_activity';
}

function escapeCsvCell(value: string): string {
  if (/[",\n\r]/.test(value)) {
    return `"${value.replaceAll('"', '""')}"`;
  }
  return value;
}

function StatusBadge({ status }: { status: EngagementStatus }) {
  switch (status) {
    case 'completed':
      return <Badge variant="default">Completed</Badge>;
    case 'in_progress':
      return <Badge variant="secondary">In progress</Badge>;
    case 'account_created':
      return <Badge variant="outline">Account only</Badge>;
    case 'waitlist_only':
      return <Badge variant="outline">Waitlist only</Badge>;
    case 'no_activity':
      return <Badge variant="outline">No activity</Badge>;
  }
}

function StepCell({ iso }: { iso: string | null }) {
  if (!iso) {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
        <Circle aria-hidden="true" className="size-3.5 opacity-40" />
        <span>—</span>
      </span>
    );
  }
  return (
    <span
      className="inline-flex items-center gap-1.5 text-xs font-medium text-foreground"
      title={iso}
    >
      <CheckCircle2 aria-hidden="true" className="size-3.5 text-primary" />
      <span>{formatShortDate(iso)}</span>
    </span>
  );
}

function progressSummaryText(progress: QuickstartProgress): string {
  const steps = [
    progress.discoverAtIso ? 'discover' : null,
    progress.authorizeAtIso ? 'authorize' : null,
    progress.settleAtIso ? 'settle' : null,
  ].filter(Boolean);
  return steps.length > 0 ? steps.join(' → ') : 'none';
}

function InviteWaitlistEntry({ row }: { row: WaitlistEngagementRow }) {
  const [pending, setPending] = useState(false);
  const [sent, setSent] = useState(false);
  if (row.hasAccount) return <span className="text-xs text-muted-foreground">Account created</span>;

  async function send() {
    setPending(true);
    try {
      const reply = await apiFetch<{ status: string }>('/api/admin/waitlist/invite', {
        method: 'POST',
        body: JSON.stringify({ waitlistId: row.waitlistId }),
      });
      if (reply.status !== 'sent') throw new Error('Invite not sent');
      setSent(true);
    } catch {
      toast.error('Could not send the invitation. Check the email service and try again.');
    } finally {
      setPending(false);
    }
  }

  if (sent) return <output>Invite sent</output>;
  return (
    <details>
      <summary className="cursor-pointer text-sm">Approve</summary>
      <p className="my-2 text-xs text-muted-foreground">
        Send a 24-hour invitation to this address.
      </p>
      <Button size="sm" disabled={pending} onClick={send}>
        {pending ? 'Sending…' : 'Approve and send invite'}
      </Button>
    </details>
  );
}

export function EngagementView() {
  const [phase, setPhase] = useState<Phase>({ kind: 'loading' });
  const [refreshing, setRefreshing] = useState(false);
  const [activeTab, setActiveTab] = useState<ActiveTab>('waitlist');
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');

  const load = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    try {
      const data = await apiFetch('/api/admin/engagement', {
        schema: AdminEngagementResponse,
      });
      setPhase({ kind: 'ready', data });
      if (isRefresh) toast.success('Engagement data refreshed');
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'Failed to load engagement metrics.';
      setPhase({ kind: 'error', message });
      if (isRefresh) toast.error(message);
    } finally {
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void load(false);
  }, [load]);

  const normalizedQuery = query.trim().toLowerCase();

  const filteredWaitlist = useMemo<WaitlistEngagementRow[]>(() => {
    if (phase.kind !== 'ready') return [];
    return phase.data.waitlistSignups.filter((row) => {
      if (!matchesStatusFilter(row.status, statusFilter)) return false;
      if (!normalizedQuery) return true;
      return (
        row.email.toLowerCase().includes(normalizedQuery) ||
        (row.userName?.toLowerCase().includes(normalizedQuery) ?? false) ||
        row.agentIds.some((id) => id.toLowerCase().includes(normalizedQuery))
      );
    });
  }, [phase, statusFilter, normalizedQuery]);

  const filteredAgents = useMemo<AgentEngagementRow[]>(() => {
    if (phase.kind !== 'ready') return [];
    return phase.data.agentEngagements.filter((row) => {
      if (!matchesStatusFilter(row.status, statusFilter)) return false;
      if (!normalizedQuery) return true;
      return (
        (row.email?.toLowerCase().includes(normalizedQuery) ?? false) ||
        (row.userName?.toLowerCase().includes(normalizedQuery) ?? false) ||
        (row.agentId?.toLowerCase().includes(normalizedQuery) ?? false) ||
        (row.keyPrefix?.toLowerCase().includes(normalizedQuery) ?? false)
      );
    });
  }, [phase, statusFilter, normalizedQuery]);

  function handleExportCsv() {
    if (phase.kind !== 'ready') return;
    let csv = '';
    let filename = 'almoner-engagement.csv';

    if (activeTab === 'waitlist') {
      const header = [
        'email',
        'signed_up_at',
        'has_account',
        'agent_count',
        'discover_at',
        'authorize_at',
        'settle_at',
        'completed_quickstart',
        'status',
      ];
      const rows = filteredWaitlist.map((r) => [
        r.email,
        r.signedUpAtIso,
        String(r.hasAccount),
        String(r.agentCount),
        r.progress.discoverAtIso ?? '',
        r.progress.authorizeAtIso ?? '',
        r.progress.settleAtIso ?? '',
        String(r.progress.completedQuickstart),
        r.status,
      ]);
      csv = [header, ...rows].map((line) => line.map(escapeCsvCell).join(',')).join('\n');
      filename = 'almoner-waitlist-engagement.csv';
    } else {
      const header = [
        'email',
        'user_name',
        'on_waitlist',
        'agent_id',
        'key_prefix',
        'created_at',
        'last_used_at',
        'discover_at',
        'authorize_at',
        'settle_at',
        'completed_quickstart',
        'status',
      ];
      const rows = filteredAgents.map((r) => [
        r.email ?? '',
        r.userName ?? '',
        String(r.onWaitlist),
        r.agentId ?? '',
        r.keyPrefix ?? '',
        r.createdAtIso,
        r.lastUsedAtIso ?? '',
        r.progress.discoverAtIso ?? '',
        r.progress.authorizeAtIso ?? '',
        r.progress.settleAtIso ?? '',
        String(r.progress.completedQuickstart),
        r.status,
      ]);
      csv = [header, ...rows].map((line) => line.map(escapeCsvCell).join(',')).join('\n');
      filename = 'almoner-agents-engagement.csv';
    }

    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    toast.success(`Exported ${filename}`);
  }

  if (phase.kind === 'loading') {
    return (
      <div className="flex flex-col gap-6">
        <div className="flex flex-col gap-2">
          <Skeleton className="h-7 w-72" />
          <Skeleton className="h-4 w-96" />
        </div>
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {[0, 1, 2, 3].map((idx) => (
            <Skeleton key={idx} className="h-28 w-full rounded-xl" />
          ))}
        </div>
        <Skeleton className="h-64 w-full rounded-xl" />
      </div>
    );
  }

  if (phase.kind === 'error') {
    return (
      <DashboardCard title="Engagement view unavailable" description={phase.message}>
        <div className="flex items-center gap-3">
          <Button variant="outline" size="sm" onClick={() => void load(true)}>
            <RefreshCw aria-hidden="true" className="mr-1.5 size-3.5" />
            Retry
          </Button>
        </div>
      </DashboardCard>
    );
  }

  const { summary } = phase.data;

  return (
    <div className="flex flex-col gap-6">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-foreground">
            Signups &amp; quickstart engagement
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Landing-page waitlist signups and end-to-end{' '}
            <span className="font-mono text-xs text-foreground">discover → authorize → settle</span>{' '}
            completions.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" onClick={handleExportCsv}>
            <Download aria-hidden="true" className="mr-1.5 size-3.5" />
            Export CSV
          </Button>
          <Button variant="outline" size="sm" disabled={refreshing} onClick={() => void load(true)}>
            <RefreshCw
              aria-hidden="true"
              className={`mr-1.5 size-3.5 ${refreshing ? 'animate-spin' : ''}`}
            />
            Refresh
          </Button>
        </div>
      </div>

      {/* Summary strip */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <DashboardCard
          title="Waitlist signups"
          description={`${summary.waitlistWithAccountCount} created an account (${formatPct(summary.waitlistWithAccountCount, summary.totalWaitlistSignups)})`}
        >
          <p className="text-2xl font-semibold tabular-nums text-foreground">
            {summary.totalWaitlistSignups}
          </p>
        </DashboardCard>

        <DashboardCard
          title="Waitlist → completed"
          description={`${formatPct(summary.waitlistCompletedQuickstartCount, summary.totalWaitlistSignups)} of waitlist finished quickstart`}
        >
          <p className="text-2xl font-semibold tabular-nums text-foreground">
            {summary.waitlistCompletedQuickstartCount}
          </p>
        </DashboardCard>

        <DashboardCard
          title="Total completions"
          description={`${summary.totalUsersCount} users · ${summary.totalAgentsCount} minted agents`}
        >
          <p className="text-2xl font-semibold tabular-nums text-foreground">
            {summary.totalCompletedQuickstartCount}
          </p>
        </DashboardCard>

        <DashboardCard title="Quickstart funnel" description="Distinct actors per step">
          <div className="flex items-baseline gap-2 text-sm tabular-nums text-foreground">
            <span>
              <strong className="text-lg font-semibold">{summary.discoverCount}</strong>{' '}
              <span className="text-xs text-muted-foreground">discover</span>
            </span>
            <span className="text-muted-foreground">→</span>
            <span>
              <strong className="text-lg font-semibold">{summary.authorizeCount}</strong>{' '}
              <span className="text-xs text-muted-foreground">auth</span>
            </span>
            <span className="text-muted-foreground">→</span>
            <span>
              <strong className="text-lg font-semibold">{summary.settleCount}</strong>{' '}
              <span className="text-xs text-muted-foreground">settle</span>
            </span>
          </div>
        </DashboardCard>
      </div>

      {/* Filters + tables */}
      <Tabs value={activeTab} onValueChange={(v) => setActiveTab(v as ActiveTab)}>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <TabsList>
            <TabsTrigger value="waitlist">
              Waitlist signups ({phase.data.waitlistSignups.length})
            </TabsTrigger>
            <TabsTrigger value="agents">
              Users &amp; agents ({phase.data.agentEngagements.length})
            </TabsTrigger>
          </TabsList>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative w-full sm:w-64">
              <Search
                aria-hidden="true"
                className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground"
              />
              <Input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Filter email or agent id…"
                className="h-8 pl-8 text-sm"
                aria-label="Filter by email or agent id"
              />
            </div>
            <div className="flex items-center gap-1">
              {(
                [
                  { id: 'all', label: 'All' },
                  { id: 'completed', label: 'Completed' },
                  { id: 'in_progress', label: 'In progress' },
                  { id: 'not_started', label: 'Not started' },
                ] as const
              ).map((opt) => (
                <Button
                  key={opt.id}
                  type="button"
                  size="sm"
                  variant={statusFilter === opt.id ? 'secondary' : 'ghost'}
                  className="h-8 px-2.5 text-xs"
                  onClick={() => setStatusFilter(opt.id)}
                >
                  {opt.label}
                </Button>
              ))}
            </div>
          </div>
        </div>

        {/* Tab 1: Waitlist signups */}
        <TabsContent value="waitlist" className="mt-4">
          <div className="rounded-lg border border-border bg-card">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Email</TableHead>
                  <TableHead>Signed up</TableHead>
                  <TableHead>Account / Agents</TableHead>
                  <TableHead>Discover</TableHead>
                  <TableHead>Authorize</TableHead>
                  <TableHead>Settle</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Early access</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredWaitlist.length === 0 ? (
                  <TableRow>
                    <TableCell
                      colSpan={8}
                      className="py-10 text-center text-sm text-muted-foreground"
                    >
                      {phase.data.waitlistSignups.length === 0
                        ? 'No waitlist signups yet.'
                        : 'No waitlist signups match the current filter.'}
                    </TableCell>
                  </TableRow>
                ) : (
                  filteredWaitlist.map((row) => (
                    <TableRow key={row.waitlistId}>
                      <TableCell>
                        <div className="flex flex-col">
                          <span className="font-medium text-foreground">{row.email}</span>
                          {row.userName ? (
                            <span className="text-xs text-muted-foreground">{row.userName}</span>
                          ) : null}
                        </div>
                      </TableCell>
                      <TableCell className="text-xs text-muted-foreground">
                        {formatShortDate(row.signedUpAtIso)}
                      </TableCell>
                      <TableCell className="text-xs text-muted-foreground">
                        {row.hasAccount ? (
                          <span>
                            Account · {row.agentCount} {row.agentCount === 1 ? 'agent' : 'agents'}
                          </span>
                        ) : (
                          <span>No account</span>
                        )}
                      </TableCell>
                      <TableCell>
                        <StepCell iso={row.progress.discoverAtIso} />
                      </TableCell>
                      <TableCell>
                        <StepCell iso={row.progress.authorizeAtIso} />
                      </TableCell>
                      <TableCell>
                        <StepCell iso={row.progress.settleAtIso} />
                      </TableCell>
                      <TableCell>
                        <StatusBadge status={row.status} />
                      </TableCell>
                      <TableCell>
                        <InviteWaitlistEntry row={row} />
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>
        </TabsContent>

        {/* Tab 2: Users & agents */}
        <TabsContent value="agents" className="mt-4">
          <div className="rounded-lg border border-border bg-card">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>User / Email</TableHead>
                  <TableHead>Agent</TableHead>
                  <TableHead>Last used</TableHead>
                  <TableHead>Discover</TableHead>
                  <TableHead>Authorize</TableHead>
                  <TableHead>Settle</TableHead>
                  <TableHead>Status</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredAgents.length === 0 ? (
                  <TableRow>
                    <TableCell
                      colSpan={7}
                      className="py-10 text-center text-sm text-muted-foreground"
                    >
                      {phase.data.agentEngagements.length === 0
                        ? 'No users or minted agents yet.'
                        : 'No users or agents match the current filter.'}
                    </TableCell>
                  </TableRow>
                ) : (
                  filteredAgents.map((row) => (
                    <TableRow key={row.id}>
                      <TableCell>
                        <div className="flex flex-col gap-0.5">
                          <div className="flex items-center gap-1.5">
                            <span className="font-medium text-foreground">
                              {row.email ?? 'Unlinked agent'}
                            </span>
                            {row.onWaitlist ? (
                              <Badge variant="outline" className="text-[10px]">
                                Waitlist
                              </Badge>
                            ) : null}
                          </div>
                          {row.userName ? (
                            <span className="text-xs text-muted-foreground">{row.userName}</span>
                          ) : null}
                        </div>
                      </TableCell>
                      <TableCell>
                        {row.agentId ? (
                          <div className="flex flex-col">
                            <span className="font-mono text-xs text-foreground">{row.agentId}</span>
                            {row.keyPrefix ? (
                              <span className="font-mono text-[11px] text-muted-foreground">
                                {row.keyPrefix}…
                              </span>
                            ) : null}
                          </div>
                        ) : (
                          <span className="text-xs text-muted-foreground">No agent minted</span>
                        )}
                      </TableCell>
                      <TableCell
                        className="text-xs text-muted-foreground"
                        title={`Steps: ${progressSummaryText(row.progress)}`}
                      >
                        {formatShortDate(row.lastUsedAtIso)}
                      </TableCell>
                      <TableCell>
                        <StepCell iso={row.progress.discoverAtIso} />
                      </TableCell>
                      <TableCell>
                        <StepCell iso={row.progress.authorizeAtIso} />
                      </TableCell>
                      <TableCell>
                        <StepCell iso={row.progress.settleAtIso} />
                      </TableCell>
                      <TableCell>
                        <StatusBadge status={row.status} />
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>
        </TabsContent>
      </Tabs>
    </div>
  );
}
