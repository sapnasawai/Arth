# Arth — Learning Roadmap

> Status: **Draft for approval** · Last updated: 2026-11-30

Each implementation phase has learning goals and a way to **prove** understanding. A phase is not finished until its "Demonstrate" items are done.

## How understanding is demonstrated

| Method | What it looks like |
|---|---|
| **Explain-back** | You explain a change in your own words (written in the PR or verbally to Claude); Claude asks follow-up "why" questions |
| **Write the ADR** | You write (or heavily edit) the decision record, including the alternatives |
| **Hand-implement** | One small piece per phase is written by you, without AI generating it |
| **Break-and-fix** | Claude introduces a bug on a scratch branch; you find it using logs, debugger or tests |
| **Teach-it** | A short note in `docs/learning/` explaining a concept to a future teammate |

## Phase-by-phase

| Phase | You will learn | Demonstrate |
|---|---|---|
| **0. Foundation** | Git internals (commits, branches, rebase vs merge), GitHub Flow, branch protection, Conventional Commits, CI basics, Claude settings/hooks | Explain what happens on `git rebase`; write a GitHub Actions job yourself; explain why each hook exists |
| **1. Mobile shell** | Monorepo/workspaces, Metro, native project structure (Gradle, CocoaPods), navigation, design tokens, accessibility | Build both platforms from a clean clone; add a new UI primitive by hand; explain the RN New Architecture (JSI, Fabric, TurboModules) at a high level |
| **2. Domain core** | Money as integers, rounding, time zones, pure functions, unit testing, test-driven development, property-based testing | Hand-write the daily-limit function with tests; explain why `0.1 + 0.2` is dangerous for money |
| **3. Local data & import** | CSV parsing, data validation, deduplication, encrypted local storage, Keychain/Keystore | Explain where each piece of data lives on the device and how it's protected |
| **4. Backend** | HTTP/REST, Fastify, OpenAPI, SQL, schema design, indexes, migrations, transactions, Docker, integration tests | Design one table and its indexes yourself; write a migration; explain an `EXPLAIN ANALYZE` output |
| **5. Auth** | OAuth 2.0/OIDC, JWTs, access vs refresh tokens, MFA, passkeys, biometrics | Draw the sign-in sequence diagram; explain what an attacker can do with a stolen access token vs refresh token |
| **6. AWS & IaC** | IAM, VPC/subnets, Lambda, API Gateway, RDS, S3, KMS, Secrets Manager, CDK, OIDC from GitHub, cost management | Deploy dev from scratch; explain every IAM permission in one role; find and explain one line on the AWS bill |
| **7. Sync** | Offline-first patterns, caching, optimistic updates, conflict handling, idempotency | Explain what happens when the user adds a transaction offline and two devices sync |
| **8. Observability** | Structured logging, metrics, tracing, alarms, crash reporting, SLOs | Diagnose a break-and-fix incident using only dashboards and logs |
| **9. Insights & AI** | Rule engines, analytics events, privacy-preserving analytics, LLM prompting, data minimisation, evaluation | Write the consent text and the data that is (and isn't) sent to the LLM |
| **10. Release & operations** | App signing, Fastlane, store tracks, semantic versioning, feature flags, rollbacks, incident response, backups/restore | Ship an internal-track build; run a restore drill; run a mock incident using the runbook |
| **Cross-cutting: security** | OWASP MASVS/ASVS/API Top 10, STRIDE, secrets management, supply chain | Write the threat model for one feature unaided |

## Suggested rhythm

- Each working session starts with a 5-minute "what are we doing and why" from Claude.
- Each PR ends with explain-back.
- Every ~2 weeks: a short retrospective in `docs/learning/journal.md` — what you learned, what's still unclear, what to revisit.

## Free resources to pair with each phase

- React Native docs; React Navigation docs
- PostgreSQL docs ("Tutorial" and "Performance Tips")
- AWS Skill Builder free courses; AWS Well-Architected Framework (Security pillar)
- OWASP MASVS / MASTG, ASVS, API Security Top 10
- "Pro Git" book (free online)
