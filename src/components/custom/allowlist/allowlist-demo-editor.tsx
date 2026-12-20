//
// Zero network calls: initializes from `SEED_ALLOWLIST_VENDORS` and prepends
// validated examples to browser state. Signed-in users get the account editor.

'use client';

import { Info, ListChecks, Plus, RotateCcw } from 'lucide-react';
import { type FormEvent, useId, useState } from 'react';
import { toast } from 'sonner';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import {
  type DemoVendorEntry,
  type DemoVendorErrors,
  formatUsd,
  SEED_ALLOWLIST_VENDORS,
  validateAllowlistDraft,
} from '@/lib/business/allowlist-demo';

export function AllowlistDemoEditor() {
  const [vendors, setVendors] = useState<DemoVendorEntry[]>(() => [...SEED_ALLOWLIST_VENDORS]);
  const [name, setName] = useState('');
  const [maxPerCharge, setMaxPerCharge] = useState('');
  const [maxDaily, setMaxDaily] = useState('');
  const [errors, setErrors] = useState<DemoVendorErrors>({});
  const [addedCount, setAddedCount] = useState(0);

  const nameId = useId();
  const perChargeId = useId();
  const dailyId = useId();

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const result = validateAllowlistDraft({ name, maxPerCharge, maxDaily }, vendors);
    if (!result.ok) {
      setErrors(result.errors);
      return;
    }

    const newEntry: DemoVendorEntry = {
      id: `local-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      ...result.entry,
    };

    // Prepend client-side only — no network calls fire.
    setVendors((prev) => [newEntry, ...prev]);
    setAddedCount((c) => c + 1);
    setName('');
    setMaxPerCharge('');
    setMaxDaily('');
    setErrors({});
    toast.success(`Added ${newEntry.name} to the demo allow-list.`);
  }

  function handleReset() {
    setVendors([...SEED_ALLOWLIST_VENDORS]);
    setAddedCount(0);
    setErrors({});
    toast('Demo allow-list reset to sample vendors.');
  }

  return (
    <div className="flex flex-col gap-8">
      {/* === DEMO DISCLAIMER ================================================= */}
      <Alert className="border-border bg-muted/40">
        <Info aria-hidden className="size-4 text-brand-700 dark:text-brand-300" />
        <AlertTitle className="text-small font-semibold text-foreground">
          Try a sample allow-list
        </AlertTitle>
        <AlertDescription className="text-small text-muted-foreground">
          These sample vendors are local to this page. Sign in to set rules for your agents.
        </AlertDescription>
      </Alert>

      {/* === ADD VENDOR FORM CARD ============================================ */}
      <Card className="bg-card text-card-foreground shadow-sm">
        <CardHeader className="gap-2">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-col gap-1.5">
              <div className="flex items-center gap-2">
                <Plus className="size-4 text-brand-700 dark:text-brand-300" aria-hidden />
                <span className="text-eyebrow">Add vendor</span>
              </div>
              <CardTitle className="text-h3 font-display tracking-tight">
                Allow a new counterparty
              </CardTitle>
              <CardDescription>
                Choose a per-call limit and a daily budget for your sample vendor.
              </CardDescription>
            </div>
            <Badge variant="outline" className="w-fit font-mono text-foreground">
              Client-side only
            </Badge>
          </div>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit} noValidate className="grid gap-5 sm:grid-cols-3">
            <div className="flex flex-col gap-2">
              <Label htmlFor={nameId}>Vendor name</Label>
              <Input
                id={nameId}
                name="name"
                type="text"
                placeholder="e.g. exa.ai"
                value={name}
                onChange={(e) => {
                  setName(e.target.value);
                  if (errors.name) setErrors((prev) => ({ ...prev, name: undefined }));
                }}
                aria-invalid={Boolean(errors.name)}
                aria-describedby={errors.name ? `${nameId}-err` : undefined}
              />
              {errors.name ? (
                <p id={`${nameId}-err`} className="text-caption text-destructive" role="alert">
                  {errors.name}
                </p>
              ) : (
                <p className="text-caption text-muted-foreground">Domain or vendor identifier</p>
              )}
            </div>

            <div className="flex flex-col gap-2">
              <Label htmlFor={perChargeId}>Max per-charge ($)</Label>
              <Input
                id={perChargeId}
                name="maxPerCharge"
                type="number"
                inputMode="decimal"
                min="0.01"
                step="0.01"
                placeholder="25"
                value={maxPerCharge}
                onChange={(e) => {
                  setMaxPerCharge(e.target.value);
                  if (errors.maxPerCharge) {
                    setErrors((prev) => ({ ...prev, maxPerCharge: undefined }));
                  }
                }}
                aria-invalid={Boolean(errors.maxPerCharge)}
                aria-describedby={errors.maxPerCharge ? `${perChargeId}-err` : undefined}
              />
              {errors.maxPerCharge ? (
                <p id={`${perChargeId}-err`} className="text-caption text-destructive" role="alert">
                  {errors.maxPerCharge}
                </p>
              ) : (
                <p className="text-caption text-muted-foreground">Hard ceiling per single call</p>
              )}
            </div>

            <div className="flex flex-col gap-2">
              <Label htmlFor={dailyId}>Max daily ($)</Label>
              <Input
                id={dailyId}
                name="maxDaily"
                type="number"
                inputMode="decimal"
                min="0.01"
                step="0.01"
                placeholder="500"
                value={maxDaily}
                onChange={(e) => {
                  setMaxDaily(e.target.value);
                  if (errors.maxDaily) {
                    setErrors((prev) => ({ ...prev, maxDaily: undefined }));
                  }
                }}
                aria-invalid={Boolean(errors.maxDaily)}
                aria-describedby={errors.maxDaily ? `${dailyId}-err` : undefined}
              />
              {errors.maxDaily ? (
                <p id={`${dailyId}-err`} className="text-caption text-destructive" role="alert">
                  {errors.maxDaily}
                </p>
              ) : (
                <p className="text-caption text-muted-foreground">Daily vendor cap</p>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1 sm:col-span-3">
              <Button type="submit">
                <Plus aria-hidden className="mr-1.5 size-4" />
                Add vendor
              </Button>
              {addedCount > 0 ? (
                <Button type="button" variant="ghost" size="sm" onClick={handleReset}>
                  <RotateCcw aria-hidden className="mr-1.5 size-3.5" />
                  Reset sample data
                </Button>
              ) : null}
            </div>
          </form>
        </CardContent>
      </Card>

      {/* === ALLOWED VENDORS TABLE CARD ====================================== */}
      <Card className="bg-card text-card-foreground shadow-sm">
        <CardHeader className="gap-2">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-col gap-1.5">
              <div className="flex items-center gap-2">
                <ListChecks className="size-4 text-brand-700 dark:text-brand-300" aria-hidden />
                <span className="text-eyebrow">Allowed vendors</span>
              </div>
              <CardTitle className="text-h3 font-display tracking-tight">
                {vendors.length} {vendors.length === 1 ? 'vendor' : 'vendors'} in policy
              </CardTitle>
              <CardDescription>
                Use these examples to try out daily and per-call limits.
              </CardDescription>
            </div>
            <Badge variant="outline" className="w-fit font-mono text-foreground">
              Sample policy
            </Badge>
          </div>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto rounded-lg border border-border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Vendor</TableHead>
                  <TableHead className="text-right">Per-charge cap</TableHead>
                  <TableHead className="text-right">Daily cap</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {vendors.map((vendor) => (
                  <TableRow key={vendor.id}>
                    <TableCell className="font-mono text-small font-medium text-foreground">
                      {vendor.name}
                    </TableCell>
                    <TableCell className="text-right font-mono text-small tabular-nums text-foreground">
                      {formatUsd(vendor.maxPerChargeUsd)}
                    </TableCell>
                    <TableCell className="text-right font-mono text-small tabular-nums text-foreground">
                      {formatUsd(vendor.maxDailyUsd)}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
