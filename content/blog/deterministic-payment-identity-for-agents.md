---
title: Deterministic payment identity for autonomous agents
date: 2026-08-21
excerpt: Why sharing a founder's credit card or a team-wide API key breaks accountability — and how a deterministic payment identity binds spend caps, vendor allow-lists, and audit logs to every agent.
author: Almoner
category: primitives
readingTime: 5 min read
---

When a team deploys its first autonomous agent that spends real money, the shortcut is almost always the same: drop a shared corporate card or a team-wide API key into an environment variable and hope the prompt behaves.

That shortcut collapses the moment you run a second agent, a third tool, or a retry loop at 3:00 AM.

## Shared credentials erase accountability

When five agents draw from the same card or the same provider key, finance and engineering lose the two questions that matter most when something goes wrong:

- **Which agent spent this dollar?** A monthly vendor invoice only tells you the total. It cannot distinguish a runaway research loop from a revenue-generating customer workflow.
- **Which policy authorized it?** Without a per-agent boundary, revoking a misbehaving worker forces you to rotate credentials across every healthy agent on the platform.

> A shared credential is an un-scoped blast radius. A deterministic payment identity turns every agent into an auditable principal.

## One identity, one policy envelope

In Almoner, every agent receives a deterministic identity (`agt_…`) paired with an opaque bearer key (`almoner_…`) whose plaintext is revealed once at mint and stored only as a SHA-256 digest.

Every spend rule attaches to that identity:

1. **Daily and per-call wallet caps** — Hard ceilings evaluated before any authorization token is issued.
2. **Per-tool allowances** — Separate monthly and per-call budgets for each tool or API counterparty.
3. **Vendor allow-lists** — An explicit list of permitted counterparties; any unlisted vendor is rejected fail-closed with HTTP 409 before a cent moves.
4. **Instant key rotation** — Rotate or revoke a single agent's key without interrupting any sibling agent.

## Accountability by construction

Because the identity travels on every `discover`, `authorize`, and `settle` call, every settled charge lands on a single ledger keyed by `agentId`, vendor, amount, and timestamp. Granting an agent spending authority stops being a leap of faith — it becomes a reproducible line of policy.
