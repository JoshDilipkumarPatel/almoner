// @vitest-environment node
import { describe, expect, it } from 'vitest';
import {
  buildEngagementSnapshot,
  computeQuickstartProgress,
  hasAdminRole,
} from '@/lib/business/engagement';
import { AdminEngagementResponse } from '@/lib/contracts/admin-engagement';
import { QuickstartStepRecordRequest } from '@/lib/contracts/quickstart';

describe('hasAdminRole', () => {
  it('recognizes single and comma-separated admin roles', () => {
    expect(hasAdminRole('admin')).toBe(true);
    expect(hasAdminRole('user, admin')).toBe(true);
    expect(hasAdminRole('ADMIN')).toBe(true);
    expect(hasAdminRole('user')).toBe(false);
    expect(hasAdminRole(null)).toBe(false);
    expect(hasAdminRole(undefined)).toBe(false);
  });
});

describe('computeQuickstartProgress', () => {
  it('marks completedQuickstart true only when discover, authorize, and settle all occur', () => {
    const t1 = new Date('2026-09-01T10:00:00.000Z');
    const t2 = new Date('2026-09-01T10:01:00.000Z');
    const t3 = new Date('2026-09-01T10:02:00.000Z');

    const partial = computeQuickstartProgress([
      { step: 'discover', createdAt: t1 },
      { step: 'authorize', createdAt: t2 },
    ]);
    expect(partial.completedQuickstart).toBe(false);
    expect(partial.completedAtIso).toBeNull();
    expect(partial.discoverAtIso).toBe(t1.toISOString());
    expect(partial.authorizeAtIso).toBe(t2.toISOString());
    expect(partial.settleAtIso).toBeNull();

    const full = computeQuickstartProgress([
      { step: 'discover', createdAt: t1 },
      { step: 'authorize', createdAt: t2 },
      { step: 'settle', createdAt: t3 },
    ]);
    expect(full.completedQuickstart).toBe(true);
    expect(full.completedAtIso).toBe(t3.toISOString());
  });
});

describe('buildEngagementSnapshot', () => {
  it('joins waitlist signups, users, agents, and quickstart events case-insensitively', () => {
    const now = new Date('2026-09-05T12:00:00.000Z');

    const snapshot = buildEngagementSnapshot({
      now,
      waitlist: [
        {
          id: 'wl_1',
          email: 'Alice@Example.com',
          createdAt: new Date('2026-09-01T09:00:00.000Z'),
        },
        {
          id: 'wl_2',
          email: 'bob@example.com',
          createdAt: new Date('2026-09-02T09:00:00.000Z'),
        },
        {
          id: 'wl_3',
          email: 'carol@example.com',
          createdAt: new Date('2026-09-03T09:00:00.000Z'),
        },
      ],
      users: [
        {
          id: 'usr_alice',
          name: 'Alice',
          email: 'alice@example.com',
          createdAt: new Date('2026-09-01T12:00:00.000Z'),
        },
        {
          id: 'usr_bob',
          name: 'Bob',
          email: 'bob@example.com',
          createdAt: new Date('2026-09-02T12:00:00.000Z'),
        },
        {
          id: 'usr_direct',
          name: 'Dave Direct',
          email: 'dave@direct.io',
          createdAt: new Date('2026-09-04T12:00:00.000Z'),
        },
      ],
      agents: [
        {
          id: 'row_a1',
          userId: 'usr_alice',
          agentId: 'agt_11111111-1111-4111-8111-111111111111',
          keyPrefix: 'almoner_1a2b',
          createdAt: new Date('2026-09-01T12:10:00.000Z'),
          lastUsedAt: new Date('2026-09-01T12:15:00.000Z'),
        },
        {
          id: 'row_d1',
          userId: 'usr_direct',
          agentId: 'agt_22222222-2222-4222-8222-222222222222',
          keyPrefix: 'almoner_3c4d',
          createdAt: new Date('2026-09-04T12:05:00.000Z'),
          lastUsedAt: new Date('2026-09-04T12:20:00.000Z'),
        },
      ],
      stepEvents: [
        // Alice completed all 3 steps via her minted agent
        {
          id: 'ev_1',
          userId: 'usr_alice',
          agentId: 'agt_11111111-1111-4111-8111-111111111111',
          email: 'alice@example.com',
          step: 'discover',
          createdAt: new Date('2026-09-01T12:11:00.000Z'),
        },
        {
          id: 'ev_2',
          userId: 'usr_alice',
          agentId: 'agt_11111111-1111-4111-8111-111111111111',
          email: 'alice@example.com',
          step: 'authorize',
          createdAt: new Date('2026-09-01T12:12:00.000Z'),
        },
        {
          id: 'ev_3',
          userId: 'usr_alice',
          agentId: 'agt_11111111-1111-4111-8111-111111111111',
          email: 'alice@example.com',
          step: 'settle',
          createdAt: new Date('2026-09-01T12:15:00.000Z'),
        },
        // Bob only ran discover
        {
          id: 'ev_4',
          userId: 'usr_bob',
          agentId: 'agt_searchbot_1234',
          email: 'bob@example.com',
          step: 'discover',
          createdAt: new Date('2026-09-02T12:30:00.000Z'),
        },
        // Dave (non-waitlist) completed all 3 steps
        {
          id: 'ev_5',
          userId: 'usr_direct',
          agentId: 'agt_22222222-2222-4222-8222-222222222222',
          email: 'dave@direct.io',
          step: 'discover',
          createdAt: new Date('2026-09-04T12:10:00.000Z'),
        },
        {
          id: 'ev_6',
          userId: 'usr_direct',
          agentId: 'agt_22222222-2222-4222-8222-222222222222',
          email: 'dave@direct.io',
          step: 'authorize',
          createdAt: new Date('2026-09-04T12:15:00.000Z'),
        },
        {
          id: 'ev_7',
          userId: 'usr_direct',
          agentId: 'agt_22222222-2222-4222-8222-222222222222',
          email: 'dave@direct.io',
          step: 'settle',
          createdAt: new Date('2026-09-04T12:20:00.000Z'),
        },
      ],
    });

    // Contract validation
    const parsed = AdminEngagementResponse.parse(snapshot);

    expect(parsed.summary).toEqual({
      totalWaitlistSignups: 3,
      waitlistWithAccountCount: 2,
      waitlistCompletedQuickstartCount: 1,
      totalUsersCount: 3,
      totalAgentsCount: 2,
      totalCompletedQuickstartCount: 2,
      discoverCount: 3,
      authorizeCount: 2,
      settleCount: 2,
    });

    // Waitlist rows sorted newest first: carol, bob, alice
    expect(parsed.waitlistSignups.map((r) => r.email)).toEqual([
      'carol@example.com',
      'bob@example.com',
      'Alice@Example.com',
    ]);

    const alice = parsed.waitlistSignups.find((r) => r.waitlistId === 'wl_1');
    const bob = parsed.waitlistSignups.find((r) => r.waitlistId === 'wl_2');
    const carol = parsed.waitlistSignups.find((r) => r.waitlistId === 'wl_3');

    expect(alice?.status).toBe('completed');
    expect(alice?.agentCount).toBe(1);
    expect(alice?.progress.completedQuickstart).toBe(true);

    expect(bob?.status).toBe('in_progress');
    expect(bob?.hasAccount).toBe(true);
    expect(bob?.progress.discoverAtIso).not.toBeNull();
    expect(bob?.progress.completedQuickstart).toBe(false);

    expect(carol?.status).toBe('waitlist_only');
    expect(carol?.hasAccount).toBe(false);

    // Direct user Dave appears in agentEngagements with onWaitlist=false
    const daveAgent = parsed.agentEngagements.find(
      (r) => r.agentId === 'agt_22222222-2222-4222-8222-222222222222',
    );
    expect(daveAgent?.onWaitlist).toBe(false);
    expect(daveAgent?.status).toBe('completed');
  });

  it('handles empty inputs cleanly', () => {
    const empty = buildEngagementSnapshot({
      waitlist: [],
      users: [],
      agents: [],
      stepEvents: [],
    });
    const parsed = AdminEngagementResponse.parse(empty);
    expect(parsed.summary.totalWaitlistSignups).toBe(0);
    expect(parsed.summary.totalCompletedQuickstartCount).toBe(0);
    expect(parsed.waitlistSignups).toHaveLength(0);
    expect(parsed.agentEngagements).toHaveLength(0);
  });
});

describe('QuickstartStepRecordRequest contract', () => {
  it('accepts valid discover/authorize/settle steps and rejects unknown steps', () => {
    expect(QuickstartStepRecordRequest.safeParse({ step: 'discover' }).success).toBe(true);
    expect(
      QuickstartStepRecordRequest.safeParse({
        step: 'authorize',
        agentId: 'agt_1234',
        detail: 'example.fetch',
      }).success,
    ).toBe(true);
    expect(QuickstartStepRecordRequest.safeParse({ step: 'settle' }).success).toBe(true);
    expect(QuickstartStepRecordRequest.safeParse({ step: 'refund' }).success).toBe(false);
  });
});
