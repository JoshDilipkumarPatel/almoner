'use client';

import { Pause, Play } from 'lucide-react';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { toast } from 'sonner';
import { DashboardCard } from '@/components/custom/dashboard/dashboard-card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { apiFetch } from '@/lib/api-client';
import { type AgentCaps, WalletSettings, type WalletUpdate } from '@/lib/contracts/agents';
import { applyServerErrors } from '@/lib/forms';
import { cents, dollarInput, dollars } from './currency';

const fields = [
  ['dailyCapCents', 'Daily limit'],
  ['perToolCapCents', 'Daily limit per tool'],
  ['perCallCapCents', 'Limit per call'],
] as const;

function asDollars(caps: AgentCaps) {
  return {
    dailyCapCents: dollars(caps.dailyCapCents),
    perToolCapCents: dollars(caps.perToolCapCents),
    perCallCapCents: dollars(caps.perCallCapCents),
  };
}

export function AgentSpendCapCard({
  agentRowId,
  settings,
  onSaved,
}: {
  agentRowId: string;
  settings: WalletSettings;
  onSaved: (wallet: WalletSettings) => void;
}) {
  const { frozen, caps, accountCaps } = settings;
  const [pending, setPending] = useState(false);
  const {
    register,
    handleSubmit,
    setError,
    reset,
    formState: { errors, isDirty },
  } = useForm({
    defaultValues: asDollars(caps),
  });

  async function update(change: WalletUpdate) {
    setPending(true);
    try {
      const wallet = await apiFetch(`/api/agents/${encodeURIComponent(agentRowId)}`, {
        method: 'PATCH',
        body: JSON.stringify(change),
        schema: WalletSettings,
      });
      if ('caps' in change) {
        reset(asDollars(wallet.caps));
        toast.success('Wallet limits saved');
      } else {
        toast.success(wallet.frozen ? 'Wallet frozen' : 'Wallet unfrozen');
      }
      onSaved(wallet);
    } catch (error) {
      if (error instanceof Error && applyServerErrors(error.cause, setError)) return;
      toast.error('Could not update this wallet. Refresh and try again.');
    } finally {
      setPending(false);
    }
  }

  const save = handleSubmit((values) =>
    update({
      caps: {
        dailyCapCents: cents(values.dailyCapCents),
        perToolCapCents: cents(values.perToolCapCents),
        perCallCapCents: cents(values.perCallCapCents),
      },
    }),
  );

  return (
    <DashboardCard
      title="Wallet limits"
      description="Set this agent’s limits in USD. All agents also share the account limits."
      action={
        <Badge variant={frozen ? 'destructive' : 'outline'}>{frozen ? 'Frozen' : 'Active'}</Badge>
      }
    >
      <form onSubmit={save} className="grid gap-4">
        <div className="grid gap-4 sm:grid-cols-3">
          {fields.map(([name, label]) => (
            <div key={name} className="grid content-start gap-2">
              <Label htmlFor={name}>{label} ($)</Label>
              <Input
                id={name}
                inputMode="decimal"
                disabled={pending}
                aria-invalid={!!errors[name]}
                aria-describedby={`${name}-help`}
                className="font-mono tabular-nums"
                {...register(name, dollarInput)}
              />
              <span id={`${name}-help`} className="text-caption text-muted-foreground">
                {errors[name] ? (
                  <span role="alert" className="text-destructive">
                    {errors[name]?.message}
                  </span>
                ) : (
                  <>Account maximum ${dollars(accountCaps[name])}</>
                )}
              </span>
            </div>
          ))}
        </div>
        {errors.root?.message && (
          <p role="alert" className="text-small text-destructive">
            {errors.root.message}
          </p>
        )}
        <Button type="submit" size="sm" className="w-fit" disabled={pending || !isDirty}>
          Save limits
        </Button>
      </form>
      <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4">
        <p className="max-w-xl text-small text-muted-foreground">
          {frozen
            ? 'New authorizations and settlements are paused. Existing receipts are still available.'
            : 'Freeze this wallet to block new authorizations and settlement of open holds.'}
        </p>
        <Button
          type="button"
          size="sm"
          variant="outline"
          onClick={() => void update({ frozen: !frozen })}
          disabled={pending}
        >
          {frozen ? <Play aria-hidden /> : <Pause aria-hidden />}
          {frozen ? 'Unfreeze wallet' : 'Freeze wallet'}
        </Button>
      </div>
    </DashboardCard>
  );
}
