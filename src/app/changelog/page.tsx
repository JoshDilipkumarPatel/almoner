// with a category tag (API / rule-engine / docs), the date, and the semver.
// Seed data lives in src/lib/changelog/seed.ts so the page and the feed.{xml,json}
// route handlers share the same source of truth.

import type { Metadata } from 'next';
import Link from 'next/link';
import { Badge } from '@/components/ui/badge';
import { Separator } from '@/components/ui/separator';
import { OG_CARD_PATH } from '@/lib/brand';
import { type ChangelogCategory, getChangelogEntries } from '@/lib/changelog/seed';
import { siteName, siteUrl } from '@/lib/site';

const FEED_RSS = `${siteUrl}/changelog/feed.xml`;
const FEED_JSON = `${siteUrl}/changelog/feed.json`;

export const metadata: Metadata = {
  title: 'Changelog',
  description: `${siteName} — API and rule-engine updates for early integrators: every release with semver, date, and the category tag (API, rule-engine, docs).`,
  openGraph: {
    title: `Changelog · ${siteName}`,
    description: `${siteName} — API and rule-engine updates for early integrators: every release with semver, date, and the category tag (API, rule-engine, docs).`,
    images: [{ url: OG_CARD_PATH, width: 1200, height: 630, alt: siteName }],
  },
  twitter: {
    card: 'summary_large_image',
    title: `Changelog · ${siteName}`,
    description: `${siteName} — API and rule-engine updates for early integrators: every release with semver, date, and the category tag (API, rule-engine, docs).`,
    images: [OG_CARD_PATH],
  },
  alternates: {
    canonical: '/changelog',
    types: {
      'application/rss+xml': [{ url: FEED_RSS, title: `${siteName} changelog (RSS)` }],
      'application/feed+json': [{ url: FEED_JSON, title: `${siteName} changelog (JSON)` }],
    },
  },
};

// Maps a category tag to its visual treatment (tone + eyebrow): 'API' is the
// feature-default brand tint; 'rule-engine' is muted but readable in dark mode;
// 'docs' reads as a quiet utility-class surface so the reader can skim past it.
const CATEGORY_STYLES: Record<ChangelogCategory, string> = {
  API: 'border-brand-700/40 bg-brand-100/60 text-brand-700 dark:border-brand-500/40 dark:bg-brand-900/40 dark:text-brand-300',
  'rule-engine': 'border-border bg-secondary text-secondary-foreground',
  docs: 'border-border bg-muted text-muted-foreground',
};

export default function ChangelogPage() {
  const entries = getChangelogEntries();

  return (
    <main className="container-page mx-auto max-w-3xl px-6 py-16">
      <header className="flex flex-col gap-5">
        <span className="text-eyebrow">Changelog</span>
        <h1 className="text-h1 font-display tracking-tight text-foreground">
          API and rule-engine updates.
        </h1>
        <p className="text-body-lg text-muted-foreground">
          Every release on {siteName}, in semver order. Category tags flag changes to the API
          surface, changes to spend-rule primitives, or changes to the docs that ship with them.
          Subscribe via{' '}
          <Link
            href={FEED_RSS}
            className="font-medium text-foreground underline-offset-4 hover:underline"
            aria-label={`Subscribe to the ${siteName} changelog via RSS`}
          >
            RSS
          </Link>{' '}
          or{' '}
          <Link
            href={FEED_JSON}
            className="font-medium text-foreground underline-offset-4 hover:underline"
            aria-label={`Subscribe to the ${siteName} changelog via JSON Feed`}
          >
            JSON Feed
          </Link>{' '}
          so your platform picks up new versions without polling this page.
        </p>
        <div className="flex flex-wrap items-center gap-2 pt-1">
          <Badge variant="outline" className="text-foreground">
            Newest first
          </Badge>
          <Badge variant="outline" className="text-foreground">
            Semver
          </Badge>
          <Badge variant="outline" className="text-foreground">
            API · rule-engine · docs
          </Badge>
        </div>
      </header>

      <Separator className="my-10 bg-border" />

      <ol className="flex flex-col gap-0 divide-y divide-border rounded-xl border border-border bg-card text-card-foreground shadow-sm">
        {entries.map((entry) => (
          <li
            key={`${entry.date}-${entry.version}`}
            className="grid grid-cols-[auto_1fr] items-start gap-x-6 gap-y-2 px-5 py-6 sm:px-7 sm:py-7"
          >
            <span className="font-mono text-small tabular-nums text-brand-700 dark:text-brand-300">
              v{entry.version}
            </span>
            <div className="flex flex-col gap-2">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                <time
                  className="font-mono text-caption tabular-nums text-muted-foreground"
                  dateTime={entry.date}
                >
                  {formatDate(entry.date)}
                </time>
                <span aria-hidden className="inline-block size-1 rounded-full bg-border" />
                <span
                  className={`inline-flex items-center rounded-md border px-2 py-0.5 text-caption font-semibold ${CATEGORY_STYLES[entry.category]}`}
                >
                  {entry.category}
                </span>
              </div>
              <h2 className="text-body-lg font-semibold tracking-tight text-foreground">
                {entry.title}
              </h2>
              <p className="text-body leading-relaxed text-muted-foreground">{entry.summary}</p>
              {entry.links && entry.links.length > 0 ? (
                <ul className="flex flex-wrap items-center gap-x-3 gap-y-1 pt-1 text-small">
                  {entry.links.map((link) => (
                    <li key={link.href + link.label}>
                      <Link
                        href={link.href}
                        className="inline-flex items-center gap-1 font-medium text-foreground underline-offset-4 hover:underline"
                      >
                        {link.label}
                        <span aria-hidden className="text-muted-foreground">
                          ↗
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
              ) : null}
            </div>
          </li>
        ))}
      </ol>

      <Separator className="my-10 bg-border" />

      <section className="flex flex-col gap-4">
        <span className="text-eyebrow">Programmatic subscription</span>
        <p className="text-body text-muted-foreground">
          Integrators are encouraged to subscribe to the feed rather than poll this page. Both
          shapes are statically renderable, so a single pull per release is enough:
        </p>
        <ul className="flex flex-col gap-2 font-mono text-small text-foreground">
          <li className="flex items-center gap-3">
            <span className="w-20 shrink-0 text-caption text-muted-foreground">RSS</span>
            <Link
              href={FEED_RSS}
              className="underline-offset-4 hover:underline"
              aria-label={`${siteName} changelog RSS feed`}
            >
              {FEED_RSS}
            </Link>
          </li>
          <li className="flex items-center gap-3">
            <span className="w-20 shrink-0 text-caption text-muted-foreground">JSON</span>
            <Link
              href={FEED_JSON}
              className="underline-offset-4 hover:underline"
              aria-label={`${siteName} changelog JSON Feed`}
            >
              {FEED_JSON}
            </Link>
          </li>
        </ul>
      </section>
    </main>
  );
}

function formatDate(iso: string): string {
  // Render ISO YYYY-MM-DD as "Mon DD, YYYY" — US-style, locale-free so the
  // feed renders identically in every timezone.
  const [y, m, d] = iso.split('-').map((n) => Number.parseInt(n, 10));
  const MONTHS = [
    'Jan',
    'Feb',
    'Mar',
    'Apr',
    'May',
    'Jun',
    'Jul',
    'Aug',
    'Sep',
    'Oct',
    'Nov',
    'Dec',
  ];
  if (!y || !m || !d || !MONTHS[m - 1]) return iso;
  return `${MONTHS[m - 1]} ${d}, ${y}`;
}
