// `/api/compare-brief` through `apiFetch`, validates the response via the
// shared zod contract, and renders the wedge / callout / matrix for the
// brief payload. The Server Component page keeps `<metadata>` for SEO and
// composes this island.

'use client';

import { useEffect, useState } from 'react';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Skeleton } from '@/components/ui/skeleton';
import { apiFetch } from '@/lib/api-client';
import { CompareBrief, type CompareBrief as CompareBriefType } from '@/lib/contracts/compare-brief';
import { CompareCallout } from './compare-callout';
import { CompareMatrix } from './compare-matrix';

type LoadState =
  | { kind: 'loading' }
  | { kind: 'error'; message: string }
  | { kind: 'ready'; data: CompareBriefType };

export function CompareIsland() {
  const [state, setState] = useState<LoadState>({ kind: 'loading' });

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const data = await apiFetch('/api/compare-brief', { schema: CompareBrief });
        if (!cancelled) setState({ kind: 'ready', data });
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Could not load the brief.';
        if (!cancelled) setState({ kind: 'error', message });
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  if (state.kind === 'loading') return <CompareSkeleton />;
  if (state.kind === 'error') return <CompareError message={state.message} />;
  return (
    <>
      <CompareCallout callout={state.data.callout} />
      <CompareMatrix brief={state.data} />
    </>
  );
}

function CompareSkeleton() {
  return (
    <div className="flex flex-col gap-6" aria-busy="true" aria-live="polite">
      <Skeleton className="h-44 w-full rounded-xl" />
      <Skeleton className="h-72 w-full rounded-xl" />
    </div>
  );
}

function CompareError({ message }: { message: string }) {
  return (
    <Alert variant="destructive">
      <AlertTitle>Couldn&rsquo;t load the comparison brief.</AlertTitle>
      <AlertDescription>
        The /api/compare-brief handler returned an error:{' '}
        <code className="font-mono text-caption">{message}</code>. Retry, or refresh the page — the
        handler validates the payload against the shared zod contract so a mismatch surfaces here.
      </AlertDescription>
    </Alert>
  );
}
