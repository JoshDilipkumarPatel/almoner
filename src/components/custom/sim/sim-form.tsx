// number of agents, recurring vs one-off) drive a deterministic policy block
// rendered in the browser. No network calls; runs entirely off local React
// state + the pure `runSim` helper at `src/lib/business/sim.ts`.

'use client';

import { ArrowRight } from 'lucide-react';
import Link from 'next/link';
import { useCallback, useMemo, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import {
  retentionLabel,
  runSim,
  type SimInput,
  type SimPolicy,
  usdFromCents,
} from '@/lib/business/sim';

const STAT_LABEL_CLASS = 'text-small text-muted-foreground';
const STAT_VALUE_CLASS = 'font-mono text-body tabular-nums text-foreground';
const STAT_VALUE_EMPHASIS =
  'font-mono text-body-lg tabular-nums text-brand-700 dark:text-brand-300';

export function SimForm() {
  const [useCase, setUseCase] = useState('');
  const [numberOfAgents, setNumberOfAgents] = useState(1);
  const [recurring, setRecurring] = useState(true);

  // No `Date.now`/`Math.random`/fetch on this path — see sim.ts.
  const [submitted, setSubmitted] = useState<null | SimInput>(null);

  const handleSubmit = useCallback(
    (event: React.FormEvent<HTMLFormElement>) => {
      event.preventDefault();
      setSubmitted({ numberOfAgents, recurring, useCase });
    },
    [numberOfAgents, recurring, useCase],
  );

  // Result memoised on (numberOfAgents, recurring) — useCase is decorative and
  // deliberately excluded from the memo dep.
  const result: SimPolicy | null = useMemo(() => {
    if (!submitted) return null;
    return runSim({
      numberOfAgents,
      recurring,
      useCase: submitted.useCase,
    });
  }, [submitted, numberOfAgents, recurring]);

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-8">
      {/* === INPUT ========================================================= */}
      <Card className="bg-card text-card-foreground shadow-sm">
        <CardHeader className="gap-2">
          <span className="text-eyebrow">Workload</span>
          <CardTitle className="text-h3 font-display tracking-tight">
            Describe the agent you&rsquo;re budgeting for.
          </CardTitle>
          <CardDescription>
            The free-text below is decorative — it isn&rsquo;t fed into the math, it just makes the
            simulator feel less like a black box. The two inputs that drive the cap set are the
            agent count and the recurring-vs-one-off mode.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-5 pt-1">
          <div className="flex flex-col gap-2">
            <Label htmlFor="sim-use-case" className="text-small text-foreground">
              Describe your agent&rsquo;s use case
            </Label>
            <Textarea
              id="sim-use-case"
              value={useCase}
              onChange={(event) => setUseCase(event.target.value)}
              rows={3}
              placeholder="e.g. One research agent summarising pages from a vendor allow-list of five, used by a three-person pod."
              spellCheck={false}
              className="resize-y text-small leading-relaxed"
              aria-describedby="sim-use-case-hint"
            />
            <p id="sim-use-case-hint" className="text-caption text-muted-foreground">
              Free text — not used in math. Tell us what the agent does so the simulator feels less
              like a black box.
            </p>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="flex flex-col gap-2">
              <Label htmlFor="sim-number-of-agents" className="text-small text-foreground">
                Number of agents
              </Label>
              <Input
                id="sim-number-of-agents"
                type="number"
                inputMode="numeric"
                min={1}
                max={10_000}
                step={1}
                value={numberOfAgents}
                onChange={(event) => {
                  const raw = Number.parseInt(event.target.value, 10);
                  setNumberOfAgents(Number.isFinite(raw) && raw >= 1 ? raw : 1);
                }}
                aria-describedby="sim-number-of-agents-hint"
              />
              <p id="sim-number-of-agents-hint" className="text-caption text-muted-foreground">
                Per-agent caps discount once you go past four — economies of scale.
              </p>
            </div>

            <div className="flex flex-col gap-2">
              <span className="text-small text-foreground">Spend profile</span>
              <fieldset className="grid grid-cols-2 gap-1 rounded-lg border border-border bg-card p-1 shadow-xs">
                <SpendProfileOption
                  name="sim-spend-profile"
                  value="recurring"
                  checked={recurring}
                  onChange={() => setRecurring(true)}
                  label="Recurring monthly spend"
                />
                <SpendProfileOption
                  name="sim-spend-profile"
                  value="oneoff"
                  checked={!recurring}
                  onChange={() => setRecurring(false)}
                  label="One-off purchases"
                />
              </fieldset>
              <p className="text-caption text-muted-foreground">
                Recurring matches{' '}
                <Link
                  href="/pricing#team"
                  className="font-medium text-foreground underline-offset-4 hover:underline"
                >
                  /pricing Team
                </Link>
                ; one-off matches Hobby.
              </p>
            </div>
          </div>

          <div className="flex items-center justify-end pt-1">
            <Button type="submit" size="lg">
              See recommended caps
              <ArrowRight className="size-4" aria-hidden />
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* === POLICY BLOCK ================================================== */}
      {result === null ? <EmptyState /> : <ResultState result={result} />}

      {/* === DISCLAIMER + WAITLIST CTA ==================================== */}
      <p className="text-small text-muted-foreground">
        Starting points, not guarantees; tune to your risk tolerance.
      </p>
    </form>
  );
}

function SpendProfileOption({
  name,
  value,
  checked,
  onChange,
  label,
}: {
  name: string;
  value: string;
  checked: boolean;
  onChange: () => void;
  label: string;
}) {
  return (
    <label
      className={
        'inline-flex h-9 cursor-pointer items-center justify-center rounded-md px-3 text-small font-medium transition-colors ' +
        (checked
          ? 'bg-primary text-primary-foreground shadow-xs'
          : 'text-muted-foreground hover:text-foreground')
      }
    >
      <input
        type="radio"
        name={name}
        value={value}
        checked={checked}
        onChange={onChange}
        className="sr-only"
      />
      {label}
    </label>
  );
}

function EmptyState() {
  return (
    <Card className="border-dashed bg-background/40 text-card-foreground shadow-none">
      <CardContent className="flex flex-col items-center gap-3 p-10 text-center sm:p-14">
        <span className="text-eyebrow text-muted-foreground">policy block</span>
        <h3 className="text-h3 font-display tracking-tight text-foreground">
          Describe the workload above.
        </h3>
        <p className="max-w-md text-body text-muted-foreground">
          The simulator renders three stats — per-agent monthly cap, a per-tool allowance, and an
          audit-log retention window — keyed off the agent count and whether the spend is recurring
          or one-off. Hit <em>See recommended caps</em> to see them.
        </p>
      </CardContent>
    </Card>
  );
}

function ResultState({ result }: { result: SimPolicy }) {
  return (
    <Card className="bg-card text-card-foreground shadow-sm">
      <CardHeader className="gap-2">
        <span className="text-eyebrow">Recommended caps</span>
        <CardTitle className="text-h3 font-display tracking-tight">
          {result.recurring ? 'Steady-state monthly spend.' : 'One-off, burst-priced spend.'}
        </CardTitle>
        <CardDescription>
          {result.recurring
            ? 'A monthly run-rate — geared for agents that spend continuously across the month.'
            : 'A purchase-by-purchase window — geared for short-lived or one-time agent spending.'}
        </CardDescription>
      </CardHeader>
      <CardContent className="pt-1">
        <dl className="grid gap-x-6 gap-y-5 sm:grid-cols-2">
          <Stat
            label="Per-agent monthly cap"
            value={
              <span className={STAT_VALUE_EMPHASIS}>
                {usdFromCents(result.perAgentMonthlyCapUSDCents)}
              </span>
            }
            footnote={`${usdFromCents(result.totalFleetMonthlyUSDCents)} total fleet across the fleet`}
          />
          <Stat
            label="Per-tool allowance"
            value={
              <span className={STAT_VALUE_CLASS}>
                {usdFromCents(result.perToolAllowanceUSDCents)}
              </span>
            }
            footnote="= ceil(10% of per-agent cap, floor 50¢)"
          />
          <Stat
            label="Audit-log retention window"
            value={
              <span className={STAT_VALUE_CLASS}>
                {retentionLabel(result.auditLogRetentionWindowDays)}
              </span>
            }
            footnote={`matches ${result.recurring ? 'Team' : 'Hobby'} tier retention`}
          />
        </dl>
      </CardContent>
    </Card>
  );
}

function Stat({
  label,
  value,
  footnote,
}: {
  label: string;
  value: React.ReactNode;
  footnote?: string;
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <dt className={STAT_LABEL_CLASS}>{label}</dt>
      <dd>{value}</dd>
      {footnote ? <p className="text-caption text-muted-foreground/80">{footnote}</p> : null}
    </div>
  );
}
