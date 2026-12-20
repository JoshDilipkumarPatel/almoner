//
// Pure static: no DB, no zod contract (no client `apiFetch` for an external
// consumer). Mirrors /changelog/feed.xml with the same payload shape expressed
// in JSON, the format integrators (LLM agents, CI bots) prefer.

import { CHANGELOG_ENTRIES } from '@/lib/changelog/seed';
import { siteDescription, siteName } from '@/lib/site';

export const dynamic = 'force-static';

const FEED_URL = 'https://almoner.app/changelog/feed.json';
const CANONICAL_PATH = '/changelog';

interface FeedItem {
  id: string;
  url: string;
  title: string;
  content_text: string;
  date_published: string;
  tags: string[];
}

interface Feed {
  version: 'https://jsonfeed.org/version/1.1';
  title: string;
  home_page_url: string;
  feed_url: string;
  description: string;
  language: string;
  items: FeedItem[];
}

export function GET(): Response {
  const sortedEntries = [...CHANGELOG_ENTRIES].sort((a, b) =>
    a.date < b.date ? 1 : a.date > b.date ? -1 : 0,
  );

  const items: FeedItem[] = sortedEntries.map((entry) => {
    const content =
      entry.summary +
      (entry.links && entry.links.length > 0
        ? ` See: ${entry.links.map((l) => `${l.label} (${l.href})`).join(', ')}.`
        : '');
    return {
      id: `almoner-changelog:v${entry.version}`,
      url: `https://almoner.app${CANONICAL_PATH}#v${entry.version}`,
      title: `v${entry.version} — ${entry.title}`,
      content_text: content,
      // JSON Feed expects RFC3339 timestamps; noon UTC keeps the date stable
      // across every timezone (it never crosses a day boundary in any zone).
      date_published: `${entry.date}T12:00:00Z`,
      tags: [entry.category],
    };
  });

  const feed: Feed = {
    version: 'https://jsonfeed.org/version/1.1',
    title: `${siteName} — Changelog`,
    home_page_url: `https://almoner.app${CANONICAL_PATH}`,
    feed_url: FEED_URL,
    description: siteDescription,
    language: 'en',
    items,
  };

  return new Response(`${JSON.stringify(feed, null, 2)}\n`, {
    headers: {
      'content-type': 'application/feed+json; charset=utf-8',
      'cache-control': 'public, max-age=3600, stale-while-revalidate=86400',
    },
  });
}
