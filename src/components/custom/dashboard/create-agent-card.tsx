// signed-in user. Single Button, three phases: idle / key-revealed / failed.
// The plaintext key is held only in component state; the "I have saved my
// key — continue" button gates `router.push('/dashboard/agents/<id>')`.

'use client';

import { Check, Copy, Eye, EyeOff, KeyRound, Loader2, Sparkles } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useState } from 'react';
import { toast } from 'sonner';
import { DashboardCard } from '@/components/custom/dashboard/dashboard-card';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { apiFetch } from '@/lib/api-client';
import { AgentCreated } from '@/lib/contracts/agents';
import { cn } from '@/lib/utils';

type Phase =
  | { kind: 'idle' }
  | { kind: 'submitting' }
  | { kind: 'revealed'; agent: AgentCreated }
  | { kind: 'error'; message: string };

export function CreateAgentCard({ onCreated }: { onCreated: () => void }) {
  const router = useRouter();
  const [phase, setPhase] = useState<Phase>({ kind: 'idle' });

  const onCreate = useCallback(async () => {
    setPhase({ kind: 'submitting' });
    try {
      const created = await apiFetch('/api/agents', {
        method: 'POST',
        schema: AgentCreated,
        body: JSON.stringify({}),
      });
      setPhase({ kind: 'revealed', agent: created });
      onCreated();
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Could not mint an agent.';
      setPhase({ kind: 'error', message });
      toast.error(message);
    }
  }, [onCreated]);

  const onContinue = useCallback(() => {
    if (phase.kind !== 'revealed') return;
    // The plaintext key is dropped when the island unmounts; we never write it
    // to sessionStorage, localStorage, or a query param per the brief.
    router.push(`/dashboard/agents/${phase.agent.id}`);
  }, [phase, router]);

  if (phase.kind === 'revealed') {
    return (
      <DashboardCard
        title="Save this API key now"
        description="It is shown once and never persisted to the server. Store it somewhere safe before you continue."
      >
        <RevealedPanel agent={phase.agent} onContinue={onContinue} />
      </DashboardCard>
    );
  }

  return (
    <DashboardCard
      title="Create an agent wallet"
      description="Each agent gets a persistent payment identity, an API key and its own wallet."
    >
      <div className="flex flex-col gap-4">
        <p className="text-small text-muted-foreground">
          Save the key when it appears. You can set wallet limits and review approved vendors before
          connecting the agent.
        </p>
        <div className="flex items-center gap-3">
          <Button
            type="button"
            onClick={onCreate}
            disabled={phase.kind === 'submitting'}
            className="h-10"
          >
            {phase.kind === 'submitting' ? (
              <>
                <Loader2 aria-hidden className="size-4 animate-spin" />
                Creating&hellip;
              </>
            ) : (
              <>
                <Sparkles aria-hidden className="size-4" />
                Create new agent
              </>
            )}
          </Button>
          <Link
            href="/dashboard/agents"
            className="text-small text-muted-foreground underline-offset-2 hover:text-foreground hover:underline"
          >
            View all agents
          </Link>
        </div>
        {phase.kind === 'error' ? (
          <Alert variant="destructive" className="border-destructive/40">
            <AlertTitle className="text-small font-semibold">Could not create the agent</AlertTitle>
            <AlertDescription className="text-small">{phase.message}</AlertDescription>
          </Alert>
        ) : null}
      </div>
    </DashboardCard>
  );
}

function RevealedPanel({ agent, onContinue }: { agent: AgentCreated; onContinue: () => void }) {
  const [copied, setCopied] = useState(false);
  const [hidden, setHidden] = useState(false);

  const onCopy = useCallback(async () => {
    try {
      await navigator.clipboard.writeText(agent.apiKey);
      setCopied(true);
      toast.success('API key copied to clipboard');
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      toast.error('Could not copy to clipboard. Select and copy manually.');
    }
  }, [agent.apiKey]);

  return (
    <div className="flex flex-col gap-5">
      <Alert
        variant="destructive"
        className="border-destructive/40 bg-destructive/5 dark:bg-destructive/10"
      >
        <KeyRound aria-hidden className="size-4 text-destructive" />
        <div className="flex flex-col gap-1">
          <AlertTitle className="text-small font-semibold">
            Save this key now &mdash; you can&apos;t see it again.
          </AlertTitle>
          <AlertDescription className="text-small text-muted-foreground">
            The plaintext key is held only in this card. After you continue, only the SHA-256
            fingerprint is on file. If you lose it, mint a new agent.
          </AlertDescription>
        </div>
      </Alert>

      <div className="flex flex-col gap-2">
        <span className="font-mono text-caption uppercase tracking-wide text-muted-foreground">
          agentId
        </span>
        <pre
          aria-hidden="true"
          className="m-0 select-all overflow-x-auto whitespace-pre-wrap break-all rounded-lg border border-border/70 bg-muted/60 px-4 py-3 font-mono text-small leading-relaxed text-foreground"
        >
          {agent.agentId}
        </pre>
      </div>

      <div className="flex flex-col gap-2">
        <div className="flex items-baseline justify-between gap-3">
          <span className="font-mono text-caption uppercase tracking-wide text-muted-foreground">
            apiKey
          </span>
          <Button
            type="button"
            size="sm"
            variant="ghost"
            onClick={() => setHidden((v) => !v)}
            aria-label={hidden ? 'Show key' : 'Hide key'}
          >
            {hidden ? (
              <>
                <Eye aria-hidden className="size-3.5" />
                Show
              </>
            ) : (
              <>
                <EyeOff aria-hidden className="size-3.5" />
                Hide
              </>
            )}
          </Button>
        </div>
        <div className="flex items-stretch gap-2">
          <pre
            aria-hidden="true"
            className={cn(
              'm-0 flex-1 select-all overflow-x-auto whitespace-pre-wrap break-all rounded-lg border border-border/70 bg-muted/60 px-4 py-3 font-mono text-small leading-relaxed text-foreground',
              hidden && 'select-none blur-[6px] transition-[filter] duration-150',
            )}
          >
            {agent.apiKey}
          </pre>
          <Button
            type="button"
            variant="outline"
            onClick={onCopy}
            aria-label="Copy API key"
            className="h-auto px-3"
          >
            {copied ? (
              <>
                <Check aria-hidden className="size-3.5 text-brand-700 dark:text-brand-300" />
                Copied
              </>
            ) : (
              <>
                <Copy aria-hidden className="size-3.5" />
                Copy
              </>
            )}
          </Button>
        </div>
      </div>

      <Button type="button" size="lg" onClick={onContinue} className="w-full">
        I have saved my key &mdash; continue
        <Check aria-hidden className="size-4" />
      </Button>

      <p className="text-caption text-muted-foreground">
        Fingerprint (sha256, first 8 chars):{' '}
        <span className="font-mono text-foreground">{agent.keyFingerprintShort}</span>
      </p>
    </div>
  );
}
