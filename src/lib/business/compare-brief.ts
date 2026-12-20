// from the recent research brief (four named + two reserved), the five
// capability rows, the wedge headline, and the "what's moved" callout. Pure
// data — no server, no DB. Mirrors `src/lib/business/sim.ts` colocated-data
// pattern.
//
// The schema in `src/lib/contracts/compare-brief.ts` parses this object at
// request time, so a typo here surfaces immediately when /api/compare-brief
// is hit (not at compile time).
//
// Two slots are reserved (`pending-1`, `pending-2`) because the original
// research brief names six entrants but the available in-repo text only
// identifies four. The founder explicitly asked us not to invent vendor
// names — the slots are surfaced as "Awaiting brief" cards in the matrix so
// the row/column count stays at six (matching the brief's headline) and the
// operator can drop the real names in without reshuffling the schema.
import type { CompareBriefInput } from '@/lib/contracts/compare-brief';

// ---------- capability rows (the matrix columns the entrant's table fills) ----
// IDs are stable — the static payload maps them by ID, not by position.

const ROWS: CompareBriefInput['rows'] = [
  {
    id: 'payment-identity',
    label: 'Deterministic payment identity',
    description:
      'A reproducible agent identity that travels across systems on authorize and settle — derived once, not reskinned per call.',
  },
  {
    id: 'spend-caps',
    label: 'Policy-enforced spend caps',
    description:
      'Per-day / per-task / per-tool caps evaluated inside the API at the moment of authorization, not after reconciliation.',
  },
  {
    id: 'vendor-allow-list',
    label: 'Tight vendor allow-list',
    description:
      'A first-class list of accepted counterparties; denied merchants never receive a tokenized charge.',
  },
  {
    id: 'tamper-evident-log',
    label: 'Tamper-evident transaction log',
    description:
      'Append-only signed entries on every authorization and settlement, replayable by an auditor without trusting the platform UI.',
  },
  {
    id: 'mcp-round-trip',
    label: 'MCP round trip',
    description:
      'discover → authorize → settle in a single typed call, no browser step and no human checkpoint at the moment of authorization.',
  },
];

// ---------- wedge (the wallet × spending-control positioning) ----

const WEDGE: CompareBriefInput['wedge'] = {
  eyebrow: 'The wedge',
  heading: 'Wallet × spending control, not just wallet.',
  paragraph:
    "The new crop of agent-payment rails splits into two camps: those that ship a wallet (Coinbase x402, Nevermined's credit balance), and those that ship a wallet plus an in-band spending-control (Almoner). The matrix below reads where each entrant lands on that axis — and where each one breaks.",
};

// ---------- "what's moved" callout ----

const CALLOUT: CompareBriefInput['callout'] = {
  eyebrow: "What's moved in the last six months",
  heading: 'Six new entrants in the wallet-with-rules slot.',
  bullets: [
    {
      id: 'stripe-agentic-rhythm',
      text: "Stripe's Agentic Commerce Suite moves agent identity onto Stripe Issuing — but the spend cap stays a Stripe-platform-set control, not an in-band rule the agent caller can override.",
    },
    {
      id: 'x402-protocol-shift',
      text: 'Coinbase x402 ships "payment as a protocol" — open HTTP-402 + USDC pay-per-request — and explicitly leaves identity, caps, and merchant policy to the buyer\'s own wallet.',
    },
    {
      id: 'credit-balance-cluster',
      text: 'Skyfire and Nevermined both productize a credit-balance model — bounded spend is enforced by a depleted balance, not by a separately declared cap rule.',
    },
    {
      id: 'in-band-cap-position',
      text: 'Almoner remains the only entrant in the set that ships policy-enforced caps as a first-class, in-band primitive evaluated at the moment of authorization.',
    },
    {
      id: 'mcp-round-trip',
      text: 'Of the six entrants, only Almoner delivers the three-step MCP round trip (discover → authorize → settle) in one typed call — the rest keep a browser, plugin, or off-chain confirm step in the loop.',
    },
  ],
};

// ---------- six entrants ----

// `pending-1` / `pending-2` are reserved slots in case the operator adds the
// remaining two names from the brief before publish. The matrix tile shows
// "Awaiting brief" until then; no invented vendor names are surfaced.
const ENTRANTS: CompareBriefInput['entrants'] = [
  {
    id: 'stripe-agentic',
    name: 'Stripe Agentic Commerce Suite',
    slot: "Stripe Issuing + Agent Toolkit + Embedded Checkout tokens for AI agents — extends Issuing with agent-scoped card tokens but keeps the cap control on Stripe's platform side.",
    oneLine:
      'Stripe-managed agent balances with per-call spend controls; merchant allow-list still enforced by Stripe.',
    lastMoved: '2026-Q2',
    capabilities: {
      'payment-identity': 'partial',
      'spend-caps': 'partial',
      'vendor-allow-list': 'partial',
      'tamper-evident-log': 'support',
      'mcp-round-trip': 'partial',
    },
  },
  {
    id: 'coinbase-x402',
    name: 'Coinbase x402',
    slot: 'Open HTTP-402 + USDC pay-per-request protocol — onchain stablecoin settlement, no hosted agent wallet, identity and policy delegated to the caller.',
    oneLine:
      'Pay-per-request onchain; wallet / identity / caps live with the agent operator, not the platform.',
    lastMoved: '2026-Q1',
    capabilities: {
      'payment-identity': 'none',
      'spend-caps': 'none',
      'vendor-allow-list': 'none',
      'tamper-evident-log': 'support',
      'mcp-round-trip': 'partial',
    },
  },
  {
    id: 'skyfire',
    name: 'Skyfire',
    slot: "Verified-agent KYC layer + tokenized merchant credits — agents are KYC'd at onboarding and spend against a per-merchant allowance record issued by the merchant.",
    oneLine:
      'KYC-gated agent identity with per-merchant credits; suite-wide spend caps not enforced by the platform.',
    lastMoved: '2026-Q1',
    capabilities: {
      'payment-identity': 'support',
      'spend-caps': 'partial',
      'vendor-allow-list': 'support',
      'tamper-evident-log': 'support',
      'mcp-round-trip': 'partial',
    },
  },
  {
    id: 'nevermined',
    name: 'Nevermined',
    slot: 'Agent credit balances with smart-contract escrow — agents spend from a pre-funded credit bucket, releases happen against an onchain settlement record.',
    oneLine: 'Credit-balance model; spend bounded by balance, not by an in-band cap rule.',
    lastMoved: '2026-Q1',
    capabilities: {
      'payment-identity': 'partial',
      'spend-caps': 'partial',
      'vendor-allow-list': 'none',
      'tamper-evident-log': 'support',
      'mcp-round-trip': 'partial',
    },
  },
  {
    id: 'pending-1',
    name: 'Awaiting brief',
    slot: 'Reserved entrant slot — pending the remaining two names from the agent-commerce research brief. The matrix column is held stable so the operator can drop in the vendor without changing layout.',
    oneLine:
      'Slot 5 of 6. Awaiting brief — the research brief names six entrants; only four are documented in the available text.',
    lastMoved: '—',
    capabilities: {
      'payment-identity': 'n/a',
      'spend-caps': 'n/a',
      'vendor-allow-list': 'n/a',
      'tamper-evident-log': 'n/a',
      'mcp-round-trip': 'n/a',
    },
  },
  {
    id: 'pending-2',
    name: 'Awaiting brief',
    slot: 'Reserved entrant slot — second pending name from the agent-commerce research brief. Surfaced as a placeholder so the page reads as a six-entrant matrix to the visitor.',
    oneLine:
      'Slot 6 of 6. Awaiting brief — vendor name and slot one-liner to be filled in by the operator before publish.',
    lastMoved: '—',
    capabilities: {
      'payment-identity': 'n/a',
      'spend-caps': 'n/a',
      'vendor-allow-list': 'n/a',
      'tamper-evident-log': 'n/a',
      'mcp-round-trip': 'n/a',
    },
  },
];

export const compareBrief: CompareBriefInput = {
  wedge: WEDGE,
  callout: CALLOUT,
  rows: ROWS,
  entrants: ENTRANTS,
};

// Re-exported so the route handler and the contract module stay in sync —
// not currently used, but it's useful for tests / introspection.
export const __compareBrief = { rows: ROWS, entrants: ENTRANTS };
