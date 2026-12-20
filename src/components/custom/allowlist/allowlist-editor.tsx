'use client';

import { FileUp, Plus } from 'lucide-react';
import Link from 'next/link';
import { useCallback, useEffect, useRef, useState } from 'react';
import { CsvImport } from '@/components/custom/allowlist/csv-import';
import { VendorForm } from '@/components/custom/allowlist/vendor-form';
import { VendorTable } from '@/components/custom/allowlist/vendor-table';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { apiFetch } from '@/lib/api-client';
import { useSession } from '@/lib/auth-client';
import { type VendorItem, VendorList } from '@/lib/contracts/allowlist';

export function AllowlistEditor() {
  const { data, isPending } = useSession();
  if (isPending) return <output>Loading your account…</output>;
  if (data?.user) return <AccountVendors key={data.user.id} />;
  return (
    <div className="flex flex-wrap items-center gap-4">
      <Button asChild>
        <Link href="/login">Sign in to manage vendors</Link>
      </Button>
    </div>
  );
}

function AccountVendors() {
  const [items, setItems] = useState<VendorItem[] | null>(null);
  const [failed, setFailed] = useState(false);
  const request = useRef(0);

  const refresh = useCallback(async () => {
    const id = ++request.current;
    try {
      const data = await apiFetch('/api/allowlist', { schema: VendorList, cache: 'no-store' });
      if (request.current !== id) return;
      setItems(data.items);
      setFailed(false);
    } catch {
      if (request.current === id) setFailed(true);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  if (failed) {
    return (
      <div className="flex flex-wrap items-center gap-4">
        <p role="alert">Could not load your vendor list.</p>
        <Button variant="outline" onClick={refresh}>
          Retry
        </Button>
      </div>
    );
  }
  if (!items) return <output>Loading vendors…</output>;

  return (
    <>
      <Card>
        <CardHeader>
          <CardTitle>Your vendors</CardTitle>
          <CardDescription>
            {items.length
              ? 'Only listed vendors can receive new authorizations. Changes apply to every agent in this account.'
              : 'With an empty list, only the sandbox tool example.fetch is available. Adding your first vendor replaces that default.'}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <VendorTable items={items} onChange={refresh} />
        </CardContent>
      </Card>

      <Tabs defaultValue="add" className="min-w-0">
        <TabsList>
          <TabsTrigger value="add">
            <Plus className="mr-1.5 size-3.5" aria-hidden />
            Add vendor
          </TabsTrigger>
          <TabsTrigger value="import">
            <FileUp className="mr-1.5 size-3.5" aria-hidden />
            Import CSV
          </TabsTrigger>
        </TabsList>
        <TabsContent value="add">
          <Card>
            <CardHeader>
              <CardTitle>Add a vendor</CardTitle>
              <CardDescription>
                Use the tool name from the authorization request. Enter limits in USD cents. A zero
                cap blocks new charges.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <VendorForm onSaved={refresh} />
            </CardContent>
          </Card>
        </TabsContent>
        <TabsContent value="import">
          <Card>
            <CardHeader>
              <CardTitle>Import vendors</CardTitle>
              <CardDescription>
                Import up to 500 vendors at once. Caps use USD cents. Endpoints and tags are
                optional notes and have no effect on authorizations.
              </CardDescription>
            </CardHeader>
            <CardContent className="min-w-0">
              <CsvImport onImported={refresh} />
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
      <div className="flex flex-wrap gap-3">
        <Button asChild variant="outline">
          <Link href="/dashboard/agents">Manage agent limits</Link>
        </Button>
        <Button asChild variant="ghost">
          <Link href="/log">View transaction log</Link>
        </Button>
      </div>
    </>
  );
}
