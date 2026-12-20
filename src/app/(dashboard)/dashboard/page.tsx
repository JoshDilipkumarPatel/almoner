import type { Metadata } from 'next';
import { OverviewCards } from '@/components/custom/dashboard/overview-cards';
import { requireWorkspaceUser } from '@/lib/business/workspace-session';
import { siteName } from '@/lib/site';

export const metadata: Metadata = {
  title: `Wallet overview · ${siteName}`,
  description: `Agent wallets, account limits and seven-day settlements for ${siteName}.`,
  robots: { index: false, follow: false },
};

export default async function DashboardOverviewPage() {
  await requireWorkspaceUser();
  return <OverviewCards />;
}
