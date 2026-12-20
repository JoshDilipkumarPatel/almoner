// this route handles app-defined events like 'waitlist_submit'. POST only; 204
// on accept so the client can fire-and-forget. Public by convention; no auth.

import 'server-only';
import { NextResponse } from 'next/server';
import { EventCreate } from '@/lib/contracts/events';
import { prisma } from '@/lib/db';

export const dynamic = 'force-dynamic';

export async function POST(req: Request) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ errors: { _: 'Invalid JSON body.' } }, { status: 400 });
  }

  const parsed = EventCreate.safeParse(body);
  if (!parsed.success) {
    const fieldErrors = parsed.error.flatten().fieldErrors;
    const errors: Record<string, string> = {};
    for (const [field, messages] of Object.entries(fieldErrors)) {
      const message = messages?.[0];
      if (message) {
        errors[field] = message;
      }
    }
    return NextResponse.json({ errors }, { status: 400 });
  }

  await prisma.pageEvent.create({
    data: {
      kind: parsed.data.kind,
      label: parsed.data.label ?? null,
    },
  });

  // 204 — the client swallows the response.
  return new NextResponse(null, { status: 204 });
}
