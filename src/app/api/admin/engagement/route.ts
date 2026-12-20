//
// Admin-only endpoint powering the internal Signups & Quickstart Engagement
// view at `/dashboard/engagement`.
//   • 401 if unauthenticated
//   • 403 if authenticated user does not have role `admin`
//   • 200 with `AdminEngagementResponse` (waitlist signups + agents/users +
//     discover → authorize → settle funnel summary).
//
// Never redirects a fetch (per `src/lib/require-admin.ts` guidance).

import 'server-only';
import { NextResponse } from 'next/server';
import { buildEngagementSnapshot, hasAdminRole } from '@/lib/business/engagement';
import { AdminEngagementResponse } from '@/lib/contracts/admin-engagement';
import { prisma } from '@/lib/db';
import { getSessionUser } from '@/lib/require-auth';

export const dynamic = 'force-dynamic';

export async function GET() {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  if (!hasAdminRole(user.role)) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  const [waitlist, users, agents, stepEvents] = await Promise.all([
    prisma.waitlistEntry.findMany({
      orderBy: { createdAt: 'desc' },
      select: {
        id: true,
        email: true,
        createdAt: true,
      },
    }),
    prisma.user.findMany({
      orderBy: { createdAt: 'desc' },
      select: {
        id: true,
        name: true,
        email: true,
        createdAt: true,
      },
    }),
    prisma.agent.findMany({
      orderBy: { createdAt: 'desc' },
      select: {
        id: true,
        userId: true,
        agentId: true,
        keyPrefix: true,
        createdAt: true,
        lastUsedAt: true,
      },
    }),
    prisma.quickstartStepEvent.findMany({
      orderBy: { createdAt: 'asc' },
      select: {
        id: true,
        userId: true,
        agentId: true,
        email: true,
        step: true,
        createdAt: true,
      },
    }),
  ]);

  const snapshot = buildEngagementSnapshot({
    waitlist,
    users,
    agents,
    stepEvents,
  });

  const payload = AdminEngagementResponse.parse(snapshot);
  return NextResponse.json(payload, { status: 200 });
}
