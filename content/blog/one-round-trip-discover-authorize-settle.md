---
title: One round trip: discover, authorize, settle
date: 2026-08-25
excerpt: How Almoner's three-verb JSON-RPC protocol lets an AI agent inspect its remaining budget, request a single-use authorization token, and settle onto a tamper-evident ledger without a browser or human approval.
author: Almoner
category: protocol
readingTime: 5 min read
---

Most payment APIs were designed around checkout forms and webhook callbacks. An autonomous agent calling a paid API or provisioning compute cannot fill out a form, click through 3DS, or wait for an approval email.

Almoner reduces agent spending to three deterministic JSON-RPC 2.0 verbs over `POST /mcp`: **discover**, **authorize**, and **settle**.

## 1. Discover the budget

Before deciding whether to invoke a paid tool, an agent calls `discover` with its bearer key. Almoner returns the agent's deterministic identity, its daily/weekly/per-task caps, the remaining allowance for the current window, and the active vendor allow-list.

```json
{
  "jsonrpc": "2.0",
  "id": 1,
  "method": "discover"
}
```

Because `discover` is a pure read against the current policy and spend window, agents can plan multi-step tool calls before spending a single cent.

## 2. Authorize with fail-closed policy

When the agent is ready to transact, it calls `authorize` with its `agent` ID, `tool` (vendor), and `amount` in the smallest billable unit (`100` = `$0.01 USD`).

Almoner evaluates four gates in strict order:

1. **Identity match** — The bearer key must own the requested `agent` ID.
2. **Allow-list check** — The requested `tool` must appear on the workspace allow-list or the agent's per-tool rules.
3. **Per-call & per-tool caps** — The charge must fit within the narrowest per-call and per-tool cap.
4. **Daily wallet cap** — Committed spend plus the new charge must stay within the daily budget.

If any gate fails, Almoner returns a structured JSON-RPC deny error (`402 cap_exceeded` or `409 vendor_not_allowed`) and **creates zero authorization state**. If all gates pass, Almoner issues a cryptographically random, single-use, short-lived token (`az_<32 hex>`).

## 3. Settle onto a tamper-evident ledger

Once the tool call executes, the agent calls `settle` with its `az_…` token. Almoner atomically validates and consumes the token (rejecting replays with `404` and expired tokens with `410`), records the settled spend on the wallet ledger, and returns a settlement ID (`st_…`) alongside a deterministic SHA-256 `logEntry` hash (`0x…`).

> Every authorization is a deterministic lookup. Every settlement is a signed event. Every audit is one query away.

Try the full three-call loop live in the [MCP playground](/mcp#playground) or walk through the [Quickstart](/docs/quickstart).
