import 'server-only';
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { hasAdminRole } from '@/lib/business/engagement';
import { issuePilotInvite, revokePilotInvite } from '@/lib/business/pilot-invites';
import { prisma } from '@/lib/db';
import { sendEmail } from '@/lib/email/send';
import { env } from '@/lib/env';
import { getSessionUser } from '@/lib/require-auth';

export async function POST(req: Request) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: 'Sign in first.' }, { status: 401 });
  if (!hasAdminRole(user.role))
    return NextResponse.json({ error: 'Admin required.' }, { status: 403 });
  if (req.headers.get('origin') !== new URL(env.BETTER_AUTH_URL).origin)
    return NextResponse.json({ error: 'Use the approved Almoner origin.' }, { status: 403 });
  const args = z
    .object({ waitlistId: z.string().min(1).max(80) })
    .strict()
    .safeParse(await req.json().catch(() => null));
  if (!args.success)
    return NextResponse.json({ error: 'Choose a waitlist entry.' }, { status: 400 });
  const entry = await prisma.waitlistEntry.findUnique({ where: { id: args.data.waitlistId } });
  if (!entry) return NextResponse.json({ error: 'Waitlist entry not found.' }, { status: 404 });
  const email = entry.email.trim().toLowerCase();
  if (await prisma.user.findUnique({ where: { email }, select: { id: true } }))
    return NextResponse.json({ error: 'This email already has an account.' }, { status: 409 });
  const invite = await issuePilotInvite(email);
  const url = new URL('/signup', env.BETTER_AUTH_URL);
  url.hash = new URLSearchParams({ invite: invite.token }).toString();
  try {
    const mailed = await sendEmail({
      to: entry.email,
      subject: 'Your Almoner early-access invitation',
      html: `<p>You’re approved for Almoner early access.</p><p><a href="${url.href}">Create your account</a></p><p>This invitation expires in 24 hours and can be used once.</p>`,
      text: `You’re approved for Almoner early access. Create your account: ${url.href}\nThis invitation expires in 24 hours and can be used once.`,
    });
    if (!mailed.id) throw new Error('Invite email suppressed');
  } catch {
    await revokePilotInvite(entry.email, invite.token);
    return NextResponse.json({ error: 'Email was not sent. Try again.' }, { status: 502 });
  }
  return NextResponse.json({ status: 'sent', expiresAt: invite.expiresAt.toISOString() });
}
