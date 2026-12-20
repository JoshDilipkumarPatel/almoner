// Add <meta>/<link> here (verification, preconnect) — React hoists them. For scripts use
// next/script with the passed `nonce` (CSP-safe). Edit freely.

import { siteUrl } from '@/lib/site';

export function HeadContent({ nonce }: { nonce?: string }) {
  void nonce;
  const changelogRss = `${siteUrl}/changelog/feed.xml`;
  const changelogJson = `${siteUrl}/changelog/feed.json`;
  return (
    <>
      <link
        rel="alternate"
        type="application/rss+xml"
        title="Almoner changelog (RSS)"
        href={changelogRss}
      />
      <link
        rel="alternate"
        type="application/feed+json"
        title="Almoner changelog (JSON Feed)"
        href={changelogJson}
      />
    </>
  );
}
