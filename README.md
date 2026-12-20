# Almoner

**Programmable spending controls for AI agents.** Give an agent a wallet, decide which vendors it may pay and how much it may spend, then see what happened in a single ledger.

Almoner is for developers and platform teams whose agents need to buy compute, data, or API access on someone else's behalf. The owner sets the rules in the dashboard. Agents use MCP or the CLI. Both paths use the same wallet policies and transaction records.

[Watch the product walkthrough](https://youtu.be/bWArdvCVfB4) | [Explore the interactive architecture](https://joshdilipkumarpatel.github.io/almoner/architecture.html) | [Run the sandbox](#try-almoner-locally)

**Status:** The full application source is public. The runnable version uses synthetic funds. Live payments, hosted staging, and production email delivery have not been released.

## What you can do

| Surface | What it does |
| --- | --- |
| Onboarding | Collect waitlist entries, approve access, and require invited users to verify their email before signing in. |
| Web workspace | Create agent wallets, set budgets and approved vendors, and review transaction activity. |
| Spending controls | Enforce wallet and vendor limits before reserving funds. When more than one limit applies, the tighter limit wins. |
| MCP and CLI | Discover wallet policy, quote a compute purchase, reserve the maximum, and settle the actual simulated usage. |
| Ledger | Record the outcome and return a signed receipt. A settlement retry returns the same receipt without another charge. |

For example, the sandbox quotes and reserves **$0.09** for up to 90 seconds of compute. Settling 40 simulated seconds charges **$0.04** and releases **$0.05**. Nothing is billed outside the sandbox.

## Architecture

[Open the interactive Archify diagram](https://joshdilipkumarpatel.github.io/almoner/architecture.html) | [Architecture notes and proposed AWS deployment](docs/architecture.md)

![Almoner architecture: web workspace and MCP/CLI share wallet rules, PostgreSQL and the signed ledger](docs/architecture.svg)

## Try Almoner locally

Install Node.js 24 and start Docker. Run:

```sh
npm ci --ignore-scripts
npm run competition
```

Open the local URL printed by the runner, select **Create a sandbox account**, and use a made-up email. Create a wallet, approve `sandbox.compute`, and try a purchase via MCP or the CLI using the steps below. Press Ctrl+C when finished.

The runner starts the actual application and a disposable PostgreSQL database bound to loopback. It skips email verification **only in this isolated mode**, generates temporary secrets, uses synthetic funds, sends no email, and does not reuse existing account data.

<a id="competition-run-the-actual-app"></a>

The [competition's static walkthrough](https://joshdilipkumarpatel.github.io/almoner/) remains available. It is an illustration, not a hosted copy of the application.


## Developer setup

Use Node.js 24 LTS and PostgreSQL 16. Start with an empty database.

1. Copy `.env.example` to `.env`. Replace the development authentication secret and set your local database URL.
2. Run `npm ci --ignore-scripts`, then `npm run db:generate`.
3. Run `npm run db:migrate:deploy` and `npm run dev`.
4. Visit the address shown by Next.js. `GET /mcp` is the documentation page; JSON-RPC calls use `POST /mcp`.

For production-shaped checks, use `npm run build` and `npm start` with a disposable database before hosting anything. This is a fresh repository baseline. Do not apply it directly to an existing database from another distribution; first compare migration histories and rehearse the data import on a restored staging copy.

### Invite-only access

The public site collects waitlist entries. A securely provisioned administrator approves the entry from **Dashboard → Engagement**. The invited customer creates their account with the same email address, verifies that address in a separate email, and then signs in. Approved Vendors lives inside the workspace.

Configure the email adapter before issuing invitations. The adapter is an exact HTTPS endpoint that accepts JSON with `to`, `subject`, `body` and `html`; it returns an `id` on accepted delivery. Development may use a loopback-only mail capture. Provide a bearer token if the adapter requires one. Do not add an open signup or an automatic admin bootstrap endpoint.

### Sandbox compute

Allowlist `sandbox.compute` in the workspace. Set `ALMONER_URL` and a temporary wallet `ALMONER_KEY` in your local environment; never commit the key.

- `node bin/almoner.mjs discover` shows dollar limits in a terminal and returns stable JSON when piped. Use `--json` to request raw units explicitly.
- `node bin/almoner.mjs compute-quote --max-seconds 90` returns a quote without reserving funds.
- `node bin/almoner.mjs compute-reserve --quote <quote>` places the hold.
- `node bin/almoner.mjs compute-settle --authorization <token> --used-seconds 40` settles synthetic usage, frees the unused budget, and issues a signed receipt. Repeating the same settlement returns the same receipt.

This workflow requires a local ledger signing key; use a dedicated, disposable Ed25519 key for tests. No GPU or money changes hands.

## Verify

Run `npm run lint`, `npm run typecheck`, `npm test`, and `npm run build`. The CI workflow also runs database integration tests on fresh PostgreSQL. To run them locally, use database name `almoner_smoke` on `127.0.0.1` and set `ALMONER_SMOKE=1`. Do not use a shared or production database.

Job schedules are documented in `ops/schedules.toml`; this file does not start or deploy jobs. Timers are configured separately by operators.

## Roadmap

Next: verify a hosted staging environment, including migrations, backup restoration, and email delivery. Then validate one sandbox compute workflow with a design partner. Delegated budgets and per-task model usage attribution are planned, not implemented. Live payments remain off until the release gates are met.

## Security and release gates

See [SECURITY.md](SECURITY.md). Resolve open dependency findings, rehearse hosted backup and migration, and verify real email delivery before inviting a customer. Paid checkout routes reject requests during early access.

The included [MIT license and copyright notice](LICENSE) are retained.
