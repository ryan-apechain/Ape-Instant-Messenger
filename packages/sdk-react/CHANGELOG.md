# Changelog

## 2.0.0-rc.1 — unreleased

### Breaking changes
- Public `User` and private authenticated `Account` are separate types.
- Wire dates are ISO strings, not `Date` objects.
- New SDK requests use additive `/api/v1` and structured `ApeIMError` failures.
- Canonical profile fields replace undocumented avatar/social aliases.
- Approved partner origins and server-side user/community grants are required for partner sessions.

### Added
- Instance-scoped non-React client with public memory-only session subscriptions.
- Explicit wallet adapters, audience-bound challenges, and smart-wallet verification.
- Shared authenticated WebSocket transport, reconnect/resync, and multi-device events.
- Wallet lookup/start-DM, persistent categories, personal DM hiding and group leave.
- API-base-aware private media helpers, safe blob cleanup, and attachment sending.
- Reusable conversation list, thread, composer, category controls, avatars, and message content.
- OpenAPI contract, migration guide, and clean Vite packaging verification.
- Server-only hashed partner credentials, rotation, rate limits, grants, community controls, and live revocation.

### Preserved
- Existing widget and legacy `/api` routes.
- First-party HttpOnly cookie protection and SDK in-memory bearer transport.
- Private media membership checks, protected account fields, and verified transfer restrictions.

### Release limitations
- This version has not been published or deployed.
- Sessions, challenges, rate limits, and socket delivery require a single application process; independent scale-out is not supported.
- Actual embedded-wallet desktop/mobile acceptance and live-cloud media retesting remain release checks.
