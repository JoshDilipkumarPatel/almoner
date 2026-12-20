// months" callout. Subcomponent of `<CompareIsland/>`.

'use client';

import { Sparkles } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import type { CompareCallout as CompareCalloutData } from '@/lib/contracts/compare-brief';

export function CompareCallout({ callout }: { callout: CompareCalloutData }) {
  return (
    <section
      aria-labelledby="compare-callout-heading"
      className="rounded-xl border border-brand-200/70 bg-brand-50/60 p-6 shadow-sm dark:border-brand-800/40 dark:bg-brand-950/30 sm:p-8"
    >
      <div className="flex items-center gap-2">
        <Sparkles className="size-4 text-brand-700 dark:text-brand-300" aria-hidden />
        <Badge variant="outline" className="text-foreground">
          {callout.eyebrow}
        </Badge>
      </div>
      <h2
        id="compare-callout-heading"
        className="mt-3 text-h2 font-display tracking-tight text-foreground"
      >
        {callout.heading}
      </h2>
      <ul className="mt-5 flex flex-col gap-3">
        {callout.bullets.map((bullet) => (
          <li key={bullet.id} className="flex gap-3 text-body leading-relaxed text-foreground">
            <span
              aria-hidden
              className="mt-2 inline-block size-1.5 shrink-0 rounded-full bg-brand-600 dark:bg-brand-400"
            />
            <span>{bullet.text}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}
