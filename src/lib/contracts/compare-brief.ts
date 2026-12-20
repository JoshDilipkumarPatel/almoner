// Mirrors `src/lib/contracts/example.ts`. Safe to import from `'use client'`
// files (zod only, no server-only deps).
//
// The comparison payload has exactly six entrant slots. Two remain reserved
// (id: 'pending-1' / 'pending-2') until the operator fills in the
// agent-commerce research brief — schema enforces the count so the static
// payload can't drift and the matrix UI stays stable.
import { z } from 'zod';

// ---------- capability rows ----------

// 'support'      -> platform delivers this as a first-class primitive
// 'partial'      -> available, but with caveats spelled out in `note`
// 'none'         -> absent on this platform
// 'n/a'          -> not applicable to this entrant's slot (e.g. an x402 rail
//                   isn't going to have an MCP round trip)
export const CapabilityLevel = z.enum(['support', 'partial', 'none', 'n/a']);

export const CompareRow = z.object({
  id: z.string().min(1).max(40),
  label: z.string().min(1).max(120),
  description: z.string().min(1).max(280),
});

// ---------- entrants ----------

export const CompareEntrantId = z.enum([
  'stripe-agentic',
  'coinbase-x402',
  'skyfire',
  'nevermined',
  'pending-1',
  'pending-2',
]);

export const CompareEntrant = z.object({
  id: CompareEntrantId,
  name: z.string().min(1).max(80),
  slot: z.string().min(1).max(200),
  oneLine: z.string().min(1).max(160),
  lastMoved: z.string().min(1).max(40),
  // Every entrant maps every capability ID in the matrix — keeps the table
  // dense and avoids "we don't know" cells hiding the entrant's position.
  capabilities: z.record(z.string(), CapabilityLevel),
});

// ---------- callout + wedge ----------

const CompareCalloutBullet = z.object({
  id: z.string().min(1).max(40),
  text: z.string().min(1).max(240),
});

export const CompareCallout = z.object({
  eyebrow: z.string().min(1).max(60),
  heading: z.string().min(1).max(140),
  // Object bullets (id + text) — gives each bullet a stable React key
  // without resorting to a list-index key, which the lint gate rejects.
  bullets: z.array(CompareCalloutBullet).min(3).max(5),
});

// `wedge` is the wallet × spending-control positioning paragraph that
// anchors the page's hero copy and the description metadata.
export const CompareWedge = z.object({
  eyebrow: z.string().min(1).max(60),
  heading: z.string().min(1).max(160),
  paragraph: z.string().min(1).max(400),
});

// ---------- top-level read shape ----------

export const CompareBrief = z
  .object({
    wedge: CompareWedge,
    callout: CompareCallout,
    rows: z.array(CompareRow).min(3).max(20),
    entrants: z.array(CompareEntrant).length(6),
  })
  .readonly();

export type CapabilityLevel = z.infer<typeof CapabilityLevel>;
export type CompareRow = z.infer<typeof CompareRow>;
export type CompareEntrantId = z.infer<typeof CompareEntrantId>;
export type CompareEntrant = z.infer<typeof CompareEntrant>;
export type CompareCallout = z.infer<typeof CompareCallout>;
export type CompareWedge = z.infer<typeof CompareWedge>;
export type CompareBrief = z.infer<typeof CompareBrief>;

// Input shape (pre-`.readonly()`) for the static business payload. Mirror the
// zod schemas above so the static file is type-checked against the same shape
// the handler `.parse`s at request time. Mutable arrays here so the static
// `as const` payload can be assigned through one explicit `satisfies` without
// fighting readonly/mutable friction.
export type CompareBriefBullet = { id: string; text: string };
export type CompareBriefInput = {
  wedge: CompareWedge;
  callout: Omit<CompareCallout, 'bullets'> & { bullets: CompareBriefBullet[] };
  rows: CompareRow[];
  entrants: CompareEntrant[];
};
