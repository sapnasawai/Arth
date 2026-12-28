# 0008. react-native-svg for icons and the pocket arc

- **Status:** Proposed
- **Date:** 2026-12-27
- **Deciders:** Sapna Sawai (owner), with Claude as implementer

## Context

The owner chose the "Pocket" visual direction: a warm, friendly everyday-money app whose signature is a **"today's pocket" arc** that drains as you spend today and refills at midnight. It also needs a real icon set — tab icons with a clear selected state, and icons for accounts (bank, cash, card), bills, reminders and the app lock. Until now the tabs were text-only and category markers were coloured initials, because React Native has no built-in vector drawing ([ADR 0001](0001-navigation-animation-gesture-libraries.md) deferred SVG until icons or charts were built). A smooth, partial circular arc cannot be drawn well with plain `View`s.

## Decision

Add **`react-native-svg` 15.16.2**, pinned exactly (`--save-exact` + lockfile).

| Check | Finding (checked 2026-12-27) |
|---|---|
| Purpose | Draw vector shapes: Lucide icon paths (`src/ui/icons/`) and the `PocketArc` primitive |
| Why the platform can't | React Native has no vector path primitive; `View` borders can only fake simple arcs |
| Licence | MIT |
| Maintenance | Software Mansion; 15.16.0 → 15.16.2 released Oct–Nov 2026 (latest 2026-11-30); de-facto standard, used by most RN icon/chart libraries |
| RN 0.88 / New Architecture | Supported (Fabric components + codegen); Android debug build and `pod install` succeed in this repo |
| Native code / permissions | Native code on both platforms (`RNSVG` pod, Android library). **No permissions**, no network |
| Size | ~13 MB in `node_modules` (all platforms + sources); a few hundred KB of native code in the app |
| Transitive deps | `css-select`, `css-tree` (+ `css-what`, `domutils`, `nth-check`, …) — used only by `SvgCss`/`SvgXml` CSS parsing |

**Icons** are path data copied from [Lucide](https://lucide.dev) (ISC licence, attribution in `src/ui/icons/LICENSE-lucide.txt`) into our own `Icon` component — no icon package is installed.

**Rule:** Arth draws only static path data written in our source. We don't use `SvgXml`, `SvgUri`, `SvgCss` or `SvgFromUri` (and never with user or network input).

## Alternatives considered

- **Icon fonts** (e.g. react-native-vector-icons) — another native dependency with font-linking steps; can't draw the arc; whole font shipped for 16 icons; tinting and stroke weight not controllable per state.
- **View-based arcs** (rotated half-circles with borders) — no dependency, but only clean at 180° steps; a 270° arc with round caps and smooth animation becomes fragile layout hacks.
- **PNG icons** — one file per size and density and per colour/theme; can't follow theme tokens or Dynamic Type sizes; can't animate.
- **@shopify/react-native-skia** — far more capable (shaders, charts) but much heavier (several MB per ABI) for what we need now. Reconsider if Phase 8 charts need it.

## Consequences

- One icon family and one stroke system across the app; tabs get icons with a heavier-stroke selected state.
- Charts can move from Views to SVG later without another native dependency.
- Each native dependency adds build surface: Android and iOS must be rebuilt and run when it is upgraded.
- Jest renders `react-native-svg` components as plain host components; no mock was needed.

## Risks

- **`npm audit` reports advisories** in the transitive CSS/DOM parsers (`css-what`, `domutils`, `nth-check`: denial-of-service on deeply nested or crafted SVG/CSS). They're reachable only through `SvgCss`/`SvgXml` parsing untrusted input, which the rule above forbids, so we judge the risk low. The only "fix" npm offers is downgrading to 10.0.0. Recheck on each upgrade; if a release drops or updates these parsers, take it.
- A future upgrade could break the New Architecture build; we'd see it in the Android/iOS build checks.

## References

- react-native-svg: https://github.com/software-mansion/react-native-svg (MIT)
- Lucide: https://lucide.dev, licence https://github.com/lucide-icons/lucide/blob/main/LICENSE (ISC)
- [ADR 0001](0001-navigation-animation-gesture-libraries.md) (deferred SVG)
