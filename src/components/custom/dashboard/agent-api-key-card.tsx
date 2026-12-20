//
// Only the masked prefix and fingerprint leave this card on rotation.

'use client';

import { Check, Copy, Eye, EyeOff, Fingerprint, KeyRound, Loader2, RotateCw } from 'lucide-react';
import Link from 'next/link';
import { useCallback, useState } from 'react';
import { toast } from 'sonner';
import { DashboardCard } from '@/components/custom/dashboard/dashboard-card';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { apiFetch } from '@/lib/api-client';
import { type AgentDetail, AgentKeyRotated } from '@/lib/contracts/agents';
import { cn } from '@/lib/utils';

type Phase =
  | { kind: 'idle' }
  | { kind: 'confirming' }
  | { kind: 'rotating' }
  | { kind: 'revealed'; apiKey: string; keyFingerprintShort: string }
  | { kind: 'error'; message: string };

interface AgentApiKeyCardProps {
  agentRowId: string;
  agentId: string;
  maskedKey: string;
  keyFingerprintShort: string;
  onRotated: (patch: Pick<AgentDetail, 'keyPrefix' | 'maskedKey' | 'keyFingerprintShort'>) => void;
}

export function AgentApiKeyCard({
  agentRowId,
  agentId,
  maskedKey,
  keyFingerprintShort,
  onRotated,
}: AgentApiKeyCardProps) {
  const [phase, setPhase] = useState<Phase>({ kind: 'idle' });
  const [copied, setCopied] = useState(false);
  const [hidden, setHidden] = useState(false);

  const onCopy = useCallback(async () => {
    try {
      await navigator.clipboard.writeText(maskedKey);
      setCopied(true);
      toast.success('Masked key copied');
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      toast.error('Could not copy to clipboard. Select and copy manually.');
    }
  }, [maskedKey]);

  const onStartRotate = useCallback(() => {
    setPhase({ kind: 'confirming' });
  }, []);

  const onCancelRotate = useCallback(() => {
    if (phase.kind === 'rotating') return;
    setPhase({ kind: 'idle' });
  }, [phase]);

  const onConfirmRotate = useCallback(async () => {
    setPhase({ kind: 'rotating' });
    try {
      const rotated = await apiFetch(`/api/agents/${encodeURIComponent(agentRowId)}/rotate-key`, {
        method: 'POST',
        schema: AgentKeyRotated,
        body: JSON.stringify({}),
      });
      setPhase({
        kind: 'revealed',
        apiKey: rotated.apiKey,
        keyFingerprintShort: rotated.keyFingerprintShort,
      });
      onRotated({
        keyPrefix: rotated.keyPrefix,
        maskedKey: rotated.maskedKey,
        keyFingerprintShort: rotated.keyFingerprintShort,
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Could not rotate the key.';
      setPhase({ kind: 'error', message });
      toast.error(message);
    }
  }, [agentRowId, onRotated]);

  const onAcknowledge = useCallback(() => {
    if (phase.kind !== 'revealed') return;
    setPhase({ kind: 'idle' });
    toast.success('Key rotated');
    setHidden(false);
    setCopied(false);
  }, [phase]);

  return (
    <DashboardCard
      title="API key"
      description="Rotate this key to revoke the previous credential and reveal its replacement once."
    >
      <div className="flex flex-col gap-5">
        <Field
          label="Masked key"
          icon={<KeyRound aria-hidden className="size-3.5" />}
          hint="Only the prefix is visible after you save the full key."
        >
          <div className="flex items-stretch gap-2">
            <pre
              aria-hidden="true"
              className="m-0 flex-1 select-all overflow-x-auto whitespace-pre-wrap break-all rounded-lg border border-border/70 bg-muted/60 px-4 py-3 font-mono text-small leading-relaxed text-foreground"
            >
              {maskedKey}
            </pre>
            <Button
              type="button"
              variant="outline"
              onClick={onCopy}
              aria-label="Copy masked key"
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
        </Field>

        <Field
          label="Key fingerprint"
          icon={<Fingerprint aria-hidden className="size-3.5" />}
          hint="The first eight characters of the key’s SHA-256 hash."
        >
          <code className="font-mono text-small tabular-nums text-foreground">
            {keyFingerprintShort}
          </code>
        </Field>

        {phase.kind === 'idle' || phase.kind === 'error' ? (
          <div className="flex items-center gap-3">
            <Button type="button" size="sm" onClick={onStartRotate}>
              <RotateCw aria-hidden className="size-3.5" />
              Rotate key
            </Button>
            <p className="text-caption text-muted-foreground">
              The old key stops working as soon as you confirm.
            </p>
          </div>
        ) : null}

        {phase.kind === 'error' ? (
          <Alert variant="destructive" className="border-destructive/40">
            <AlertTitle className="text-small font-semibold">Could not rotate the key</AlertTitle>
            <AlertDescription className="text-small">{phase.message}</AlertDescription>
          </Alert>
        ) : null}

        {phase.kind === 'confirming' ? (
          <Alert className="border-border/70 bg-muted/30 text-card-foreground">
            <AlertTitle className="text-small font-semibold">
              Rotate {maskedKey.split('…')[0]}?
            </AlertTitle>
            <AlertDescription className="text-small text-muted-foreground">
              The old plaintext will stop working the moment you confirm. Copy the new one
              immediately - this card will only show it once.
            </AlertDescription>
            <div className="flex flex-wrap items-center gap-2 pt-3">
              <Button type="button" size="sm" onClick={onConfirmRotate}>
                <RotateCw aria-hidden className="size-3.5" />
                Confirm rotation
              </Button>
              <Button type="button" variant="ghost" size="sm" onClick={onCancelRotate}>
                Cancel
              </Button>
            </div>
          </Alert>
        ) : null}

        {phase.kind === 'rotating' ? (
          <Alert className="border-border/70 bg-muted/30 text-card-foreground">
            <Loader2 aria-hidden className="size-4 animate-spin" />
            <div className="flex flex-col gap-1">
              <AlertTitle className="text-small font-semibold">Rotating&hellip;</AlertTitle>
              <AlertDescription className="text-small text-muted-foreground">
                Generating a new SHA-256 fingerprint and replacing the hash on the row.
              </AlertDescription>
            </div>
          </Alert>
        ) : null}

        {phase.kind === 'revealed' ? (
          <RevealedPanel
            apiKey={phase.apiKey}
            fingerprint={phase.keyFingerprintShort}
            hidden={hidden}
            copied={copied}
            onToggleHidden={() => setHidden((v) => !v)}
            onCopy={async () => {
              try {
                await navigator.clipboard.writeText(phase.apiKey);
                setCopied(true);
                toast.success('New API key copied to clipboard');
                window.setTimeout(() => setCopied(false), 1800);
              } catch {
                toast.error('Could not copy to clipboard. Select and copy manually.');
              }
            }}
            onAcknowledge={onAcknowledge}
          />
        ) : null}

        <Button asChild variant="link" size="sm" className="h-auto w-fit p-0 text-caption">
          <Link href={`/log?agentId=${encodeURIComponent(agentId)}`}>View this agent’s ledger</Link>
        </Button>
      </div>
    </DashboardCard>
  );
}

function Field({
  label,
  icon,
  hint,
  children,
}: {
  label: string;
  icon?: React.ReactNode;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-baseline justify-between gap-3">
        <span className="flex items-center gap-1.5 font-mono text-caption uppercase tracking-wide text-muted-foreground">
          {icon}
          {label}
        </span>
        {hint ? <span className="text-caption text-muted-foreground">{hint}</span> : null}
      </div>
      {children}
    </div>
  );
}

interface RevealedPanelProps {
  apiKey: string;
  fingerprint: string;
  hidden: boolean;
  copied: boolean;
  onToggleHidden: () => void;
  onCopy: () => void | Promise<void>;
  onAcknowledge: () => void;
}

function RevealedPanel({
  apiKey,
  fingerprint,
  hidden,
  copied,
  onToggleHidden,
  onCopy,
  onAcknowledge,
}: RevealedPanelProps) {
  return (
    <div className="flex flex-col gap-4">
      <Alert
        variant="destructive"
        className="border-destructive/40 bg-destructive/5 dark:bg-destructive/10"
      >
        <KeyRound aria-hidden className="size-4 text-destructive" />
        <div className="flex flex-col gap-1">
          <AlertTitle className="text-small font-semibold">
            Save this new key now &mdash; you can&apos;t see it again.
          </AlertTitle>
          <AlertDescription className="text-small text-muted-foreground">
            The previous plaintext has been invalidated server-side. Only this card holds the
            replacement. Store it somewhere safe before you continue.
          </AlertDescription>
        </div>
      </Alert>

      <div className="flex flex-col gap-2">
        <div className="flex items-baseline justify-between gap-3">
          <span className="font-mono text-caption uppercase tracking-wide text-muted-foreground">
            new apiKey
          </span>
          <Button
            type="button"
            size="sm"
            variant="ghost"
            onClick={onToggleHidden}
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
            {apiKey}
          </pre>
          <Button type="button" variant="outline" onClick={onCopy} className="h-auto px-3">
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

      <Button type="button" size="lg" onClick={onAcknowledge} className="w-full">
        I have saved my new key &mdash; continue
        <Check aria-hidden className="size-4" />
      </Button>

      <p className="text-caption text-muted-foreground">
        New fingerprint (sha256, first 8 chars):{' '}
        <span className="font-mono text-foreground">{fingerprint}</span>
      </p>
    </div>
  );
}
