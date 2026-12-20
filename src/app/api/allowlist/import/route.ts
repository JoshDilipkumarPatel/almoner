import 'server-only';
import { NextResponse } from 'next/server';
import { changeVendors, vendorError } from '@/lib/business/allowlist';
import { VendorImport, VendorImportResult } from '@/lib/contracts/allowlist';
import { requireAuth } from '@/lib/require-auth';

export async function POST(req: Request) {
  try {
    const { id: userId } = await requireAuth(req);
    const parsed = VendorImport.safeParse(await req.json().catch(() => null));
    if (!parsed.success) {
      const issue = parsed.error.issues[0];
      const row = issue?.path[1];
      const prefix = typeof row === 'number' ? `Row ${row + 1}: ` : '';
      return NextResponse.json(
        { errors: { rows: prefix + (issue?.message ?? 'Invalid import data.') } },
        { status: 400 },
      );
    }
    const items = await changeVendors(userId, 'vendors_imported', (tx) =>
      tx.vendor.createManyAndReturn({
        data: parsed.data.rows.map((row) => ({ ...row, userId, normalizedName: row.name })),
      }),
    );
    return NextResponse.json(
      VendorImportResult.parse({ inserted: items.length, items, errors: [] }),
      { status: 201 },
    );
  } catch (error) {
    return vendorError(error, true);
  }
}
