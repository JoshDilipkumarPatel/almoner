import 'server-only';
import { NextResponse } from 'next/server';
import { changeVendors, vendorError, vendorItem } from '@/lib/business/allowlist';
import { VendorCreate, VendorList } from '@/lib/contracts/allowlist';
import { prisma } from '@/lib/db';
import { requireAuth } from '@/lib/require-auth';

export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  try {
    const { id: userId } = await requireAuth(req);
    const rows = await prisma.vendor.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
    });
    return NextResponse.json(VendorList.parse({ items: rows.map(vendorItem) }), {
      headers: { 'Cache-Control': 'private, no-store' },
    });
  } catch (error) {
    return vendorError(error);
  }
}

export async function POST(req: Request) {
  try {
    const { id: userId } = await requireAuth(req);
    const parsed = VendorCreate.safeParse(await req.json().catch(() => null));
    if (!parsed.success) {
      return NextResponse.json({ errors: parsed.error.flatten() }, { status: 400 });
    }
    const [item] = await changeVendors(userId, 'vendor_added', async (tx) => [
      await tx.vendor.create({
        data: { ...parsed.data, userId, normalizedName: parsed.data.name },
      }),
    ]);
    return NextResponse.json(item, { status: 201 });
  } catch (error) {
    return vendorError(error);
  }
}
