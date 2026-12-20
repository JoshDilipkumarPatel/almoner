// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { DELETE, PATCH } from '@/app/api/allowlist/[id]/route';
import { POST as importVendors } from '@/app/api/allowlist/import/route';
import { GET, POST } from '@/app/api/allowlist/route';
import { parseCsv } from '@/components/custom/allowlist/csv-import';
import { VendorCreate } from '@/lib/contracts/allowlist';

const { vendor, wallet, requireAuth, lockAccount, recordPolicyChange } = vi.hoisted(() => ({
  vendor: {
    findMany: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    delete: vi.fn(),
    createManyAndReturn: vi.fn(),
  },
  wallet: { findMany: vi.fn() },
  requireAuth: vi.fn(),
  lockAccount: vi.fn(),
  recordPolicyChange: vi.fn(),
}));
vi.mock('server-only', () => ({}));
vi.mock('@/lib/require-auth', () => ({ requireAuth }));
vi.mock('@/lib/business/wallet', () => ({ lockAccount }));
vi.mock('@/lib/business/ledger', () => ({ recordPolicyChange }));
vi.mock('@/lib/db', () => ({
  prisma: { vendor, $transaction: (fn: (tx: unknown) => unknown) => fn({ vendor, wallet }) },
}));

const draft = { name: ' Example.FETCH ', dailyCap: 200, perCallCap: 5 };
const row = {
  ...VendorCreate.parse(draft),
  id: 'v1',
  userId: 'acct',
  normalizedName: 'example.fetch',
  createdAt: new Date(),
};
const context = { params: Promise.resolve({ id: 'v1' }) };
function request(method: string, data?: unknown) {
  return new Request('http://localhost/api/allowlist', { method, body: JSON.stringify(data) });
}

describe('account-scoped vendor policy', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    requireAuth.mockResolvedValue({ id: 'acct' });
    wallet.findMany.mockResolvedValue([{ id: 'wallet-a' }, { id: 'wallet-b' }]);
  });

  it('requires a session for every route, including bulk import', async () => {
    requireAuth.mockRejectedValue(new Response(null, { status: 401 }));
    const responses = await Promise.all([
      GET(request('GET')),
      POST(request('POST', draft)),
      PATCH(request('PATCH', draft), context),
      DELETE(request('DELETE'), context),
      importVendors(request('POST', { rows: [draft] })),
    ]);
    expect(responses.map((res) => res.status)).toEqual([401, 401, 401, 401, 401]);
    expect(vendor.findMany).not.toHaveBeenCalled();
    expect(lockAccount).not.toHaveBeenCalled();
  });

  it('lists only owned vendors without exposing owner or uniqueness keys', async () => {
    vendor.findMany.mockResolvedValue([row]);
    const result = await GET(request('GET'));
    expect(vendor.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { userId: 'acct' } }),
    );
    expect(result.status).toBe(200);
    const { items } = await result.json();
    expect(items[0].name).toBe('example.fetch');
    expect(items[0]).not.toHaveProperty('userId');
    expect(items[0]).not.toHaveProperty('normalizedName');
  });

  it('locks the account, saves a canonical identity and logs only issued wallets', async () => {
    vendor.create.mockResolvedValue(row);
    expect((await POST(request('POST', draft))).status).toBe(201);
    expect(lockAccount).toHaveBeenCalledWith({ vendor, wallet }, 'acct');
    expect(lockAccount).toHaveBeenCalledBefore(vendor.create);
    expect(vendor.create).toHaveBeenCalledWith({
      data: {
        ...VendorCreate.parse(draft),
        userId: 'acct',
        normalizedName: 'example.fetch',
      },
    });
    expect(wallet.findMany).toHaveBeenCalledWith({
      where: { userId: 'acct', agentRowId: { not: null } },
    });
    expect(recordPolicyChange).toHaveBeenCalledTimes(2);
    expect(recordPolicyChange).toHaveBeenCalledWith(
      { vendor, wallet },
      { id: 'wallet-a' },
      {
        action: 'vendor_added',
        vendors: [{ id: 'v1', name: 'example.fetch', dailyCap: 200, perCallCap: 5 }],
      },
    );
  });

  it('refuses owner spoofing, empty names and malformed cents before a write', async () => {
    for (const invalid of [
      { userId: 'other' },
      { normalizedName: 'spoof' },
      { name: ' ' },
      { dailyCap: null },
      { dailyCap: true },
      { dailyCap: 1.5 },
      { perCallCap: '123' },
      { perCallCap: -1 },
      { perCallCap: 2_147_483_648 },
    ]) {
      const body = { ...draft, ...invalid };
      expect((await POST(request('POST', body))).status).toBe(400);
      expect((await PATCH(request('PATCH', body), context)).status).toBe(400);
      expect((await importVendors(request('POST', { rows: [body] }))).status).toBe(400);
    }
    expect(lockAccount).not.toHaveBeenCalled();
  });

  it('scopes edit and removal in the write itself, returning 404 for foreign rows', async () => {
    vendor.update.mockRejectedValue({ code: 'P2025' });
    vendor.delete.mockRejectedValue({ code: 'P2025' });
    const edit = await PATCH(request('PATCH', { name: ' DATA.Api ' }), context);
    const remove = await DELETE(request('DELETE'), context);
    expect([edit.status, remove.status]).toEqual([404, 404]);
    const where = { id: 'v1', userId: 'acct' };
    expect(vendor.update).toHaveBeenCalledWith({
      where,
      data: { name: 'data.api', normalizedName: 'data.api' },
    });
    expect(vendor.delete).toHaveBeenCalledWith({ where });
    expect(recordPolicyChange).not.toHaveBeenCalled();
  });

  it('accepts a zero cap and preserves the other fields on partial edits', async () => {
    vendor.update.mockResolvedValue({ ...row, perCallCap: 0 });
    const response = await PATCH(request('PATCH', { perCallCap: 0 }), context);
    expect(response.status).toBe(200);
    expect(vendor.update.mock.calls[0]?.[0].data).toEqual({ perCallCap: 0 });
    expect(await response.json()).toMatchObject({
      name: 'example.fetch',
      perCallCap: 0,
      dailyCap: 200,
    });
    vendor.delete.mockResolvedValue(row);
    expect((await DELETE(request('DELETE'), context)).status).toBe(204);
    expect(recordPolicyChange).toHaveBeenCalledTimes(4);
  });

  it('rejects duplicate vendor names, including case variants within a single batch', async () => {
    const duplicate = { ...draft, name: 'EXAMPLE.FETCH' };
    expect((await importVendors(request('POST', { rows: [draft, duplicate] }))).status).toBe(400);
    expect(vendor.createManyAndReturn).not.toHaveBeenCalled();
    vendor.createManyAndReturn.mockRejectedValue({ code: 'P2002' });
    expect((await importVendors(request('POST', { rows: [draft] }))).status).toBe(409);
    vendor.create.mockRejectedValue({ code: 'P2002' });
    expect((await POST(request('POST', draft))).status).toBe(409);
    expect(recordPolicyChange).not.toHaveBeenCalled();
  });

  it('writes a validated batch with its owner and logs a single event per wallet', async () => {
    vendor.createManyAndReturn.mockResolvedValue([row]);
    const response = await importVendors(request('POST', { rows: [draft] }));
    expect(response.status).toBe(201);
    expect(vendor.createManyAndReturn).toHaveBeenCalledWith({
      data: [{ ...VendorCreate.parse(draft), userId: 'acct', normalizedName: 'example.fetch' }],
    });
    expect(await response.json()).toMatchObject({ inserted: 1, errors: [] });
    expect(recordPolicyChange).toHaveBeenCalledTimes(2);
  });

  it('accepts full and minimal CSV headers without losing camel-case cap names', () => {
    const full = parseCsv(
      'name,paymentEndpoint,dailyCap,perCallCap,allowTags,denyTags\nExample,,100,5,a|b,',
    );
    expect(full.errors).toEqual([]);
    expect(full.rows[0]).toMatchObject({ dailyCap: '100', perCallCap: '5' });
    expect(parseCsv('name,dailyCap,perCallCap\nExample,100,5').errors).toEqual([]);
    expect(parseCsv('name,dailyCap,perCallCap\nExample,5').errors).toHaveLength(1);
  });
});
