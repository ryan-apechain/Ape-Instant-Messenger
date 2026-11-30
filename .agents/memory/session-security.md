---
name: Session security boundaries
description: Why app and embedded SDK session transports differ and how to keep their security boundary intact.
---

Use HttpOnly cookies for the first-party app and non-persistent in-memory bearer tokens for embedded SDK consumers.

**Why:** Embedded consumers run on unrelated hosts where browser third-party cookie restrictions make a cookie-only SDK unreliable. Keeping header compatibility avoids a new authentication flow; limiting tokens to memory removes persistent browser credential storage. This does not protect a live SDK token from XSS in the host page.

**How to apply:** Do not reintroduce token persistence for reload restoration. Cookie-authenticated writes and WebSockets need same-origin checks. Keep token-bearing authentication responses and private payloads out of logs. Host applications embedding the SDK remain responsible for their own script CSP and escaping untrusted content.

Partner authorization applies to partner-issued sessions, not to the holder's entire first-party account or another partner's sessions.

**Why:** Independent partners must not be able to revoke another application's users. An origin allowlist identifies an embedding context, but does not prove identity or community eligibility.

**How to apply:** Bind the challenged identity and resulting session to the same partner audience. Recheck current user/community grants on requests and outbound delivery; policy changes must close existing scoped sockets, not merely block the next login. Do not silently substitute a smart wallet's owner address.

Treat an explicit address/signature adapter as a complete wallet identity source unless the caller also supplies its provider.

**Why:** An embedded wallet can be on ApeChain while an unrelated installed extension is on another chain. Borrowing that extension's chain or account events makes valid embedded authentication fail or disconnect.

**How to apply:** Provider resolution, chain checks, and account-change subscriptions must use the same selected wallet source. Callback-only integrations must not consult injected providers.
