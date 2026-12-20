// admin signups & quickstart-completion view.
//
// Zero `server-only`, zero Prisma, zero `next/headers` — pure TypeScript so
// both the `/api/admin/engagement` route handler and Vitest unit tests can
// import it directly.

import type {
  AdminEngagementResponse,
  AgentEngagementRow,
  EngagementStatus,
  QuickstartProgress,
  WaitlistEngagementRow,
} from '@/lib/contracts/admin-engagement';

export interface WaitlistInput {
  id: string;
  email: string;
  createdAt: Date;
}

export interface UserInput {
  id: string;
  name: string;
  email: string;
  createdAt: Date;
}

export interface AgentInput {
  id: string;
  userId: string;
  agentId: string;
  keyPrefix: string;
  createdAt: Date;
  lastUsedAt: Date | null;
}

export interface QuickstartStepEventInput {
  id: string;
  userId: string | null;
  agentId: string;
  email: string | null;
  step: string;
  createdAt: Date;
}

export function normalizeEmail(email: string | null | undefined): string | null {
  if (!email) return null;
  const trimmed = email.trim().toLowerCase();
  return trimmed.length > 0 ? trimmed : null;
}

/** Checks whether a better-auth comma-separated role string includes `admin`. */
export function hasAdminRole(role: string | null | undefined): boolean {
  return (
    role
      ?.split(',')
      .map((item) => item.trim().toLowerCase())
      .includes('admin') ?? false
  );
}

/**
 * Computes first-seen timestamps for `discover`, `authorize`, and `settle`,
 * plus whether all three steps have been completed end to end.
 */
export function computeQuickstartProgress(
  events: ReadonlyArray<Pick<QuickstartStepEventInput, 'step' | 'createdAt'>>,
): QuickstartProgress {
  let discoverAt: Date | null = null;
  let authorizeAt: Date | null = null;
  let settleAt: Date | null = null;

  for (const event of events) {
    const step = event.step.trim().toLowerCase();
    if (step === 'discover') {
      if (!discoverAt || event.createdAt < discoverAt) discoverAt = event.createdAt;
    } else if (step === 'authorize') {
      if (!authorizeAt || event.createdAt < authorizeAt) authorizeAt = event.createdAt;
    } else if (step === 'settle') {
      if (!settleAt || event.createdAt < settleAt) settleAt = event.createdAt;
    }
  }

  const completedQuickstart = Boolean(discoverAt && authorizeAt && settleAt);
  let completedAt: Date | null = null;
  if (discoverAt && authorizeAt && settleAt) {
    completedAt = new Date(
      Math.max(discoverAt.getTime(), authorizeAt.getTime(), settleAt.getTime()),
    );
  }

  return {
    discoverAtIso: discoverAt?.toISOString() ?? null,
    authorizeAtIso: authorizeAt?.toISOString() ?? null,
    settleAtIso: settleAt?.toISOString() ?? null,
    completedQuickstart,
    completedAtIso: completedAt?.toISOString() ?? null,
  };
}

function statusForWaitlist(progress: QuickstartProgress, hasAccount: boolean): EngagementStatus {
  if (progress.completedQuickstart) return 'completed';
  if (progress.discoverAtIso || progress.authorizeAtIso || progress.settleAtIso) {
    return 'in_progress';
  }
  return hasAccount ? 'account_created' : 'waitlist_only';
}

function statusForAgent(progress: QuickstartProgress): EngagementStatus {
  if (progress.completedQuickstart) return 'completed';
  if (progress.discoverAtIso || progress.authorizeAtIso || progress.settleAtIso) {
    return 'in_progress';
  }
  return 'no_activity';
}

export function buildEngagementSnapshot(params: {
  waitlist: ReadonlyArray<WaitlistInput>;
  users: ReadonlyArray<UserInput>;
  agents: ReadonlyArray<AgentInput>;
  stepEvents: ReadonlyArray<QuickstartStepEventInput>;
  now?: Date;
}): AdminEngagementResponse {
  const now = params.now ?? new Date();

  const userById = new Map<string, UserInput>();
  const userByEmail = new Map<string, UserInput>();
  for (const user of params.users) {
    userById.set(user.id, user);
    const norm = normalizeEmail(user.email);
    if (norm) userByEmail.set(norm, user);
  }

  const waitlistEmailSet = new Set<string>();
  for (const entry of params.waitlist) {
    const norm = normalizeEmail(entry.email);
    if (norm) waitlistEmailSet.add(norm);
  }

  const agentsByUserId = new Map<string, AgentInput[]>();
  const agentByAgentId = new Map<string, AgentInput>();
  for (const agent of params.agents) {
    agentByAgentId.set(agent.agentId, agent);
    const list = agentsByUserId.get(agent.userId) ?? [];
    list.push(agent);
    agentsByUserId.set(agent.userId, list);
  }

  // Index step events by agentId, userId, and normalized email.
  const eventsByAgentId = new Map<string, QuickstartStepEventInput[]>();
  const eventsByUserId = new Map<string, QuickstartStepEventInput[]>();
  const eventsByEmail = new Map<string, QuickstartStepEventInput[]>();

  for (const ev of params.stepEvents) {
    const byAgent = eventsByAgentId.get(ev.agentId) ?? [];
    byAgent.push(ev);
    eventsByAgentId.set(ev.agentId, byAgent);

    // Resolve userId either directly on the event or via the owning Agent row.
    const resolvedUserId = ev.userId ?? agentByAgentId.get(ev.agentId)?.userId ?? null;
    if (resolvedUserId) {
      const byUser = eventsByUserId.get(resolvedUserId) ?? [];
      byUser.push(ev);
      eventsByUserId.set(resolvedUserId, byUser);
    }

    const resolvedEmail =
      normalizeEmail(ev.email) ??
      (resolvedUserId ? normalizeEmail(userById.get(resolvedUserId)?.email) : null);
    if (resolvedEmail) {
      const byEmail = eventsByEmail.get(resolvedEmail) ?? [];
      byEmail.push(ev);
      eventsByEmail.set(resolvedEmail, byEmail);
    }
  }

  // 1. Waitlist signups table (newest first).
  const sortedWaitlist = [...params.waitlist].sort(
    (a, b) => b.createdAt.getTime() - a.createdAt.getTime(),
  );

  const waitlistSignups: WaitlistEngagementRow[] = sortedWaitlist.map((entry) => {
    const normEmail = normalizeEmail(entry.email);
    const user = normEmail ? (userByEmail.get(normEmail) ?? null) : null;
    const userAgents = user ? (agentsByUserId.get(user.id) ?? []) : [];

    // Combine all events attributable to this waitlist signup (by email, userId, or any owned agent).
    const seenEventIds = new Set<string>();
    const combinedEvents: QuickstartStepEventInput[] = [];
    const pushUnique = (list: QuickstartStepEventInput[] | undefined) => {
      if (!list) return;
      for (const ev of list) {
        if (!seenEventIds.has(ev.id)) {
          seenEventIds.add(ev.id);
          combinedEvents.push(ev);
        }
      }
    };

    if (normEmail) pushUnique(eventsByEmail.get(normEmail));
    if (user) pushUnique(eventsByUserId.get(user.id));
    for (const agent of userAgents) {
      pushUnique(eventsByAgentId.get(agent.agentId));
    }

    const progress = computeQuickstartProgress(combinedEvents);
    const hasAccount = user !== null;

    return {
      waitlistId: entry.id,
      email: entry.email,
      signedUpAtIso: entry.createdAt.toISOString(),
      hasAccount,
      userId: user?.id ?? null,
      userName: user?.name ?? null,
      agentCount: userAgents.length,
      agentIds: userAgents.map((a) => a.agentId),
      progress,
      status: statusForWaitlist(progress, hasAccount),
    };
  });

  // 2. Agents & users table (minted agents + users without agents + standalone event agents).
  const agentEngagements: AgentEngagementRow[] = [];

  const sortedAgents = [...params.agents].sort(
    (a, b) => b.createdAt.getTime() - a.createdAt.getTime(),
  );
  for (const agent of sortedAgents) {
    const user = userById.get(agent.userId) ?? null;
    const normEmail = normalizeEmail(user?.email);
    const events = eventsByAgentId.get(agent.agentId) ?? [];
    const progress = computeQuickstartProgress(events);

    agentEngagements.push({
      id: agent.id,
      kind: 'agent',
      userId: agent.userId,
      email: user?.email ?? null,
      userName: user?.name ?? null,
      onWaitlist: normEmail ? waitlistEmailSet.has(normEmail) : false,
      agentId: agent.agentId,
      keyPrefix: agent.keyPrefix,
      createdAtIso: agent.createdAt.toISOString(),
      lastUsedAtIso: agent.lastUsedAt?.toISOString() ?? null,
      progress,
      status: statusForAgent(progress),
    });
  }

  // Include signed-up users who haven't minted an Agent yet (may still have
  // quickstart events via their default wallet agentId or session).
  const sortedUsersWithoutAgents = params.users
    .filter((u) => (agentsByUserId.get(u.id)?.length ?? 0) === 0)
    .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());

  for (const user of sortedUsersWithoutAgents) {
    const normEmail = normalizeEmail(user.email);
    const seenEventIds = new Set<string>();
    const combined: QuickstartStepEventInput[] = [];
    for (const ev of eventsByUserId.get(user.id) ?? []) {
      if (!seenEventIds.has(ev.id)) {
        seenEventIds.add(ev.id);
        combined.push(ev);
      }
    }
    if (normEmail) {
      for (const ev of eventsByEmail.get(normEmail) ?? []) {
        if (!seenEventIds.has(ev.id)) {
          seenEventIds.add(ev.id);
          combined.push(ev);
        }
      }
    }
    const progress = computeQuickstartProgress(combined);

    agentEngagements.push({
      id: `user:${user.id}`,
      kind: 'user_without_agent',
      userId: user.id,
      email: user.email,
      userName: user.name,
      onWaitlist: normEmail ? waitlistEmailSet.has(normEmail) : false,
      agentId: combined[0]?.agentId ?? null,
      keyPrefix: null,
      createdAtIso: user.createdAt.toISOString(),
      lastUsedAtIso: null,
      progress,
      status: statusForAgent(progress),
    });
  }

  // Include any standalone agentId seen in QuickstartStepEvent that isn't tied
  // to a minted Agent row or a known User row.
  for (const [agentId, events] of eventsByAgentId.entries()) {
    if (agentByAgentId.has(agentId)) continue;
    const anyKnownUser = events.some((e) => e.userId && userById.has(e.userId));
    if (anyKnownUser) continue;

    const firstEvent = events.reduce((earliest, ev) =>
      ev.createdAt < earliest.createdAt ? ev : earliest,
    );
    const lastEvent = events.reduce((latest, ev) =>
      ev.createdAt > latest.createdAt ? ev : latest,
    );
    const email = events.find((e) => e.email)?.email ?? null;
    const normEmail = normalizeEmail(email);
    const progress = computeQuickstartProgress(events);

    agentEngagements.push({
      id: `ext:${agentId}`,
      kind: 'agent',
      userId: null,
      email,
      userName: null,
      onWaitlist: normEmail ? waitlistEmailSet.has(normEmail) : false,
      agentId,
      keyPrefix: null,
      createdAtIso: firstEvent.createdAt.toISOString(),
      lastUsedAtIso: lastEvent.createdAt.toISOString(),
      progress,
      status: statusForAgent(progress),
    });
  }

  // 3. Distinct-actor funnel counts (deduped by userId → email → agentId).
  const eventsByActor = new Map<string, QuickstartStepEventInput[]>();
  for (const ev of params.stepEvents) {
    const resolvedUserId = ev.userId ?? agentByAgentId.get(ev.agentId)?.userId ?? null;
    const resolvedEmail =
      normalizeEmail(ev.email) ??
      (resolvedUserId ? normalizeEmail(userById.get(resolvedUserId)?.email) : null);

    const actorKey = resolvedUserId
      ? `user:${resolvedUserId}`
      : resolvedEmail
        ? `email:${resolvedEmail}`
        : `agent:${ev.agentId}`;

    const list = eventsByActor.get(actorKey) ?? [];
    list.push(ev);
    eventsByActor.set(actorKey, list);
  }

  let discoverCount = 0;
  let authorizeCount = 0;
  let settleCount = 0;
  let totalCompletedQuickstartCount = 0;

  for (const actorEvents of eventsByActor.values()) {
    const progress = computeQuickstartProgress(actorEvents);
    if (progress.discoverAtIso) discoverCount += 1;
    if (progress.authorizeAtIso) authorizeCount += 1;
    if (progress.settleAtIso) settleCount += 1;
    if (progress.completedQuickstart) totalCompletedQuickstartCount += 1;
  }

  const waitlistWithAccountCount = waitlistSignups.filter((r) => r.hasAccount).length;
  const waitlistCompletedQuickstartCount = waitlistSignups.filter(
    (r) => r.progress.completedQuickstart,
  ).length;

  return {
    generatedAtIso: now.toISOString(),
    summary: {
      totalWaitlistSignups: waitlistSignups.length,
      waitlistWithAccountCount,
      waitlistCompletedQuickstartCount,
      totalUsersCount: params.users.length,
      totalAgentsCount: params.agents.length,
      totalCompletedQuickstartCount,
      discoverCount,
      authorizeCount,
      settleCount,
    },
    waitlistSignups,
    agentEngagements,
  };
}
