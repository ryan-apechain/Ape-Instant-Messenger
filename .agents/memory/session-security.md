---
name: Session security boundaries
description: Why app and embedded SDK session transports differ and how to keep their security boundary intact.
---

Use HttpOnly cookies for the first-party app and non-persistent in-memory bearer tokens for embedded SDK consumers.

**Why:** Embedded consumers run on unrelated hosts where browser third-party cookie restrictions make a cookie-only SDK unreliable. Keeping header compatibility avoids a new authentication flow; limiting tokens to memory removes persistent browser credential storage. This does not protect a live SDK token from XSS in the host page.

**How to apply:** Do not reintroduce token persistence for reload restoration. Cookie-authenticated writes and WebSockets need same-origin checks. Keep token-bearing authentication responses and private payloads out of logs. Host applications embedding the SDK remain responsible for their own script CSP and escaping untrusted content.
