# Arth — Technical Architecture

> Status: **Draft for approval** · Last updated: 2026-12-19
>
> Every decision below is a **proposal**. Once approved, each one becomes an Architecture Decision Record (ADR) in `docs/adr/` — accepted so far: [ADR 0001–0004](adr/README.md). Dependencies are introduced only in the phase that needs them, and each one gets its own short review (purpose, licence, maintenance, alternatives) before install.

## 1. Current state (updated 2026-12-19)

| Item   | Finding                                                                                                                                                                                                                                                                                                                                                               | Action                                                                                              |
| ------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------- |
| App    | React Native **0.88.1** CLI, React 19.3, TypeScript 6, New Architecture + Hermes enabled; four tabs ([ADR 0001](adr/0001-navigation-animation-gesture-libraries.md)): Home (dashboard) and Transactions are built, Budgets and Settings are placeholders. Add and edit expense screens. Encrypted on-device storage ([ADR 0004](adr/0004-encrypted-local-storage.md)) | Keep; app stays at repo root until Phase 4 ([ADR 0002](adr/0002-defer-monorepo-move-to-phase-4.md)) |
| Node   | `.nvmrc` pins Node 24 (used locally and in CI); `engines` requires ≥ 22.11                                                                                                                                                                                                                                                                                            | Done                                                                                                |
| App ID | `in.arthapp.app` on Android and iOS (set 2026-12-12)                                                                                                                                                                                                                                                                                                                  | Fixed — can never change after the first store upload                                               |
| Tests  | Jest unit and component tests for `src/core`, `src/data` (SQL against Node's built-in SQLite), `src/ui`, navigation and both feature screens                                                                                                                                                                                                                          | Grow with each feature                                                                              |
| CI     | GitHub Actions: type-check, lint, format check and test on PRs and `main`                                                                                                                                                                                                                                                                                             | Add gitleaks, Android build (Phase 0)                                                               |
| GitHub | Repo is **public**; `main` protected against force-push, but CI isn't a required check and admins can bypass                                                                                                                                                                                                                                                          | Require the CI check; include admins                                                                |

## 2. System overview

```
┌──────────────────────────┐        HTTPS (TLS 1.2+)        ┌───────────────────────────────────────┐
│  Mobile app (RN 0.88)    │  ───────────────────────────▶  │ AWS ap-south-1 (Mumbai)               │
│  ─ UI (screens, design   │   JWT from Cognito             │                                       │
│    system)               │                                │  API Gateway (HTTP API) + WAF         │
│  ─ packages/core (domain │                                │        │  JWT authoriser (Cognito)     │
│    logic, shared)        │                                │        ▼                              │
│  ─ local encrypted cache │                                │  Lambda: Fastify API (Node/TS)        │
│  ─ Keychain/Keystore     │                                │        │ private subnets              │
└──────────┬───────────────┘                                │        ▼                              │
           │ sign-in                                         │  RDS PostgreSQL (encrypted, KMS)      │
           ▼                                                 │  S3 (imports, encrypted, short TTL)   │
   Amazon Cognito (user pool) ◀──────────────────────────── │  Secrets Manager · CloudWatch · SQS   │
                                                             └───────────────────────────────────────┘
```

## 3. Key decisions

### D1 — Mobile framework: keep React Native CLI (bare)

|                | **React Native CLI (recommended)**                                            | Expo (managed + prebuild)                                    |
| -------------- | ----------------------------------------------------------------------------- | ------------------------------------------------------------ |
| Already set up | ✅                                                                            | Migration needed                                             |
| Learning value | You own `android/` and `ios/`; you learn Gradle, CocoaPods, signing, Fastlane | Native folders are generated; many details hidden            |
| Build/release  | Fastlane + GitHub Actions (free/open source)                                  | EAS Build — excellent, but free tier is limited; paid beyond |
| Native modules | Any library                                                                   | Any library (with prebuild)                                  |
| Upgrades       | Harder (use RN Upgrade Helper)                                                | Easier                                                       |

**Why CLI:** the project already exists, and one of your goals is understanding the full pipeline (native builds, signing, store release). Expo is the better choice if speed matters more than learning, and we can still use individual Expo modules inside a bare app if a specific one is best-in-class.

### D2 — UI approach and toolkit

**Approach:** a small, in-house **Arth design system** (`src/ui/`; `apps/mobile/src/ui/` after the Phase 4 move) — design tokens (colours, spacing, typography, radii) + our own primitives (`Button`, `Text`, `Card`, `AmountText`, `ListRow`, `Screen`). Screens only import from `ui/`, never directly from a third-party UI library.

**Toolkit under it — recommended: React Native Paper (MIT, maintained by Callstack)**

| Option                               | Licence | Pros                                                                                 | Cons                                                                  |
| ------------------------------------ | ------- | ------------------------------------------------------------------------------------ | --------------------------------------------------------------------- |
| **React Native Paper** (recommended) | MIT     | Mature, accessible components, theming, no build-time compiler, no extra Babel setup | Material Design look by default — we restyle via theme                |
| gluestack-ui v2                      | MIT     | Copy-paste components you own (shadcn-style)                                         | Requires NativeWind/Tailwind toolchain — more config to learn at once |
| Tamagui                              | MIT     | Very fast, cross-platform                                                            | Optimising compiler adds build complexity; steeper learning curve     |
| Pure StyleSheet, no toolkit          | —       | Zero dependencies, maximum learning                                                  | Must build accessible inputs, dialogs, menus ourselves                |

**Why:** wrapping Paper behind our own `ui/` layer gives accessible components quickly while keeping the option to swap it later without touching screens. Compatibility with RN 0.88 / New Architecture will be verified at install time (Phase 1).

> **Update 2026-12-12:** Paper is deferred to Phase 3, when forms arrive — see [ADR 0003](adr/0003-defer-react-native-paper-to-phase-3.md). Until then `src/ui` uses React Native primitives and design tokens.

Supporting libraries: React Navigation, react-native-reanimated + worklets and gesture-handler are installed ([ADR 0001](adr/0001-navigation-animation-gesture-libraries.md)). react-native-svg draws icons and the pocket arc ([ADR 0008](adr/0008-react-native-svg.md)). Charts decided in Phase 8.

**Visual direction — "Pocket" (2026-12-27):** warm, friendly everyday money. Greenish-warm neutrals, one **jade** accent for actions and selection, a **marigold** highlight used rarely, and status colours (positive/negative/warning) for status only. Rounded, concentric radius scale (`sm 10 · md 16 · lg 24 · xl 28 · pill`). Signature: the **PocketArc** — a 270° arc showing what's left of today's allowance, draining as you spend and refilling at midnight; over the limit it empties and says so in words. Motion is calm (eased, no bounce near money) and respects Reduce Motion. Icons are one family (Lucide path data, ISC) drawn by our `Icon` component: outline by default, heavier stroke when selected. The bottom bar carries a raised jade **Add** button in the centre. Every text colour role is contrast-tested (WCAG AA, both themes) in `src/ui/theme/__tests__/contrast.test.ts`.

### D3 — Mobile app architecture

- **Feature folders:** `src/features/<feature>/{screens,components,hooks,api}`.
- **Server state:** TanStack Query (MIT) — caching, retries, offline. _Alternative:_ Redux Toolkit Query — more boilerplate.
- **Client state:** Zustand (MIT) for small UI state. _Alternative:_ React Context only — fine until it causes re-render issues.
- **Secrets on device:** `react-native-keychain` (iOS Keychain / Android Keystore) for tokens. Never AsyncStorage for tokens.
- **Local storage:** encrypted SQLite (op-sqlite + SQLCipher), key in Keychain/Keystore — see [ADR 0004](adr/0004-encrypted-local-storage.md).
- **Money:** always integer **paise** (`bigint`/integer), never floating point. One `Money` type in `packages/core`.
- **Dates:** store UTC, display in `Asia/Kolkata`; budget months follow the user's calendar.

### D4 — Shared domain package: `packages/core`

Pure TypeScript, no React, no network. Contains money maths, categorisation rules, budget and **daily-limit calculation**, import parsers. Runs on device _and_ in the API, so the number the user sees is computed by the same tested code in both places. This is where most unit tests will live.

### D5 — Backend: TypeScript + Fastify

| Option                                           | Pros                                                                     | Cons                                                           |
| ------------------------------------------------ | ------------------------------------------------------------------------ | -------------------------------------------------------------- |
| **Node.js + TypeScript + Fastify** (recommended) | One language with mobile; share `packages/core` and API types; fast; MIT | Less "batteries included" than NestJS                          |
| NestJS                                           | Strong structure (modules, DI), popular in enterprise                    | Heavy decorators/abstractions to learn at the same time as AWS |
| Python + FastAPI                                 | Great for future ML/data work                                            | Two languages; cannot share domain code with mobile            |
| Go                                               | Very fast, small binaries                                                | New language; no code sharing                                  |

API style: **REST + OpenAPI**, request/response validated with schemas (TypeBox or Zod — decided in Phase 4). Generated typed client for mobile.

### D6 — Database: PostgreSQL

Financial data is relational (users → accounts → transactions → categories → budgets) and needs transactions (ACID) and constraints. PostgreSQL is free, open source and well supported on AWS.

- **Alternative:** DynamoDB — cheap at small scale and serverless, but aggregations ("spend per category per month") and ad-hoc queries are much harder, and data modelling mistakes are costly.
- **Isolation:** every row carries `user_id`; enforce with **Row-Level Security** in Postgres as a second line of defence against IDOR bugs.
- **Migrations:** versioned SQL migrations, checked in CI. Tool (Drizzle vs Kysely vs node-pg-migrate) decided in Phase 4.
- **Local dev:** Postgres in Docker; integration tests use a throwaway container.

### D7 — Compute on AWS: Lambda first, container-ready

| Option                                          | Monthly cost at tiny scale  | Pros                                              | Cons                                                            |
| ----------------------------------------------- | --------------------------- | ------------------------------------------------- | --------------------------------------------------------------- |
| **API Gateway HTTP API + Lambda** (recommended) | Near zero                   | Pay per request, no servers, scales automatically | Cold starts; DB connections need care (RDS Proxy or small pool) |
| ECS Fargate + ALB                               | ~US$25–40 minimum always-on | Normal long-running server, easy to reason about  | Pay even with zero users                                        |
| App Runner                                      | Moderate                    | Simplest container hosting                        | Less control, fewer learning opportunities                      |

The Fastify app is written as a normal server and wrapped with a Lambda adapter, so moving to Fargate later is a deployment change, not a rewrite.

### D8 — Cloud building blocks (region **ap-south-1, Mumbai**)

Region choice keeps user data in India (DPDP Act, and RBI expectations if we ever become a regulated entity or partner).

| Need          | Service                                                                            | Notes                                                                                                                                                     |
| ------------- | ---------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Auth          | **Amazon Cognito**                                                                 | Email + password with MFA/passkeys. _Alternative:_ self-built auth — high risk, not recommended. Phone OTP in India requires DLT SMS registration → later |
| API           | API Gateway HTTP API + AWS WAF                                                     | Rate limiting, JWT validation                                                                                                                             |
| DB            | RDS PostgreSQL (single-AZ dev, Multi-AZ prod)                                      | _Alternative:_ Aurora Serverless v2 — scales to zero, but pricier when active                                                                             |
| Files         | S3 (private, encrypted, lifecycle rule deletes raw imports after processing)       |                                                                                                                                                           |
| Async work    | SQS + Lambda                                                                       | Statement parsing, insight generation                                                                                                                     |
| Secrets       | Secrets Manager + KMS                                                              | No secrets in code, env files or CI logs                                                                                                                  |
| Observability | CloudWatch logs/metrics/alarms, AWS X-Ray or OpenTelemetry; Sentry for app crashes |                                                                                                                                                           |
| Cost control  | AWS Budgets alerts from day one                                                    | Avoid NAT Gateways in dev (use VPC endpoints) — a common surprise bill                                                                                    |

### D9 — Infrastructure as Code: AWS CDK (TypeScript)

- **Recommended: AWS CDK** (Apache-2.0) — same language as the rest of the stack, high-level constructs with secure defaults.
- _Alternative:_ **OpenTofu** (MPL-2.0, open-source fork of Terraform) — cloud-agnostic and very common in industry; more transferable if you change cloud, but a second language (HCL).
- Nothing is created in AWS by clicking in the console except the initial account, billing alerts and root-account lockdown.

### D10 — Environments

| Env     | Purpose                                           | Data                    |
| ------- | ------------------------------------------------- | ----------------------- |
| `local` | Laptop: Docker Postgres + API + simulator         | Synthetic               |
| `dev`   | Auto-deployed from `main`                         | Synthetic               |
| `prod`  | Real users; deploy only with your manual approval | Real (never copied out) |

Separate AWS accounts for `dev` and `prod` (via AWS Organizations, free) — this is the strongest guard against a dev mistake touching production. A `staging` environment is added before public launch.

### D11 — AI features (later, Phase 9)

- LLM insights only with explicit, separate consent.
- **Data minimisation:** send aggregates ("food: ₹8,400, +40% MoM"), never raw narrations, account numbers or names.
- Provider decided then (Anthropic API vs Claude via Amazon Bedrock — Bedrock keeps traffic inside AWS; regional availability to be verified).

## 4. Proposed repository structure (monorepo, npm workspaces)

```
Arth/
├── apps/
│   └── mobile/                # current RN app moves here (android/, ios/, src/)
│       └── src/
│           ├── ui/            # Arth design system (tokens + primitives)
│           ├── features/      # accounts, transactions, budgets, insights, auth, settings
│           ├── navigation/
│           └── lib/           # api client, storage, telemetry wrappers
├── services/
│   └── api/                   # Fastify API (src/, migrations/, test/)
├── packages/
│   ├── core/                  # pure TS domain logic (money, budgets, daily limit, rules)
│   └── contracts/             # API schemas + generated types shared by app and API
├── infra/                     # AWS CDK app (stacks per environment)
├── tools/
│   └── synthetic-data/        # fake Indian transactions for dev/test
├── docs/
│   ├── adr/                   # Architecture Decision Records
│   └── *.md                   # these documents
├── .github/workflows/         # CI/CD
├── .claude/                   # Claude settings, hooks, skills, agents
├── CLAUDE.md                  # project memory for Claude
└── package.json               # workspace root
```

**Why a monorepo:** shared domain code and API types, one PR can change app + API together, one CI.
_Alternative:_ separate repos for mobile, API and infra — clearer ownership for big teams, but painful version syncing for one developer.
_Workspace tool:_ npm workspaces (already using npm, no new tool). _Alternatives:_ pnpm (faster, stricter, but React Native needs `node-linker=hoisted`), Turborepo/Nx (add later only if builds get slow).
**Risk:** moving the app into `apps/mobile` requires updating Metro `watchFolders`, Podfile paths and Gradle paths. This is done in its own PR with both platforms built and run before merge.
**Timing:** the move happens at the start of Phase 4, when `services/api` is created; until then the app stays at the repo root with `src/` ([ADR 0002](adr/0002-defer-monorepo-move-to-phase-4.md)).

## 5. Quality attributes

| Attribute     | Target                                                          |
| ------------- | --------------------------------------------------------------- |
| Security      | OWASP MASVS (mobile) L1 → L2 before launch; OWASP ASVS L2 (API) |
| Performance   | Cold start < 2 s on mid-range Android; API p95 < 300 ms         |
| Reliability   | Crash-free sessions ≥ 99.5%; API 99.9%                          |
| Accessibility | Screen-reader labels, dynamic type, contrast AA                 |
| Cost          | Dev environment < US$10/month                                   |

## 6. Incremental implementation roadmap

> **2027-01-02:** the backend steps are re-planned in `BACKEND_ROADMAP.md` around end-to-end encrypted sync ([ADR 0009](adr/0009-end-to-end-encrypted-sync.md), proposed). Once approved, its R3–R6 replace Phases 4–7 below.

Each phase is a few small PRs. Each one ends with working software, passing tests, updated docs and the learning checks in `LEARNING_ROADMAP.md`.

| Phase                      | Deliverable                                                                                                                            | Backend needed? | New dependencies (each reviewed first)                                                        |
| -------------------------- | -------------------------------------------------------------------------------------------------------------------------------------- | --------------- | --------------------------------------------------------------------------------------------- |
| **0. Foundation**          | Docs + ADRs, `CLAUDE.md`, `.claude/` guardrails, branch protection, `.nvmrc`, CI (lint/types/tests/gitleaks), real bundle IDs, README  | No              | gitleaks (CI only)                                                                            |
| **1. Mobile shell**        | Navigation, placeholder screens and dark mode ✅ (PR #2); Arth design system in `src/ui`                                               | No              | React Navigation, Reanimated, Worklets, Gesture Handler ✅; SVG when icons/charts are built   |
| **2. Domain core**         | `packages/core`: Money, categories, budget maths, **daily limit**, rule-based categoriser + synthetic data generator, heavy unit tests | No              | Possibly fast-check (property tests)                                                          |
| **3. Local MVP**           | Manual accounts/transactions, CSV import, budgets, recurring bills and the daily-limit home screen — all on-device and encrypted       | No              | Encrypted storage, keychain, CSV parser; UI toolkit decision (Paper or alternative, ADR 0003) |
| **4. API skeleton**        | Monorepo move to `apps/mobile` (ADR 0002), Fastify API, Postgres in Docker, migrations, OpenAPI, health check, integration tests       | Local only      | Fastify, pg, schema lib, migration tool                                                       |
| **5. Auth**                | Cognito sign-up/in, MFA, token storage, biometric lock                                                                                 | Yes (dev)       | Auth client lib                                                                               |
| **6. AWS dev environment** | CDK stacks, GitHub OIDC, auto-deploy `main` to dev, Budgets alarms                                                                     | Yes             | aws-cdk-lib                                                                                   |
| **7. Sync**                | Mobile ↔ API sync, TanStack Query, offline queue, idempotent writes                                                                    | Yes             | TanStack Query                                                                                |
| **8. Observability**       | Structured logs, alarms, dashboards, Sentry crash reporting, charts in app                                                             | Yes             | Sentry SDK, chart lib                                                                         |
| **9. Insights & AI**       | Rule-based insights, then opt-in LLM summaries with minimised data                                                                     | Yes             | LLM SDK                                                                                       |
| **10. Release**            | Staging + prod accounts, Fastlane, internal tracks, runbooks, restore drill, pre-launch security review                                | Yes             | Fastlane                                                                                      |
| **Later**                  | PDF import, Hindi/regional languages, Account Aggregator exploration (regulatory track)                                                | —               | —                                                                                             |

Phases 1–3 deliberately ship a useful **local-only** app first. You learn mobile and domain logic without AWS cost or complexity, and the domain rules are proven before a server exists.
