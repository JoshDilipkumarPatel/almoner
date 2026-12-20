//
// Admin-only internal view for the founder: shows landing-page waitlist
// signups and which signups / users / agents have completed the end-to-end
// quickstart `discover → authorize → settle` flow.
//
// Gates server-side via better-auth's `getSessionUser()` + admin role check
// (redirects signed-out callers to `/login` and non-admins to `/`), then
// renders `<EngagementView/>` which fetches `/api/admin/engagement` via
// `apiFetch` (uniform data plane, zero Server Component DB queries).

import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { EngagementView } from '@/components/custom/dashboard/engagement-view';
import { hasAdminRole } from '@/lib/business/engagement';
import { getSessionUser } from '@/lib/require-auth';
import { siteName } from '@/lib/site';

export const metadata: Metadata = {
  title: `Signups & engagement · ${siteName}`,
  description: `Internal admin view of waitlist signups and quickstart discover → authorize → settle completions for ${siteName}.`,
  robots: { index: false, follow: false },
};

export default async function DashboardEngagementPage() {
  const user = await getSessionUser();
  if (!user) redirect('/login');
  if (!hasAdminRole(user.role)) redirect('/');
  return <EngagementView />;
}
