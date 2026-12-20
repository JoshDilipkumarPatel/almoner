'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/components/ui/form';
import { Input } from '@/components/ui/input';
import { apiFetch } from '@/lib/api-client';
import { VendorItem, VendorPolicy } from '@/lib/contracts/allowlist';
import { applyServerErrors } from '@/lib/forms';

interface VendorFormProps {
  item?: VendorItem;
  onSaved: () => void;
  onCancel?: () => void;
}

export function VendorForm({ item, onSaved, onCancel }: VendorFormProps) {
  const form = useForm<VendorPolicy>({
    resolver: zodResolver(VendorPolicy),
    defaultValues: item ? VendorPolicy.parse(item) : { name: '' },
  });

  const onSubmit = form.handleSubmit(async (values) => {
    try {
      const vendor = await apiFetch(item ? `/api/allowlist/${item.id}` : '/api/allowlist', {
        method: item ? 'PATCH' : 'POST',
        body: JSON.stringify(values),
        schema: VendorItem,
      });
      if (!item) form.reset();
      onSaved();
      toast.success(`${item ? 'Updated' : 'Added'} ${vendor.name}.`);
    } catch (error) {
      if (error instanceof Error && applyServerErrors(error.cause, form.setError)) return;
      toast.error('Could not save the vendor. Refresh the list and try again.');
    }
  });

  return (
    <Form {...form}>
      <form onSubmit={onSubmit} className="flex flex-col gap-4" noValidate>
        <div className="grid gap-4 sm:grid-cols-3">
          <FormField
            control={form.control}
            name="name"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Vendor name</FormLabel>
                <FormControl>
                  <Input placeholder="example.fetch" {...field} />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
          {(['dailyCap', 'perCallCap'] as const).map((key) => (
            <FormField
              key={key}
              control={form.control}
              name={key}
              render={({ field }) => (
                <FormItem>
                  <FormLabel>{key === 'dailyCap' ? 'Daily cap' : 'Per-call cap'} (cents)</FormLabel>
                  <FormControl>
                    <Input
                      {...field}
                      type="number"
                      inputMode="numeric"
                      min={0}
                      step={1}
                      placeholder={key === 'dailyCap' ? '2500' : '100'}
                      value={Number.isFinite(field.value) ? field.value : ''}
                      onChange={(event) => field.onChange(event.target.valueAsNumber)}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
          ))}
        </div>
        <div className="flex justify-end gap-2">
          {onCancel && (
            <Button
              type="button"
              variant="outline"
              disabled={form.formState.isSubmitting}
              onClick={onCancel}
            >
              Cancel
            </Button>
          )}
          <Button type="submit" disabled={form.formState.isSubmitting}>
            {form.formState.isSubmitting ? 'Saving…' : item ? 'Save changes' : 'Add vendor'}
          </Button>
        </div>
      </form>
    </Form>
  );
}
