// Sweeps expired `Authorization` tokens (`status = 'authorized'` and
// `expiresAt <= now`) and transitions them to `status = 'expired'`.
//
// Plain Node ESM, uses only production dependencies (`@prisma/client`),
// strictly idempotent.

// biome-ignore lint/style/noRestrictedImports: standalone Node cron job outside Next.js
import { PrismaClient } from '@prisma/client';

import { sweepExpired } from '../src/lib/business/ledger-core.mjs';

const prisma = new PrismaClient();

async function main() {
  const now = new Date();
  const expiredCount = await sweepExpired(prisma, now);

  process.stdout.write(
    `${JSON.stringify({
      job: 'expire-authorizations',
      ranAtIso: now.toISOString(),
      expiredCount,
    })}\n`,
  );
}

main()
  .catch((err) => {
    process.stderr.write(
      `expire-authorizations failed: ${err instanceof Error ? err.message : String(err)}\n`,
    );
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
