// @vitest-environment node
import { execFile, spawnSync } from 'node:child_process';
import { createServer } from 'node:http';
import { promisify } from 'node:util';
import { expect, it } from 'vitest';
import { reconcileLedgerAndPayments } from '@/lib/business/payment-provider';
import { PolicyDocument, PolicyImportDocument } from '@/lib/contracts/policy-as-code';
import { parseUsdToUnits } from '@/lib/sdk/almoner-client';

it.each(['10oops', '1e3', '0.0000', '2147483648'])(
  'rejects invalid CLI amount %s before fetch',
  (amount) => {
    const result = spawnSync(
      process.execPath,
      [
        'bin/almoner.mjs',
        'authorize',
        '--key',
        'test-only',
        '--agent',
        'test-only',
        '--tool',
        'example.fetch',
        '--amount',
        amount,
        '--url',
        'http://127.0.0.1:1',
      ],
      { encoding: 'utf8', timeout: 3000 },
    );
    expect(result.status).toBe(1);
    expect(result.stderr).toMatch(/Invalid amount|Amount must be between/);
  },
);

it('preserves bare units and interprets dollar-prefixed CLI input as USD', async () => {
  const observed: number[] = [];
  const server = createServer(async (req, res) => {
    let body = '';
    for await (const chunk of req) body += chunk;
    observed.push(JSON.parse(body).params.amount);
    res.end(JSON.stringify({ result: {} }));
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  try {
    const address = server.address();
    if (!address || typeof address === 'string') throw new Error('Missing test address');
    for (const amount of ['1', '$1', '0.0100']) {
      await promisify(execFile)(
        process.execPath,
        [
          'bin/almoner.mjs',
          'authorize',
          '--key',
          'test-only',
          '--agent',
          'test-only',
          '--tool',
          'example.fetch',
          '--amount',
          amount,
          '--url',
          `http://127.0.0.1:${address.port}`,
        ],
        { timeout: 3000 },
      );
    }
    expect(observed).toEqual([1, 10_000, 100]);
  } finally {
    server.close();
  }
});

it('rejects SDK amounts beyond the server storage range', () => {
  expect(() => parseUsdToUnits(2_147_483_648)).toThrow(/maximum/);
  expect(() => parseUsdToUnits('214748.3648')).toThrow(/maximum/);
});

it('does not count a matching amount with the wrong vendor or status as reconciled', () => {
  const entry = { settlementId: 's1', agentId: 'a1', tool: 'example.fetch', amountUnits: 100 };
  const result = reconcileLedgerAndPayments(
    [entry],
    [
      {
        settlementId: 's1',
        providerPaymentId: 'p1',
        vendor: 'other.tool',
        amountUnits: 100,
        status: 'failed',
      },
    ],
  );
  expect(result.matchedCount).toBe(0);
  expect(result.coveragePct).toBe(0);
  expect(result.vendorMismatches).toHaveLength(1);
  expect(result.invalidProviderStatuses).toHaveLength(1);
});

it('round-trips vendor policies without a payment endpoint and rejects duplicate or overflowing imports', () => {
  const vendor = {
    name: 'example.fetch',
    dailyCapCents: 250,
    perCallCapCents: 100,
    paymentEndpoint: '',
  };
  const doc = PolicyDocument.parse({ version: '1', vendors: [vendor] });
  expect(PolicyImportDocument.safeParse(doc).success).toBe(true);
  expect(
    PolicyImportDocument.safeParse({
      ...doc,
      vendors: [vendor, { ...vendor, name: 'EXAMPLE.FETCH' }],
    }).success,
  ).toBe(false);
  expect(
    PolicyImportDocument.safeParse({
      ...doc,
      agents: [{ agentId: 'one', monthlyStipendCents: 21_474_837 }],
    }).success,
  ).toBe(false);
});
