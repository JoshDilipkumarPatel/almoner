import 'server-only';
import { createHash, randomBytes } from 'node:crypto';
import { prisma } from '@/lib/db';

const validityMs = 24 * 60 * 60 * 1000;
export const PILOT_INVITE_HEADER = 'x-almoner-invite';
export const PILOT_INVITE_PATTERN = /^[A-Za-z0-9_-]{43}$/;

function digest(value: string) {
  return createHash('sha256').update(value).digest('hex');
}
function idFor(email: string) {
  return `almoner-pilot-invite:${digest(email.trim().toLowerCase())}`;
}

export async function issuePilotInvite(email: string, now = new Date()) {
  const token = randomBytes(32).toString('base64url');
  const id = idFor(email);
  const expiresAt = new Date(now.getTime() + validityMs);
  const value = digest(token);
  await prisma.verification.upsert({
    where: { id },
    create: { id, identifier: id, value, expiresAt, createdAt: now, updatedAt: now },
    update: { value, expiresAt, updatedAt: now },
  });
  return { token, expiresAt };
}

export async function consumePilotInvite(email: string, token: string, now = new Date()) {
  if (!PILOT_INVITE_PATTERN.test(token)) return false;
  const removed = await prisma.verification.deleteMany({
    where: { id: idFor(email), value: digest(token), expiresAt: { gt: now } },
  });
  return removed.count === 1;
}

export async function revokePilotInvite(email: string, token: string) {
  await prisma.verification.deleteMany({ where: { id: idFor(email), value: digest(token) } });
}
