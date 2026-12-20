// siteName/siteDescription; `manifest.ts` + `opengraph-image.tsx` read `brandVisual`.

export const siteName = 'Almoner';
export const siteDescription =
  'Almoner gives every autonomous agent a wallet bounded by explicit rules — budget caps, a vendor allow-list, and a tamper-evident audit log of every charge.';

/**
 * Static share-card image committed at public/og-card.png. Every page's
 * `metadata.openGraph.images` / `metadata.twitter.images` reference this
 * path; `metadataBase` in the root layout resolves it to an absolute URL.
 */
export const OG_CARD_PATH = '/og-card.png';

// PWA + social-share colors. HEX only (the oklch() tokens in globals.css aren't
// readable here) — set to match your brand seed.
export const brandVisual = {
  /** PWA browser-UI / status-bar color. */
  themeColor: '#a86f17',
  /** PWA splash + install background. */
  backgroundColor: '#fdfbf6',
  /** Social-share (OG/Twitter) image. */
  og: {
    background: '#1a1207',
    foreground: '#f7ecd1',
    /** Second line under the site name; '' hides it. */
    tagline: 'Every agent gets a wallet with rules.',
  },
} as const;
