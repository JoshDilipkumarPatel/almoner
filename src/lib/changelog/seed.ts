//
// Single source of truth for the /changelog page AND the /changelog/feed.{xml,json}
// route handlers: add a new entry here and it shows up everywhere. No DB, no
// fetcher — straight typed data so the feed is statically buildable.

export type ChangelogCategory = 'API' | 'rule-engine' | 'docs';

export interface ChangelogEntry {
  /** Semantic version, e.g. '0.4.0'. */
  version: string;
  /** ISO date the version shipped (YYYY-MM-DD). */
  date: string;
  category: ChangelogCategory;
  title: string;
  /** One-paragraph summary in landing-page voice. */
  summary: string;
  /** Internal links surfaced inside the entry body. */
  links?: Array<{ label: string; href: string }>;
}

// Entries are listed in CHRONOLOGICAL build order (oldest first); the rendering
// layer reverses to newest-first. Today (2026-08-18) the seven shipped versions
// map cleanly to a roughly monthly cadence leading up to the early-access list.
export const CHANGELOG_ENTRIES: readonly ChangelogEntry[] = [
  {
    version: '0.1.0',
    date: '2026-05-12',
    category: 'docs',
    title: 'Landing page and waitlist go live.',
    summary:
      'Almoner lands a public home and an early-access waitlist. Three primitives — deterministic payment identity, policy-enforced spend caps, and a tamper-evident transaction log — meet the same one-round-trip authorization the API later ships.',
    links: [{ label: '/', href: '/' }],
  },
  {
    version: '0.2.0',
    date: '2026-06-09',
    category: 'docs',
    title: 'Docs and FAQ land the conceptual model.',
    summary:
      'Two new surfaces: /docs lays out the four primitives an agent receives on connect, and /faq walks through the five objections every platform team asks before they hand an agent a wallet — liability, who issues the wallet, audit trail, refunds, and human override.',
    links: [
      { label: '/docs', href: '/docs' },
      { label: '/faq', href: '/faq' },
    ],
  },
  {
    version: '0.3.0',
    date: '2026-07-07',
    category: 'docs',
    title: 'Quickstart and API reference land.',
    summary:
      'The docs surface splits into the two halves integrators actually need: /docs/quickstart walks the canonical discover → authorize → settle round trip in three calls, and /docs/reference documents the auth, authorize, and settle endpoints — request shape, response shape, side-effects, and error codes.',
    links: [
      { label: '/docs/quickstart', href: '/docs/quickstart' },
      { label: '/docs/reference', href: '/docs/reference' },
    ],
  },
  {
    version: '0.4.0',
    date: '2026-08-04',
    category: 'API',
    title: 'Pricing tiers and a comparator page go live.',
    summary:
      'Hobby, Team, and Platform tiers ship — each with a per-stipend cap, monthly transaction volume, agent count, and vendor allow-list — alongside /pricing. The Platform cohort above a $5k / mo spend profile gets a direct line at  for single-tenant deployment. /compare follows next to the pricing surface.',
    links: [
      { label: '/pricing', href: '/pricing' },
      { label: '/compare', href: '/compare' },
    ],
  },
  {
    version: '0.4.1',
    date: '2026-08-11',
    category: 'docs',
    title: 'Comparison page: Almoner vs legacy vendor wallets.',
    summary:
      'Land the side-by-side comparison page covering the wallet prong, the spend-cap prong, the vendor allow-list, the signed log, and the MCP round trip against the legacy one-vendor-one-API wallet setups held over from the pre-agent era.',
    links: [{ label: '/compare', href: '/compare' }],
  },
  {
    version: '0.5.0',
    date: '2026-08-18',
    category: 'API',
    title: 'MCP endpoints ship — discover, authorize, settle.',
    summary:
      'First-class MCP server baits the three core verbs into a typed agent round trip: discover returns the wallet’s cap and remaining budget, authorize decides whether a would-be charge clears policy and emits a signed token, settle closes the charge and appends to the tamper-evident log. Rate limits and authentication live on the page.',
    links: [
      { label: '/mcp', href: '/mcp' },
      { label: '/docs/reference', href: '/docs/reference' },
    ],
  },
  {
    version: '0.5.1',
    date: '2026-08-18',
    category: 'rule-engine',
    title: 'Vendor allow-list enforcement moves server-side.',
    summary:
      'Vendor allow-list evaluation moves from advisory (logged but not blocking) to enforced on the authorize path. A charge whose tool is not on the agent’s allow-list is denied at authorize time with a structured error code, so the spend cap plus the allow-list together describe one closed policy loop.',
    links: [
      { label: '/docs/reference', href: '/docs/reference' },
      { label: '/mcp', href: '/mcp' },
    ],
  },
];

/** Newest-first view of the changelog (what /changelog renders). */
export function getChangelogEntries(): readonly ChangelogEntry[] {
  return [...CHANGELOG_ENTRIES].sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
}
