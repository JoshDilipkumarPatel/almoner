//
// Single source of truth used by:
//   • `src/app/api/admin/engagement/route.ts` (server, parses on write)
//   • `src/components/custom/dashboard/engagement-view.tsx` (client, parses on read)
//
// zod-only: safe to import from a `'use client'` file. No server-only deps.

import { z } from 'zod';

export const QuickstartProgress = z.object({
  discoverAtIso: z.string().nullable(),
  authorizeAtIso: z.string().nullable(),
  settleAtIso: z.string().nullable(),
  completedQuickstart: z.boolean(),
  completedAtIso: z.string().nullable(),
});

export const EngagementStatus = z.enum([
  'completed',
  'in_progress',
  'account_created',
  'waitlist_only',
  'no_activity',
]);

export const WaitlistEngagementRow = z.object({
  waitlistId: z.string().min(1),
  email: z.string().min(1),
  signedUpAtIso: z.string().min(1),
  hasAccount: z.boolean(),
  userId: z.string().nullable(),
  userName: z.string().nullable(),
  agentCount: z.number().int().nonnegative(),
  agentIds: z.array(z.string()),
  progress: QuickstartProgress,
  status: EngagementStatus,
});

export const AgentEngagementRow = z.object({
  id: z.string().min(1),
  kind: z.enum(['agent', 'user_without_agent']),
  userId: z.string().nullable(),
  email: z.string().nullable(),
  userName: z.string().nullable(),
  onWaitlist: z.boolean(),
  agentId: z.string().nullable(),
  keyPrefix: z.string().nullable(),
  createdAtIso: z.string().min(1),
  lastUsedAtIso: z.string().nullable(),
  progress: QuickstartProgress,
  status: EngagementStatus,
});

export const EngagementSummary = z.object({
  totalWaitlistSignups: z.number().int().nonnegative(),
  waitlistWithAccountCount: z.number().int().nonnegative(),
  waitlistCompletedQuickstartCount: z.number().int().nonnegative(),
  totalUsersCount: z.number().int().nonnegative(),
  totalAgentsCount: z.number().int().nonnegative(),
  totalCompletedQuickstartCount: z.number().int().nonnegative(),
  discoverCount: z.number().int().nonnegative(),
  authorizeCount: z.number().int().nonnegative(),
  settleCount: z.number().int().nonnegative(),
});

export const AdminEngagementResponse = z.object({
  generatedAtIso: z.string().min(1),
  summary: EngagementSummary,
  waitlistSignups: z.array(WaitlistEngagementRow),
  agentEngagements: z.array(AgentEngagementRow),
});

export type QuickstartProgress = z.infer<typeof QuickstartProgress>;
export type EngagementStatus = z.infer<typeof EngagementStatus>;
export type WaitlistEngagementRow = z.infer<typeof WaitlistEngagementRow>;
export type AgentEngagementRow = z.infer<typeof AgentEngagementRow>;
export type EngagementSummary = z.infer<typeof EngagementSummary>;
export type AdminEngagementResponse = z.infer<typeof AdminEngagementResponse>;
