'use client';

import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Download,
  Printer,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import type { ZodType } from 'zod';
import { formatUnits } from '@/components/custom/dashboard/currency';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { apiFetch } from '@/lib/api-client';
import { useSession } from '@/lib/auth-client';
import { policyChangeLabel, receiptStatus } from '@/lib/business/log';
import { AgentList } from '@/lib/contracts/agents';
import { type LogEntry, LogKind, LogList } from '@/lib/contracts/log';

const eventLabels = {
  authorized: 'Authorized',
  denied: 'Denied',
  settled: 'Settled',
  refunded: 'Refunded',
  expired: 'Expired',
  policy: 'Policy changed',
} as const;

function useLogResource<T>(path: string, schema: ZodType<T>) {
  const [state, setState] = useState<'loading' | 'failed' | { result: T }>('loading');
  useEffect(() => {
    if (state !== 'loading') return;
    const controller = new AbortController();
    apiFetch(path, { schema, signal: controller.signal, cache: 'no-store' })
      .then((value) => {
        if (!controller.signal.aborted) setState({ result: value });
      })
      .catch(() => {
        if (!controller.signal.aborted) setState('failed');
      });
    return () => controller.abort();
  }, [path, schema, state]);
  return {
    result: typeof state === 'object' ? state.result : null,
    failed: state === 'failed',
    refresh: () => setState('loading'),
  };
}

function Retry({ refresh }: { refresh: () => void }) {
  return (
    <div className="flex flex-wrap items-center gap-3" role="alert">
      <p>Couldn’t load wallet activity. Check your connection and session.</p>
      <Button variant="outline" onClick={refresh}>
        Try again
      </Button>
    </div>
  );
}

export function LogViewer() {
  const { data, isPending } = useSession();
  if (isPending) return <p>Checking your session…</p>;
  if (!data) {
    return (
      <Card className="flex flex-wrap items-center justify-between gap-4 p-6 shadow-sm">
        <p>Sign in to see the transaction log for your agents.</p>
        <Button asChild>
          <Link href="/login">Sign in</Link>
        </Button>
      </Card>
    );
  }
  return <OwnedAgents key={data.user.id} />;
}

function OwnedAgents() {
  const router = useRouter();
  const params = useSearchParams();
  const { result, failed, refresh } = useLogResource('/api/agents', AgentList);

  if (failed) return <Retry refresh={refresh} />;
  if (!result) return <p>Loading agents…</p>;
  const first = result.items[0];
  if (!first) {
    return (
      <Card className="flex flex-wrap items-center justify-between gap-4 p-6 shadow-sm">
        <p>Create your first agent to start recording wallet activity.</p>
        <Button asChild>
          <Link href="/dashboard/agents">Manage agents</Link>
        </Button>
      </Card>
    );
  }
  const requested = params.get('agentId') ?? params.get('agent');
  const selected =
    requested === null ? first : result.items.find((item) => item.agentId === requested);

  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="grid w-full min-w-0 gap-2 sm:w-auto">
          <Label htmlFor="ledger-agent">Agent</Label>
          <Select
            value={selected?.agentId ?? ''}
            onValueChange={(id) =>
              router.replace(`/log?agentId=${encodeURIComponent(id)}`, { scroll: false })
            }
          >
            <SelectTrigger
              id="ledger-agent"
              className="min-w-0 bg-card font-mono text-caption sm:w-96 print:hidden"
            >
              <SelectValue placeholder="Choose an agent" />
            </SelectTrigger>
            <SelectContent>
              {result.items.map(({ agentId }) => (
                <SelectItem
                  key={agentId}
                  value={agentId}
                  className="font-mono text-caption break-all"
                >
                  {agentId}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <span className="hidden print:block">{selected?.agentId}</span>
        </div>
        {selected && (
          <Button asChild variant="outline" className="print:hidden">
            <Link href={`/dashboard/agents/${selected.id}`}>View agent</Link>
          </Button>
        )}
      </div>
      {selected ? (
        <LedgerBrowser key={selected.agentId} agentId={selected.agentId} />
      ) : (
        <p role="alert">This agent is unavailable. Select one of your agents above.</p>
      )}
    </>
  );
}

function LedgerBrowser({ agentId }: { agentId: string }) {
  const [kind, setKind] = useState('all');
  const [cursors, setCursors] = useState<number[]>([]);
  const before = cursors.at(-1);
  const query = new URLSearchParams({ agentId });
  if (kind !== 'all') query.set('kind', kind);
  if (before !== undefined) query.set('before', String(before));

  return (
    <Card className="min-w-0 overflow-hidden shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b bg-muted/30 p-4 sm:px-6">
        <h2 className="font-display text-body-lg font-semibold">Ledger events</h2>
        <Select
          value={kind}
          onValueChange={(value) => {
            setKind(value);
            setCursors([]);
          }}
        >
          <SelectTrigger aria-label="Filter by event" className="w-44 bg-card">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All events</SelectItem>
            {LogKind.options.map((value) => (
              <SelectItem key={value} value={value}>
                {eventLabels[value]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <LedgerPage
        key={query.toString()}
        path={`/api/log?${query}`}
        pageNumber={cursors.length + 1}
        filtered={kind !== 'all'}
        older={(cursor) => setCursors([...cursors, cursor])}
        newer={() => setCursors(cursors.slice(0, -1))}
      />
    </Card>
  );
}

function exportPage(page: LogList) {
  const report = {
    agentId: page.agentId,
    currency: 'USD',
    unitsPerDollar: 10_000,
    entries: page.entries,
  };
  const blob = new Blob([JSON.stringify(report, null, 2)], { type: 'application/json' });
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = `ledger-${page.agentId}-${page.entries[0]?.sequence}.json`;
  link.click();
  URL.revokeObjectURL(link.href);
}

function LedgerPage({
  path,
  pageNumber,
  filtered,
  older,
  newer,
}: {
  path: string;
  pageNumber: number;
  filtered: boolean;
  older: (cursor: number) => void;
  newer: () => void;
}) {
  const { result, failed, refresh } = useLogResource(path, LogList);
  if (failed)
    return (
      <div className="p-6">
        <Retry refresh={refresh} />
      </div>
    );
  if (!result)
    return (
      <p className="p-6" aria-live="polite">
        Loading events…
      </p>
    );
  const { entries, nextBefore } = result;
  const invalid = entries.some((entry) => !entry.entryValid || !entry.linkValid);
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3 p-4 text-caption sm:px-6">
        <span aria-live="polite" className="text-muted-foreground">
          Page {pageNumber} · {entries.length} {entries.length === 1 ? 'event' : 'events'} · Latest
          entry first · UTC
        </span>
        <div className="flex flex-wrap items-center gap-1 print:hidden">
          <Button size="sm" variant="ghost" onClick={refresh}>
            <RefreshCw aria-hidden />
            Refresh
          </Button>
          <Button
            size="sm"
            variant="ghost"
            disabled={!entries.length}
            onClick={() => window.print()}
          >
            <Printer aria-hidden />
            Print
          </Button>
          <Button
            size="sm"
            variant="outline"
            disabled={!entries.length}
            onClick={() => exportPage(result)}
          >
            <Download aria-hidden />
            Export page as JSON
          </Button>
        </div>
      </div>
      {invalid && (
        <p
          className="border-y bg-destructive/10 px-6 py-3 text-small text-destructive"
          role="alert"
        >
          One or more checks failed. Review the flagged entries before relying on this page.
        </p>
      )}
      {entries.length === 0 ? (
        <p className="p-6 text-muted-foreground">
          {filtered ? 'No events match this filter.' : 'This agent has no recorded activity yet.'}
        </p>
      ) : (
        <>
          <ol className="divide-y border-y">
            {entries.map((entry) => (
              <LedgerRow key={entry.id} entry={entry} />
            ))}
          </ol>
          <p className="px-4 pt-4 text-caption text-muted-foreground sm:px-6">
            The server checks each displayed event, its link to the previous record and any stored
            signature. “Hash only” means the event is unsigned. Checks cover this page. Settlements
            are internal wallet records.
          </p>
        </>
      )}
      {(pageNumber > 1 || nextBefore !== null) && (
        <div className="flex justify-between gap-3 p-4 sm:px-6 print:hidden">
          <Button variant="outline" size="sm" onClick={newer} disabled={pageNumber === 1}>
            <ChevronLeft aria-hidden />
            Newer
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              if (nextBefore !== null) older(nextBefore);
            }}
            disabled={nextBefore === null}
          >
            Older
            <ChevronRight aria-hidden />
          </Button>
        </div>
      )}
      <div className="h-4" />
    </>
  );
}

function LedgerRow({ entry }: { entry: LogEntry }) {
  const valid = entry.entryValid && entry.linkValid;
  return (
    <li>
      <details className="group">
        <summary className="grid cursor-pointer list-none grid-cols-[minmax(0,1fr)_auto_auto] items-center gap-x-4 gap-y-2 p-4 text-small hover:bg-muted/40 focus-visible:outline-ring focus-visible:-outline-offset-2 md:grid-cols-[10rem_8rem_minmax(0,1fr)_7rem_10rem_auto] sm:px-6 [&::-webkit-details-marker]:hidden">
          <span className="font-mono text-caption tabular-nums text-muted-foreground">
            #{entry.sequence}
            <time className="block" dateTime={entry.createdAt}>
              {entry.createdAt.slice(0, 19).replace('T', ' ')}
            </time>
          </span>
          <span
            className={entry.kind === 'denied' ? 'font-medium text-destructive' : 'font-medium'}
          >
            {eventLabels[entry.kind]}
          </span>
          <ChevronDown className="size-4 group-open:rotate-180 md:order-last" aria-hidden />
          <span className="break-words">
            {entry.kind === 'policy' ? policyChangeLabel(entry.policy) : entry.tool}
          </span>
          <span className="text-right font-mono tabular-nums">
            {entry.kind === 'policy' ? '—' : formatUnits(entry.amountUnits)}
          </span>
          <span
            className={
              'col-span-3 inline-flex items-center gap-1.5 text-caption md:col-span-1 ' +
              (valid ? 'text-muted-foreground' : 'font-medium text-destructive')
            }
          >
            {!valid ? (
              <ShieldAlert className="size-4" aria-hidden />
            ) : (
              entry.signature && <ShieldCheck className="size-4" aria-hidden />
            )}
            {receiptStatus(entry)}
          </span>
        </summary>
        <div className="space-y-4 border-t bg-muted/30 p-4 text-small sm:px-6">
          {entry.reason && (
            <p className="break-words font-medium capitalize">
              {entry.reason.replaceAll('_', ' ')}
            </p>
          )}
          {entry.purpose && <p className="break-words">{entry.purpose}</p>}
          <dl className="grid gap-2 text-caption sm:grid-cols-[9rem_minmax(0,1fr)]">
            {typeof entry.policy.remainingAfter === 'number' && (
              <>
                <dt>Budget remaining</dt>
                <dd className="font-mono">{formatUnits(entry.policy.remainingAfter)}</dd>
              </>
            )}
            <dt>Event ID</dt>
            <dd className="break-all font-mono">{entry.id}</dd>
            <dt>Recorded at</dt>
            <dd className="break-all font-mono">{entry.createdAt}</dd>
            {entry.authorizationId && (
              <>
                <dt>Authorization ID</dt>
                <dd className="break-all font-mono">{entry.authorizationId}</dd>
              </>
            )}
            {entry.settlementId && (
              <>
                <dt>Settlement ID</dt>
                <dd className="break-all font-mono">{entry.settlementId}</dd>
              </>
            )}
            <dt>Previous hash</dt>
            <dd className="break-all font-mono">{entry.previousHash ?? 'None'}</dd>
            <dt>Event hash</dt>
            <dd className="break-all font-mono">{entry.hash}</dd>
            <dt>Signature</dt>
            <dd className="break-all font-mono">{entry.signature ?? 'Unsigned'}</dd>
          </dl>
          <h3 className="font-medium">Recorded policy</h3>
          <pre className="max-h-64 overflow-auto whitespace-pre-wrap break-all rounded border bg-card p-3 text-caption">
            {JSON.stringify(entry.policy, null, 2)}
          </pre>
        </div>
      </details>
    </li>
  );
}
