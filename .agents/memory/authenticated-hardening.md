---
name: Authenticated hardening scope
description: Compatibility and fail-closed decisions for profile and financial-record hardening.
---

Keep security fixes focused on existing functionality rather than adding token-transfer features.

**Why:** The requested hardening explicitly prioritizes fixing vulnerabilities over introducing new flows. The tip UI sends native APE, so unsupported token types must fail closed rather than imply that arbitrary token transfers were verified.

**How to apply:** Add another supported transfer type only with its own on-chain verification, not by accepting client metadata.

Treat user-selectable presence separately from privileged account status.

**Why:** The profile editor already offers online, away, busy, and offline. Removing those choices during mass-assignment hardening would break an existing user feature, while allowing arbitrary status values would leave an unsafe input boundary.

**How to apply:** Preserve only the enumerated presence choices; never broaden them to include roles or moderation states.
