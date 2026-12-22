# Research

Evidence behind product, regulatory and app-store decisions. **A claim without a source is a hypothesis.** The `/research` skill follows these rules.

## Registers

| File | Holds |
|---|---|
| [REGULATORY_REGISTER.md](REGULATORY_REGISTER.md) | Legal and regulatory claims for India (RBI, NPCI, MeitY/DPDP, CERT-In, SEBI) and their status |
| [PUBLISHING_READINESS.md](PUBLISHING_READINESS.md) | Google Play and App Store requirements, checklist style |
| [PRODUCT_RESEARCH.md](PRODUCT_RESEARCH.md) | Product hypotheses, competitors and user evidence |

## Evidence standard

Each claim records:

- **Claim:** one sentence, specific enough to be wrong.
- **Source:** a primary source where one exists, with a URL and the section or paragraph. Primary sources are RBI, NPCI, MeitY, CERT-In, UIDAI, SEBI, the Gazette of India, the Google Play Console Help / Developer Policy Center, and Apple's App Review Guidelines and developer docs. News, blogs and vendor posts are only leads.
- **Checked:** the date it was read. Regulations and store policies change.
- **Applies to Arth?** Yes, no or conditional, and why. Tie it to a feature that actually exists or is planned.
- **Type:** law/regulation · regulator direction or circular · platform policy · industry practice · our choice. Don't present an industry practice as a legal requirement.
- **Status:** `unverified` → `verified` (primary source read) → `needs-lawyer` (the source is clear but how it applies to Arth needs a qualified Indian legal or compliance professional).
- **Open questions.**

Rules:

1. Never invent an obligation, and never assume one away. "It's only a budgeting app" isn't evidence either way.
2. If a source can't be fetched or is ambiguous, say so and leave the status `unverified`.
3. Compliance conclusions that would change what we build, or what we tell users, go to the owner, with `needs-lawyer` where appropriate.
4. Re-check `verified` items before a store submission or launch. Anything older than 6 months counts as stale.
