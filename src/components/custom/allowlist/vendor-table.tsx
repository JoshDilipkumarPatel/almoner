'use client';

import { Pencil, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import { z } from 'zod';
import { VendorForm } from '@/components/custom/allowlist/vendor-form';
import { Button } from '@/components/ui/button';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { apiFetch } from '@/lib/api-client';
import type { VendorItem } from '@/lib/contracts/allowlist';

const usd = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });

interface VendorTableProps {
  items: VendorItem[];
  onChange: () => void;
}

export function VendorTable({ items, onChange }: VendorTableProps) {
  const [editing, setEditing] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  const remove = async (item: VendorItem) => {
    const note = items.length === 1 ? ' Only example.fetch will be available in the sandbox.' : '';
    if (!window.confirm(`Remove ${item.name} for all agents?${note}`)) return;
    setPending(true);
    try {
      await apiFetch(`/api/allowlist/${item.id}`, { method: 'DELETE', schema: z.null() });
      onChange();
      toast.success(`Removed ${item.name}.`);
    } catch {
      toast.error('Could not remove vendor.');
    } finally {
      setPending(false);
    }
  };

  if (!items.length) {
    return (
      <p className="rounded-md border border-dashed px-4 py-6 text-center text-small text-muted-foreground">
        Add a vendor or import a CSV below.
      </p>
    );
  }

  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>Vendor</TableHead>
          <TableHead className="text-right">Daily cap</TableHead>
          <TableHead className="text-right">Per-call cap</TableHead>
          <TableHead className="text-right">Actions</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {items.map((item) =>
          editing === item.id ? (
            <TableRow key={item.id}>
              <TableCell colSpan={4}>
                <VendorForm
                  item={item}
                  onCancel={() => setEditing(null)}
                  onSaved={() => {
                    setEditing(null);
                    onChange();
                  }}
                />
              </TableCell>
            </TableRow>
          ) : (
            <TableRow key={item.id}>
              <TableCell className="break-all font-mono">{item.name}</TableCell>
              <TableCell className="text-right tabular-nums">
                {usd.format(item.dailyCap / 100)}
              </TableCell>
              <TableCell className="text-right tabular-nums">
                {usd.format(item.perCallCap / 100)}
              </TableCell>
              <TableCell>
                <div className="flex justify-end gap-1">
                  <Button
                    type="button"
                    size="icon"
                    variant="ghost"
                    onClick={() => setEditing(item.id)}
                    disabled={pending || editing !== null}
                    aria-label={`Edit ${item.name}`}
                  >
                    <Pencil className="size-4" aria-hidden />
                  </Button>
                  <Button
                    type="button"
                    size="icon"
                    variant="ghost"
                    onClick={() => remove(item)}
                    disabled={pending || editing !== null}
                    aria-label={`Remove ${item.name}`}
                  >
                    <Trash2 className="size-4" aria-hidden />
                  </Button>
                </div>
              </TableCell>
            </TableRow>
          ),
        )}
      </TableBody>
    </Table>
  );
}
