//
// Server Component shell that requires auth then renders the `<AgentDetail/>`
// client island. The route handler `src/app/api/agents/[id]/route.ts` does
// the owner-scoped lookup; the island fetches that and renders. The Server
// Component never reads or scopes `Agent` directly — it only validates the
// route param shape before handing the id to the island.

import type { Metadata } from 'next';
import { AgentDetail } from '@/components/custom/dashboard/agent-detail';
import { requireWorkspaceUser } from '@/lib/business/workspace-session';
import { siteName } from '@/lib/site';

export const dynamic = 'force-dynamic';

interface PageProps {
  params: Promise<{ id: string }>;
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { id } = await params;
  return {
    title: `Agent ${id} · ${siteName}`,
    description: `Per-agent key fingerprint and identity details on ${siteName}.`,
    robots: { index: false, follow: false },
  };
}

export default async function DashboardAgentDetailPage({ params }: PageProps) {
  await requireWorkspaceUser();
  const { id } = await params;
  if (!id || typeof id !== 'string') {
    // Avoid rendering an empty shell if the URL has a bogus id; the island
    // also surfaces a 404 / not-found on its own data fetch.
    return <AgentDetail agentId="" />;
  }
  return <AgentDetail agentId={id} />;
}
