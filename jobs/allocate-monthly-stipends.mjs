// Runs on the 1st of each UTC month (`0 0 1 * *`) to allocate recurring
// monthly stipends for every agent with `monthlyStipendCents > 0`, appending
// a signed, hash-chained `policy` LedgerEntry idempotently per (wallet, YYYY-MM).
//
// Plain Node ESM, uses only production dependencies (`@prisma/client`).

// biome-ignore lint/style/noRestrictedImports: standalone Node cron job outside Next.js
import { PrismaClient } from '@prisma/client';
import { allocateMonthlyStipends } from '../src/lib/business/ledger-core.mjs';

const prisma = new PrismaClient();

async function main() {
  const report = await allocateMonthlyStipends(prisma, new Date());
  process.stdout.write(`${JSON.stringify({ job: 'allocate-monthly-stipends', ...report })}\n`);
}

main()
  .catch((err) => {
    process.stderr.write(
      `allocate-monthly-stipends failed: ${err instanceof Error ? err.message : String(err)}\n`,
    );
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
