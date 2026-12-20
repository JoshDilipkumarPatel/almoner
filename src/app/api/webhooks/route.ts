// Lists and registers customer webhook endpoints for real-time spend alerts.

import 'server-only';
import { NextResponse } from 'next/server';
import { mintWebhookSigningKey, WebhookCreateSchema } from '@/lib/business/webhooks';
import { prisma } from '@/lib/db';
import { requireAuth, type SessionUser } from '@/lib/require-auth';

export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  let user: SessionUser;
  try {
    user = await requireAuth(req);
  } catch (res) {
    return res as Response;
  }

  const rows = await prisma.webhookEndpoint.findMany({
    where: { userId: user.id },
    orderBy: { createdAt: 'desc' },
    select: {
      id: true,
      url: true,
      events: true,
      active: true,
      createdAt: true,
    },
  });

  return NextResponse.json({
    items: rows.map((row) => ({
      id: row.id,
      url: row.url,
      events: row.events,
      active: row.active,
      createdAtIso: row.createdAt.toISOString(),
    })),
  });
}

export async function POST(req: Request) {
  let user: SessionUser;
  try {
    user = await requireAuth(req);
  } catch (res) {
    return res as Response;
  }

  const raw = await req.json().catch(() => null);
  const parsed = WebhookCreateSchema.safeParse(raw);
  if (!parsed.success) {
    return NextResponse.json({ errors: parsed.error.flatten().fieldErrors }, { status: 400 });
  }

  const signingKey = mintWebhookSigningKey();
  const created = await prisma.webhookEndpoint.create({
    data: {
      userId: user.id,
      url: parsed.data.url,
      signingKey,
      events: parsed.data.events,
      active: true,
    },
    select: {
      id: true,
      url: true,
      events: true,
      active: true,
      createdAt: true,
    },
  });

  // Reveal signingKey once on creation (never returned on GET).
  return NextResponse.json(
    {
      id: created.id,
      url: created.url,
      events: created.events,
      active: created.active,
      signingKey,
      createdAtIso: created.createdAt.toISOString(),
    },
    { status: 201 },
  );
}
