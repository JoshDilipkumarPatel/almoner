# Security

Report suspected vulnerabilities privately to the repository maintainer through an agreed private channel or GitHub private vulnerability reporting when enabled. Do not publish credentials, customer data, or reproductions in public issue threads.

Use isolated, disposable fixtures for testing. Keep service credentials, wallet API keys, email tokens, database credentials, and ledger signing keys out of source control and logs. Rotate any credential that was exposed.

This repository does not deploy automatically. Before hosted pilot access: triage open dependency findings; verify email and private signup behavior; rehearse backup and migration; review request limits, logging, and secret rotation. Keep real payments disabled until the live integration and operational controls are reviewed.
