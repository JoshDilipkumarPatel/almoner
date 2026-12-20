import 'server-only';
import type { Prisma, Vendor } from '@prisma/client';
import { NextResponse } from 'next/server';
import { recordPolicyChange } from '@/lib/business/ledger';
import { lockAccount } from '@/lib/business/wallet';
import { VendorItem } from '@/lib/contracts/allowlist';
import { prisma } from '@/lib/db';

export function vendorItem(row: Vendor) {
  return VendorItem.parse({ ...row, createdAt: row.createdAt.toISOString() });
}

type VendorChange = 'vendor_added' | 'vendor_updated' | 'vendor_removed' | 'vendors_imported';

export async function changeVendors(
  userId: string,
  action: VendorChange,
  write: (tx: Prisma.TransactionClient) => Promise<Vendor[]>,
) {
  return prisma.$transaction(
    async (tx) => {
      await lockAccount(tx, userId);
      const items = (await write(tx)).map(vendorItem);

      // Do not attach policy events to pre-issuance demo wallets.
      const wallets = await tx.wallet.findMany({
        where: { userId, agentRowId: { not: null } },
      });
      const vendors = items.map(({ id, name, dailyCap, perCallCap }) => ({
        id,
        name,
        dailyCap,
        perCallCap,
      }));
      for (const wallet of wallets) {
        await recordPolicyChange(tx, wallet, { action, vendors });
      }
      return items;
    },
    { isolationLevel: 'ReadCommitted', timeout: 30_000 },
  );
}

export function vendorError(error: unknown, importing = false) {
  if (error instanceof Response) return error;
  if (error && typeof error === 'object' && 'code' in error) {
    if (error.code === 'P2025') {
      return NextResponse.json({ error: 'Vendor not found.' }, { status: 404 });
    }
    if (error.code === 'P2002') {
      const errors = importing
        ? { rows: 'A vendor is already on your allow-list. No rows were imported.' }
        : { name: 'This vendor is already on your allow-list.' };
      return NextResponse.json({ errors }, { status: 409 });
    }
  }
  return NextResponse.json({ error: 'Could not process the vendor list.' }, { status: 500 });
}
