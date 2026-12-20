import type { Metadata } from 'next';
import { AllowlistDemoEditor } from '@/components/custom/allowlist/allowlist-demo-editor';

export const metadata: Metadata = {
  title: 'Vendor allow-list',
  description: 'Choose the vendors your agents can use and set daily and per-call spending limits.',
  alternates: { canonical: '/allowlist' },
};

export default function AllowlistPage() {
  return (
    <main className="container-page mx-auto flex max-w-5xl flex-col gap-8 py-12 md:py-16">
      <header className="flex flex-col gap-3">
        <span className="text-eyebrow">Spending rules</span>
        <h1 className="font-display text-h2 tracking-tight text-foreground md:text-h1">
          Vendor allow-list preview
        </h1>
        <p className="max-w-3xl text-muted-foreground">
          Choose which vendors your agents can use. Each wallet applies these limits alongside its
          own spending rules. The lower limit wins.
        </p>
      </header>
      <AllowlistDemoEditor />
    </main>
  );
}
