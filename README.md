# Almoner

Almoner gives AI agents wallets with enforceable spending rules. Developers can set caps and approved vendors, use the MCP endpoint or CLI to reserve and settle a sandbox purchase, and inspect the signed receipt in the ledger.

**Release status:** private engineering preview. No live payments, no production email delivery configured here, and no deployment workflow in this repository. Hosted staging and dependency remediation are required before a customer launch.

## Competition: run the actual app

Install Node.js 24 and start Docker, then run:

```sh
npm ci --ignore-scripts
npm run competition
```

Open the local URL printed in the terminal and choose **Create a sandbox account**. Use a made-up email address. Verification email is disabled in this mode, so you can go straight to the actual dashboard, create a wallet, set vendor rules, and try the MCP and CLI flows. The app and temporary PostgreSQL database bind to loopback only. Stop with Ctrl+C. The runner generates disposable secrets, uses fake funds, sends no email, and doesn't reuse existing account data.

The [older static illustration](https://joshdilipkumarpatel.github.io/almoner/) remains available, but it is not the actual-app judging path.

## Architecture

[Open the interactive Archify diagram](https://joshdilipkumarpatel.github.io/almoner/architecture.html) · [Architecture notes and proposed AWS deployment](docs/architecture.md)

![Almoner system architecture: web dashboard and MCP/CLI share wallet policy, PostgreSQL, sandbox settlement and signed receipts](docs/architecture.svg)

## Start locally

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

## Security and release gates

See [SECURITY.md](SECURITY.md). Resolve open dependency findings, rehearse hosted backup and migration, and verify real email delivery before inviting a customer. Paid checkout routes reject requests during early access.

The included [MIT license and copyright notice](LICENSE) are retained.
