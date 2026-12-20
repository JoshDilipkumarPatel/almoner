import 'server-only';
import { NextResponse } from 'next/server';
import { changeVendors, vendorError } from '@/lib/business/allowlist';
import { VendorPatch } from '@/lib/contracts/allowlist';
import { requireAuth } from '@/lib/require-auth';

interface RouteParams {
  params: Promise<{ id: string }>;
}

export async function PATCH(req: Request, { params }: RouteParams) {
  try {
    const { id: userId } = await requireAuth(req);
    const { id } = await params;
    const parsed = VendorPatch.safeParse(await req.json().catch(() => null));
    if (!parsed.success) {
      return NextResponse.json({ errors: parsed.error.flatten() }, { status: 400 });
    }
    const [item] = await changeVendors(userId, 'vendor_updated', async (tx) => [
      await tx.vendor.update({
        where: { id, userId },
        data: { ...parsed.data, normalizedName: parsed.data.name },
      }),
    ]);
    return NextResponse.json(item);
  } catch (error) {
    return vendorError(error);
  }
}

export async function DELETE(req: Request, { params }: RouteParams) {
  try {
    const { id: userId } = await requireAuth(req);
    const { id } = await params;
    await changeVendors(userId, 'vendor_removed', async (tx) => [
      await tx.vendor.delete({ where: { id, userId } }),
    ]);
    return new NextResponse(null, { status: 204 });
  } catch (error) {
    return vendorError(error);
  }
}
