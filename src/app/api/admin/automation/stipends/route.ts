// Admin-only manual trigger for monthly recurring stipend allocation.

import 'server-only';
import { NextResponse } from 'next/server';
import { hasAdminRole } from '@/lib/business/engagement';
import { allocateMonthlyStipends } from '@/lib/business/ledger-core.mjs';
import { prisma } from '@/lib/db';
import { getSessionUser } from '@/lib/require-auth';

export const dynamic = 'force-dynamic';

export async function POST() {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  if (!hasAdminRole(user.role)) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  return NextResponse.json(await allocateMonthlyStipends(prisma, new Date()));
}
