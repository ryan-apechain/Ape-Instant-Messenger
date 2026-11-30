---
name: Wallet UI testing boundaries
description: Keeping first-party browser fixtures from breaking external wallet-provider initialization.
---

Limit first-party browser API interception to the application's origin, not just a path pattern. Keep authentication fixtures in the test browser, never in app routes or production auth code.

**Why:** The Glyph provider needs external bootstrap configuration even when testing the messenger without performing a wallet sign-in. Its own API paths can match a broad first-party API fixture pattern; intercepting those makes a healthy UI appear blank before the messenger mounts.

**How to apply:** Separate first-party chat responses from external wallet-service traffic in browser checks. Use fixture-backed production-component checks for layout, and label them separately from a real wallet-authenticated end-to-end session.
