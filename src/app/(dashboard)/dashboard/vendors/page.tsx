import type { Metadata } from 'next';
import { AllowlistEditor } from '@/components/custom/allowlist/allowlist-editor';
import { requireWorkspaceUser } from '@/lib/business/workspace-session';

export const metadata: Metadata = {
  title: 'Approved vendors',
  robots: { index: false, follow: false },
};

export default async function ApprovedVendorsPage() {
  await requireWorkspaceUser();
  return (
    <section className="flex flex-col gap-6">
      <header className="grid gap-2">
        <h1 className="text-h2 font-display tracking-tight">Approved vendors</h1>
        <p className="text-muted-foreground">
          Choose which vendors agents can use. The tightest applicable limit wins.
        </p>
      </header>
      <AllowlistEditor />
    </section>
  );
}
