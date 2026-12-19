---
name: dep-review
description: Reviews a proposed npm package (or native SDK) for Arth before it is installed - purpose, need, licence, maintenance, React Native 0.88 New Architecture support, native code, permissions, data flows, size and alternatives. Use whenever a new dependency, upgrade or removal is considered. Never installs anything.
argument-hint: "<package> [version]"
---

# Dependency review

Package: **$ARGUMENTS**

This skill **does not install anything**. It produces the review that `CLAUDE.md` (Dependencies) requires, so the owner can decide.

## Gather (from primary sources: npm registry, the GitHub repo, official docs)

Record each item with where you found it, and mark anything you couldn't confirm as **unverified**.

| Item | What to check |
|---|---|
| Purpose | The problem it solves in Arth, tied to a feature or ADR |
| Need | Why existing code, the platform or a small in-house implementation can't do it |
| Licence | SPDX id, for the package **and** native transitive pieces (pods, Gradle deps) |
| Maintenance | Last release date, release cadence, open/closed issue trend, number of active maintainers, owner (company or individual) |
| Compatibility | React Native 0.88, New Architecture (Fabric/TurboModules), Hermes, React 19. Peer dependencies required. |
| Native footprint | Pods and Gradle dependencies added, min OS versions, build impact |
| **Permissions and data** | Android permissions merged into the manifest; iOS usage strings; network calls; bundled third-party SDKs (analytics, ML Kit, etc.); anything that affects the Play Data safety form or Apple privacy labels |
| Security | Known advisories (`npm audit` / GitHub advisories), install scripts, how much code we'd trust |
| Size | Install size and the effect on app size (approximate, with source) |
| Alternatives | At least one, including "write it ourselves", with the same checks at lower depth |

You may run read-only lookups such as `npm view <pkg> time version license repository peerDependencies`. Never run `npm install`.

## Output

A comparison table, a recommendation with its reason, risks, and what the PR would touch (`package.json`, the lockfile, `ios/Podfile.lock`, native files). Note that each worktree needs `npm ci` and `pod install` afterwards, and that both platforms must be verified. If approved, record the choice in an ADR when it's significant (`/adr`).
