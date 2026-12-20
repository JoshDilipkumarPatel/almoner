// Computes the daily Almoner founder retention pulse (waitlist signups +
// quickstart discover→authorize→settle completions) and delivers a concise
//
// Plain Node ESM, uses only production dependencies (`@prisma/client`),
// strictly idempotent.

// biome-ignore lint/style/noRestrictedImports: standalone Node cron job outside Next.js
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();
const DAY_MS = 24 * 60 * 60 * 1000;

function computeCompletedActors(events) {
  const stepsByActor = new Map();
  for (const ev of events) {
    const key = ev.userId
      ? `user:${ev.userId}`
      : ev.email
        ? `email:${ev.email.trim().toLowerCase()}`
        : `agent:${ev.agentId}`;
    const set = stepsByActor.get(key) ?? new Set();
    set.add(ev.step.trim().toLowerCase());
    stepsByActor.set(key, set);
  }
  let completed = 0;
  for (const steps of stepsByActor.values()) {
    if (steps.has('discover') && steps.has('authorize') && steps.has('settle')) {
      completed += 1;
    }
  }
  return completed;
}

async function main() {
  const now = new Date();
  const since = new Date(now.getTime() - DAY_MS);

  const [totalWaitlist, newWaitlist24h, totalAgents, allStepEvents, recentStepEvents] =
    await Promise.all([
      prisma.waitlistEntry.count(),
      prisma.waitlistEntry.count({ where: { createdAt: { gte: since } } }),
      prisma.agent.count(),
      prisma.quickstartStepEvent.findMany({
        select: { userId: true, agentId: true, email: true, step: true },
      }),
      prisma.quickstartStepEvent.findMany({
        where: { createdAt: { gte: since } },
        select: { userId: true, agentId: true, email: true, step: true },
      }),
    ]);

  const totalCompleted = computeCompletedActors(allStepEvents);
  const newCompleted24h = computeCompletedActors(recentStepEvents);

  const summary = {
    job: 'daily-engagement-digest',
    ranAtIso: now.toISOString(),
    totalWaitlist,
    newWaitlist24h,
    totalAgents,
    totalCompleted,
    newCompleted24h,
  };

  const proxyUrl = process.env.ALMONER_MAIL_URL;
  const recipient = process.env.FOUNDER_DIGEST_EMAIL;
  const appUrl = process.env.NEXT_PUBLIC_APP_URL ?? 'https://almoner.app';

  if (proxyUrl && recipient) {
    const text = [
      'Almoner daily retention pulse',
      '',
      `Waitlist signups: ${totalWaitlist} (+${newWaitlist24h} in last 24h)`,
      `Quickstart completions (discover → authorize → settle): ${totalCompleted} (+${newCompleted24h} in last 24h)`,
      `Minted agents: ${totalAgents}`,
      '',
      `Open engagement view: ${appUrl}/dashboard/engagement`,
    ].join('\n');

    const url = new URL(proxyUrl);
    if (
      url.protocol !== 'https:' &&
      !(url.protocol === 'http:' && ['127.0.0.1', 'localhost'].includes(url.hostname))
    )
      throw new Error('Email delivery requires HTTPS.');
    const res = await fetch(url, {
      method: 'POST',
      redirect: 'error',
      signal: AbortSignal.timeout(8000),
      headers: {
        'content-type': 'application/json',
        ...(process.env.ALMONER_MAIL_TOKEN
          ? { authorization: `Bearer ${process.env.ALMONER_MAIL_TOKEN}` }
          : {}),
      },
      body: JSON.stringify({
        to: recipient,
        subject: `Almoner daily pulse: ${totalWaitlist} signups · ${totalCompleted} quickstart completions`,
        text,
      }),
    });

    if (!res.ok) {
      throw new Error(`Email proxy responded with HTTP ${res.status}`);
    }
  }

  process.stdout.write(
    `${JSON.stringify({ ...summary, emailSent: Boolean(proxyUrl && recipient) })}\n`,
  );
}

main()
  .catch((err) => {
    process.stderr.write(
      `daily-engagement-digest failed: ${err instanceof Error ? err.message : String(err)}\n`,
    );
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
