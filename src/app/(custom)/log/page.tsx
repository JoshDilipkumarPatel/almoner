import type { Metadata } from 'next';
import { Suspense } from 'react';
import { LogViewer } from '@/components/custom/log/log-viewer';

export const metadata: Metadata = {
  title: 'Transaction log',
  description: 'Review your agent’s spending decisions, policy changes and settlement receipts.',
  alternates: { canonical: '/log' },
  robots: { index: false },
};

export default function LogPage() {
  return (
    <main className="container-page mx-auto flex max-w-5xl flex-col gap-8 py-12 md:py-16">
      <header className="flex flex-col gap-3">
        <span className="text-eyebrow">Wallet activity</span>
        <h1 className="font-display text-h2 tracking-tight text-foreground md:text-h1">
          Transaction log
        </h1>
        <p className="text-muted-foreground">
          Review spending decisions, policy changes and settlement receipts for one agent at a time.
        </p>
      </header>
      <Suspense fallback={<p>Loading ledger…</p>}>
        <LogViewer />
      </Suspense>
    </main>
  );
}
