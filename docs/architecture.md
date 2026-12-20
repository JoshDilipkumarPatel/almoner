# Almoner architecture

[Interactive Archify diagram](https://joshdilipkumarpatel.github.io/almoner/architecture.html) · [Editable diagram source](almoner.architecture.json)

## What exists today

Almoner is a Next.js application with one transactional PostgreSQL database. The web interface and agent API share the same wallet policy and ledger. The CLI is a client of MCP, not a separate payments engine.

```mermaid
flowchart LR
  User[Person or platform owner] --> Web[Next.js web app and dashboard]
  Agent[AI agent or developer] --> CLI[Almoner CLI]
  CLI --> MCP[MCP endpoint]
  Agent --> MCP
  Web --> Session[Session and account checks]
  MCP --> Key[Agent API key and wallet scope]
  Session --> Policy[Wallet rules and spend decisions]
  Key --> Policy
  Policy --> DB[(PostgreSQL: accounts, policy, holds, ledger)]
  Policy --> Simulation[Synthetic compute settlement]
  Simulation --> DB
  DB --> Receipt[Signed receipt and owner ledger]
  Web --> Auth[Invite and email verification]
  Auth --> Mail[Configured email delivery adapter]
```

The quote doesn't hold funds. The reservation checks vendor and wallet limits and holds the maximum. Settlement charges only the simulated use, releases the remainder, and returns a receipt. Retries return the original receipt instead of charging again.

The competition runner starts the **same** application using a temporary loopback database and synthetic funds. Its signup skips email verification only inside that isolated configuration. Normal deployments require an invite and email verification. The older GitHub Pages preview is a separate static illustration, not the application or a payment connection.

## Proposed AWS deployment (not deployed)

| Concern | Suggested service | Why it helps |
| --- | --- | --- |
| Website and MCP API | [Amazon ECS on AWS Fargate](https://aws.amazon.com/fargate/faqs/) | Deploy the same application container without running an EC2 fleet. |
| Public HTTPS and request filtering | [Application Load Balancer](https://docs.aws.amazon.com/elasticloadbalancing/latest/application/) and [AWS WAF](https://docs.aws.amazon.com/waf/latest/developerguide/what-is-aws-waf.html) | Terminate HTTPS, route requests and apply edge protections before the app. |
| Database | [Amazon RDS for PostgreSQL](https://aws.amazon.com/rds/postgresql/) | Managed Postgres with backups and restoration workflows. Keep the database private. |
| Invitation and verification email | [Amazon SES](https://docs.aws.amazon.com/ses/latest/dg/Welcome.html) | Use a verified sender domain to deliver account emails. |
| Secrets and monitoring | [AWS Secrets Manager](https://aws.amazon.com/secrets-manager/) and [Amazon CloudWatch](https://aws.amazon.com/cloudwatch/) | Keep runtime secrets out of the repository and alert on application, settlement, and email failures. |

```mermaid
flowchart LR
  Client[Browser, agent, or CLI] --> Edge[HTTPS load balancer and WAF]
  Edge --> App[ECS Fargate: Almoner application]
  App --> RDS[(Private RDS PostgreSQL)]
  App --> SES[SES: invitation and verification mail]
  SM[Secrets Manager] --> App
  App --> CW[CloudWatch logs and alerts]
```

Start with one isolated staging deployment and rehearse backup, restore, and email delivery. AWS would host and monitor the application; Almoner would still decide who may spend, where, and how much. Keep the payment provider simulated until the independent release gates are closed.
