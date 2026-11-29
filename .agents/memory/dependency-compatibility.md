---
name: Dependency compatibility checks
description: Non-obvious validation requirements for major dependency overrides and compiler target changes.
---

When overriding Zod across wallet dependencies, exercise the actual third-party schemas with valid and invalid payloads, including optional records and constrained arrays.

**Why:** Some wallet dependencies declare Zod 3, while the security fix requires Zod 4. A successful bundle does not execute those schemas. The patched release tested here supports their single-argument record API, but that must not be assumed for every legacy API or future wallet update.

**How to apply:** Keep the wallet compatibility tests when updating dependencies. Do not substitute `zod/v3` merely to clear a version-based scan: its legacy array parser still visits every element of an oversized constrained array.

Check CommonJS/ESM call boundaries when upgrading transitive dependencies, including URL parsing.

**Why:** A patched decoder can become ESM-only while a legacy consumer still expects `require()` to return a callable function. Bundling and tests for unrelated wallet schemas do not prove this boundary works.

**How to apply:** Prefer updating the consuming wallet utility rather than forcing an incompatible decoder into it. Exercise percent-encoded query values and actual WalletConnect URI parsing.
