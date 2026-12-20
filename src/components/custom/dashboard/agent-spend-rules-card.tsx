'use client';

import { Plus, Trash2 } from 'lucide-react';
import Link from 'next/link';
import { useFieldArray, useForm } from 'react-hook-form';
import { toast } from 'sonner';
import { DashboardCard } from '@/components/custom/dashboard/dashboard-card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { apiFetch } from '@/lib/api-client';
import { AgentSpendRules, type AgentSpendRulesUpdate } from '@/lib/contracts/agents';
import { applyServerErrors } from '@/lib/forms';
import { cents, dollarInput, dollars } from './currency';

function formValues({ items }: AgentSpendRules) {
  return {
    items: items.map((rule) => ({
      toolName: rule.toolName,
      perCallCapCents: dollars(rule.perCallCapCents),
      monthlyCapCents: dollars(rule.monthlyCapCents),
    })),
  };
}

export function AgentSpendRulesCard({
  agentRowId,
  availableTools,
  initial,
  onSaved,
}: {
  agentRowId: string;
  availableTools: string[];
  initial: AgentSpendRules;
  onSaved: (rules: AgentSpendRules) => void;
}) {
  const {
    register,
    handleSubmit,
    setError,
    control,
    reset,
    formState: { errors, isSubmitting, isDirty },
  } = useForm({ defaultValues: formValues(initial) });
  const { fields, append, remove } = useFieldArray({ control, name: 'items' });

  const submit = handleSubmit(async (values) => {
    const body: AgentSpendRulesUpdate = {
      items: values.items.map((row) => ({
        toolName: row.toolName.trim(),
        monthlyCapCents: cents(row.monthlyCapCents),
        perCallCapCents: cents(row.perCallCapCents),
      })),
    };
    try {
      const rules = await apiFetch(`/api/agents/${encodeURIComponent(agentRowId)}/spend-rules`, {
        method: 'POST',
        body: JSON.stringify(body),
        schema: AgentSpendRules,
      });
      reset(formValues(rules));
      onSaved(rules);
      toast.success('Tool limits saved');
    } catch (error) {
      if (error instanceof Error && applyServerErrors(error.cause, setError)) return;
      toast.error('Could not save tool limits. Refresh and try again.');
    }
  });

  return (
    <DashboardCard
      title="Tool limits"
      description="Set monthly and per-call limits for individual tools. A zero limit blocks spending on that tool."
    >
      <form onSubmit={submit} className="flex flex-col gap-4">
        <p className="text-small text-muted-foreground">
          Manage approved vendors in the{' '}
          <Link
            href="/dashboard/vendors"
            className="font-medium text-foreground underline underline-offset-4"
          >
            vendor allow-list
          </Link>
          . Adding a limit here does not grant permission to pay a vendor.
        </p>
        <datalist id="vendor-names">
          {availableTools.map((name) => (
            <option key={name} value={name} />
          ))}
        </datalist>
        {fields.length === 0 && (
          <p className="rounded-lg border border-dashed border-border px-4 py-3 text-small text-muted-foreground">
            No additional tool limits. Wallet and vendor limits still apply.
          </p>
        )}
        {fields.map((field, index) => (
          <div
            key={field.id}
            className="grid grid-cols-2 items-start gap-3 border-t border-border pt-4 md:grid-cols-[2fr_1fr_1fr_auto]"
          >
            <div className="col-span-2 grid gap-2 md:col-span-1">
              <Label htmlFor={field.id}>Tool name</Label>
              <Input
                id={field.id}
                list="vendor-names"
                maxLength={120}
                placeholder="Choose or enter a tool"
                className="font-mono"
                disabled={isSubmitting}
                aria-invalid={!!errors.items?.[index]?.toolName}
                {...register(`items.${index}.toolName`, { required: 'Enter a tool name.' })}
              />
              {errors.items?.[index]?.toolName && (
                <span role="alert" className="text-caption text-destructive">
                  {errors.items[index]?.toolName?.message}
                </span>
              )}
            </div>
            {(['monthlyCapCents', 'perCallCapCents'] as const).map((name) => (
              <div key={name} className="grid gap-2">
                <Label htmlFor={`${field.id}-${name}`}>
                  {name === 'monthlyCapCents' ? 'Monthly ($)' : 'Per call ($)'}
                </Label>
                <Input
                  id={`${field.id}-${name}`}
                  inputMode="decimal"
                  disabled={isSubmitting}
                  aria-invalid={!!errors.items?.[index]?.[name]}
                  className="font-mono tabular-nums"
                  {...register(`items.${index}.${name}`, dollarInput)}
                />
                {errors.items?.[index]?.[name] && (
                  <span role="alert" className="text-caption text-destructive">
                    {errors.items[index]?.[name]?.message}
                  </span>
                )}
              </div>
            ))}
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="w-fit md:mt-6"
              onClick={() => remove(index)}
              disabled={isSubmitting}
              aria-label={`Remove tool limit ${index + 1}`}
            >
              <Trash2 aria-hidden /> Remove
            </Button>
          </div>
        ))}
        {errors.root?.message && (
          <p className="text-small text-destructive" role="alert">
            {errors.root.message}
          </p>
        )}
        <div className="flex flex-wrap items-center gap-3">
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={isSubmitting}
            onClick={() =>
              append({ toolName: '', monthlyCapCents: '0.00', perCallCapCents: '0.00' })
            }
          >
            <Plus aria-hidden /> Add tool
          </Button>
          <Button type="submit" size="sm" disabled={isSubmitting || !isDirty}>
            Save tool limits
          </Button>
        </div>
      </form>
    </DashboardCard>
  );
}
