//
// Pure static: no DB, no zod contract (no client `apiFetch` for an external
// consumer). Built once at build time → agents that subscribe to the feed
// don't pay a render cost on every pull.

import { CHANGELOG_ENTRIES } from '@/lib/changelog/seed';
import { siteDescription, siteName } from '@/lib/site';

export const dynamic = 'force-static';

const SITE_HOMEPAGE = 'https://almoner.app';
const FEED_PATH = '/changelog/feed.xml';
const CANONICAL_PATH = '/changelog';

const escapeXml = (s: string): string =>
  s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');

export function GET(): Response {
  const now = new Date().toUTCString();
  const sortedEntries = [...CHANGELOG_ENTRIES].sort((a, b) =>
    a.date < b.date ? 1 : a.date > b.date ? -1 : 0,
  );

  const items = sortedEntries
    .map((entry) => {
      const cd = new Date(`${entry.date}T00:00:00Z`).toUTCString();
      const description = `${escapeXml(entry.summary)}${
        entry.links && entry.links.length > 0
          ? ` (See: ${entry.links.map((l) => `${escapeXml(l.label)} (${escapeXml(l.href)})`).join(', ')})`
          : ''
      }`;
      return [
        '    <item>',
        `      <title>v${entry.version} — ${escapeXml(entry.title)}</title>`,
        `      <link>${SITE_HOMEPAGE}${CANONICAL_PATH}#v${entry.version}</link>`,
        `      <guid isPermaLink="false">almoner-changelog:v${entry.version}</guid>`,
        `      <pubDate>${cd}</pubDate>`,
        `      <category>${escapeXml(entry.category)}</category>`,
        `      <description>${description}</description>`,
        '    </item>',
      ].join('\n');
    })
    .join('\n');

  const xml = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">',
    '  <channel>',
    `    <title>${escapeXml(siteName)} — Changelog</title>`,
    `    <link>${SITE_HOMEPAGE}${CANONICAL_PATH}</link>`,
    `    <atom:link href="${SITE_HOMEPAGE}${FEED_PATH}" rel="self" type="application/rss+xml" />`,
    `    <description>${escapeXml(siteDescription)}</description>`,
    '    <language>en</language>',
    `    <lastBuildDate>${now}</lastBuildDate>`,
    items,
    '  </channel>',
    '</rss>',
    '',
  ].join('\n');

  return new Response(xml, {
    headers: {
      'content-type': 'application/rss+xml; charset=utf-8',
      'cache-control': 'public, max-age=3600, stale-while-revalidate=86400',
    },
  });
}
