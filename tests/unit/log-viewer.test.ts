import { act, createElement } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { LogViewer } from '@/components/custom/log/log-viewer';

const { session, query } = vi.hoisted(() => ({ session: vi.fn(), query: new URLSearchParams() }));
vi.mock('@/lib/auth-client', () => ({ useSession: session }));
vi.mock('next/navigation', () => ({ useRouter: () => ({}), useSearchParams: () => query }));

const agentId = 'agt_2699d502-e4fc-473f-af42-1423b92ade49';
const otherId = 'agt_8f657786-aa30-4347-97b1-a1c455a33174';
const agents = [otherId, agentId].map((id, index) => ({
  id: String(index),
  agentId: id,
  keyPrefix: 'almoner_1234',
  keyFingerprintShort: '12345678',
  createdAtIso: '2026-01-01T00:00:00.000Z',
  lastUsedAtIso: null,
}));

beforeEach(() => {
  session.mockReturnValue({ data: { user: { id: 'owner' } } });
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  vi.stubGlobal('fetch', vi.fn().mockResolvedValueOnce(Response.json({ items: agents })));
  query.set('agentId', agentId);
});
afterEach(() => vi.unstubAllGlobals());

describe('transaction log browser', () => {
  it('offers sign-in without requesting private data when signed out', async () => {
    session.mockReturnValue({ data: null });
    const view = document.createElement('div');
    const root = createRoot(view);
    await act(() => root.render(createElement(LogViewer)));
    expect(view.querySelector('a')?.getAttribute('href')).toBe('/login');
    expect(fetch).not.toHaveBeenCalled();
    await act(() => root.unmount());
  });

  it('refuses to substitute a different agent when a deep link is unavailable', async () => {
    query.set('agentId', 'unknown');
    const view = document.createElement('div');
    const root = createRoot(view);
    await act(() => root.render(createElement(LogViewer)));
    expect(view.textContent).toContain('This agent is unavailable');
    expect(fetch).toHaveBeenCalledTimes(1);
    await act(() => root.unmount());
  });

  it('loads the requested agent, shows exact amounts and navigates by sequence', async () => {
    const entry = {
      id: 'row',
      sequence: 2,
      kind: 'settled',
      amountUnits: 1,
      tool: 'data.fetch',
      purpose: 'Look up report',
      reason: null,
      createdAt: '2026-01-01T00:00:00.000Z',
      authorizationId: 'auth-id',
      settlementId: 'settlement-id',
      policy: { remainingAfter: 100 },
      hash: 'digest',
      previousHash: 'prior',
      signature: null,
      entryValid: true,
      linkValid: true,
    };
    vi.mocked(fetch)
      .mockResolvedValueOnce(Response.json({ agentId, entries: [entry], nextBefore: 2 }))
      .mockResolvedValueOnce(
        Response.json({
          agentId,
          entries: [{ ...entry, sequence: 1, entryValid: false }],
          nextBefore: null,
        }),
      );
    const view = document.createElement('div');
    const root = createRoot(view);
    await act(() => root.render(createElement(LogViewer)));
    expect(vi.mocked(fetch).mock.calls[1]?.[0]).toBe(`/api/log?agentId=${agentId}`);
    expect(view.textContent).toContain('$0.0001');
    expect(view.textContent).toContain('Hash only');
    expect(view.textContent).toContain('settlement-id');
    const older = [...view.querySelectorAll('button')].find((btn) => btn.textContent === 'Older');
    await act(() => older?.click());
    expect(vi.mocked(fetch).mock.calls[2]?.[0]).toBe(`/api/log?agentId=${agentId}&before=2`);
    expect(view.textContent).toContain('Entry check failed');
    await act(() => root.unmount());
  });
});
