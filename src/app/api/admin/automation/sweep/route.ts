//
// Admin-only manual trigger mirroring the `expire-authorizations` cron job in
// `ops/schedules.toml`. Marks expired `Authorization` tokens (`status: "authorized"`
// with `expiresAt <= now`) as `"expired"` and returns the swept count.

import 'server-only';
import { NextResponse } from 'next/server';
import { hasAdminRole } from '@/lib/business/engagement';
import { sweepExpired } from '@/lib/business/ledger';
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

  const now = new Date();
  const expiredCount = await sweepExpired(prisma, now);

  return NextResponse.json(
    {
      ranAtIso: now.toISOString(),
      expiredCount,
    },
    { status: 200 },
  );
}
