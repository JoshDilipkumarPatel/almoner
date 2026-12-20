//
// Server-side `requireAuth()` guards the route; the actual data fetch happens
// inside `<AgentsList/>` via `/api/agents`. We export per-page `metadata` so
// the title tag can include the brand.

import type { Metadata } from 'next';
import { AgentsList } from '@/components/custom/dashboard/agents-list';
import { requireWorkspaceUser } from '@/lib/business/workspace-session';
import { siteName } from '@/lib/site';

export const metadata: Metadata = {
  title: `Agents · ${siteName}`,
  description: `Agents minted for this account on ${siteName}.`,
  robots: { index: false, follow: false },
};

export default async function DashboardAgentsPage() {
  await requireWorkspaceUser();
  return <AgentsList />;
}
