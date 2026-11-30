# Ape IM partner integration guide

## Release status and architecture

SDK **2.0.0-rc.1** is a release candidate in this repository, not a published npm release. API contract **v1** is available at `GET /api/contracts/v1/openapi.json` and in the packed SDK as `ape-im-sdk-react/openapi.json`. Existing `/api` routes remain available; new clients use `/api/v1`. Production deployment and npm publication are separate, user-controlled steps.

Use direct browser-to-chat REST and WebSockets from an approved exact origin. A reverse proxy, global wallet injection, internal storage access, and Vite dependency exclusions are unnecessary. `apiUrl` is the chat service's actual configured base URL, optionally including a reverse-proxy path prefix; it is not the partner's origin unless they deliberately run a proxy. Prefix proxies must forward HTTP and WebSocket upgrades and strip that prefix upstream.

**Runtime boundary:** sessions, challenges, socket connections, and rate-limit buckets currently live in one server process. Partner configuration, grants, community controls, categories, hidden threads, and messages are stored in PostgreSQL. Use one application instance with sticky routing for this release candidate. Multiple independent instances need shared sessions, challenge storage, distributed rate limiting, and an inter-instance event transport before scale-out; this change does not configure or publish infrastructure. Browser reloads and server restarts require fresh wallet authentication.

Never put a partner credential, session token, or wallet private key in a URL, browser storage, analytics, or logs. CORS is not authorization.

## 1. Provision a partner from a trusted server

An authenticated first-party account owns a partner. Its server calls `POST /api/partners` with `X-Session-Token` and:

```json
{"name":"Partner name","origins":["https://partner.example"],"rateLimit":120}
```

The response contains the public `id` and a one-time `credential`. Save the credential in your server's secret store. Only its SHA-256 hash is stored by chat. Provisioning and management reject browser Origin / Fetch Metadata headers and cookie sessions. No secret belongs in `ApeIMProvider`. Only exact HTTPS origins are accepted, plus loopback HTTP for local development; paths, wildcard origins, `null`, and credentials are rejected. Use separate origins for development.

Partners may share an approved origin. Browser OPTIONS preflight checks only whether that exact origin is eligible; it does not select a partner audience because browsers send header names, not the `X-Partner-Id` value, during preflight. Actual requests must send the correct public partner ID and pass that partner's session/grant checks. Preflight approval never authorizes a user or another partner's session.

Partner server management calls use `Authorization: Bearer <credential>`, without browser cookies or an Origin:

| Method and path | Body and effect |
|---|---|
| `PUT /api/partner-management/grants` | `{walletAddress, community?, enabled}`. Default community is `default`. Creates an unverified empty account if needed so access can be granted before first login; only a wallet signature can authenticate it. |
| `PUT /api/partner-management/communities/:name` | `{enabled}` enables/disables the named community. |
| `PATCH /api/partner-management/config` | Any of `{name, origins, rateLimit, enabled}` updates this partner only. |
| `POST /api/partner-management/rotate-key` | Returns a new one-time credential and immediately rejects the old key. Store the new value securely. |

Management credentials cannot impersonate users or send their messages. Each browser session still needs the user's wallet signature. User grants and community grants both must be enabled. Policy changes close existing partner sockets immediately; reconnect with a fresh wallet login after access is restored. HTTP requests check current grants on every call. Idle connections are rechecked at most every 15 seconds if grants were changed directly in the database rather than through management.

`rateLimit` bounds requests per minute for this partner in aggregate and per user; socket commands share the aggregate budget, with an additional per-user socket budget. Auth challenge and wallet lookup have separate abuse limits. HTTP throttles expose `Retry-After`; WebSocket access/rate failures close with 1008. Management requests have a separate per-partner budget. Limits are process-local, not distributed.

Feature flags apply to **sessions issued for this partner**, not to a person's independent first-party chat account or other authorized partners.

## 2. Connect without changing browser globals

Create one client per signed-in account/provider. Keep it in your application scope or a stable React memo; do not create a new client on every render.

```tsx
import {
  createApeIMClient, ApeIMProvider, ChatWidget,
  ConversationList, Thread, Composer, FriendCategories,
  useConversations, useApeIM, useApeIMEvents
} from "ape-im-sdk-react";
import "ape-im-sdk-react/styles.css";

const client = createApeIMClient({
  apiUrl: CHAT_API_BASE,
  partnerId: PUBLIC_PARTNER_ID
});

function Messaging() {
  return (
    <ApeIMProvider
      client={client}
      getAddress={() => walletAddress}
      signMessage={message => wallet.signMessage({message})}
    >
      <YourMessenger />
      <ChatWidget />
    </ApeIMProvider>
  );
}
```

Alternatively pass an EIP-1193 `provider` prop. Injected wallet detection remains available, including Glyph provider maps and provider arrays. Explicit adapters never write `window.ethereum`. Providers with a chain getter must report ApeChain mainnet **33139** before signing. Adapter integrations are responsible for keeping the displayed address current and disconnecting when their wallet/account changes; the React provider also checks changed adapter addresses and listens to provider account/chain events.

With both `getAddress` and `signMessage` and no explicit `provider`, the SDK does not consult, query, or subscribe to injected browser wallets. An unrelated installed extension's chain/account changes cannot affect that embedded session.

An account maps to the **exact challenged primary wallet address**, case-insensitively. EOA signatures are checked locally; smart-wallet signatures use ApeChain-aware EIP-1271 / EIP-6492 verification with bounded RPC timeouts and no cross-chain fallback. The smart-wallet owner address is not silently substituted. Challenges are audience-bound, expire after five minutes, and are consumed once. Never merge a smart-wallet account and its owner account without a separate proof-based account-linking design. Automatic linking/merging is not supported.

The widget shows the signed-in wallet. Custom UIs should display `useApeIM().user.walletAddress`.

## 3. Use the same instance outside React

```ts
const unsubscribe = client.subscribeSession(session => {
  // Update transient application state only. Do not persist the token.
});
const user = await client.connect({
  getAddress: () => walletAddress,
  signMessage: message => wallet.signMessage({message}),
  getChainId: () => 33139
});

client.getSessionToken();       // Supported public in-memory getter
client.getSession();            // {user, sessionToken, expiresAt} or null
await client.startDM(memberWalletAddress);
await client.disconnect();     // Clears local state even if logout is offline
unsubscribe();
client.dispose();              // Close sockets/timers/subscriptions on teardown
```

Pass this same instance to `<ApeIMProvider client={client}>`. Multiple instances do not share credentials. There is no supported global getter or localStorage key. SDK requests send `X-Session-Token`, `X-Partner-Id`, and `credentials: "omit"`. The first-party app retains its HttpOnly cookie flow and same-origin write protections.

Raw authentication is `POST /api/v1/auth/challenge {walletAddress}`, sign the exact returned `challenge`, then `POST /api/v1/auth/verify {walletAddress, signature, chainId}`. Send the same public `X-Partner-Id` on both calls. The verify response contains `{user, sessionToken, expiresAt}`. Origin alone never grants access.

## 4. Stable data and errors

Public peers use **PublicUser**: `{id, username, profilePicture, status}`. The authenticated **Account** additionally has wallet address, email, editable handles, preferences, NFT profile fields, profile completeness, linked wallets, and creation time. `createdAt`, `joinedAt`, and other dates on the wire are ISO strings, not JavaScript Date objects. Private wallet/email/preferences are deliberately absent from participants, friends, senders, reactions, and read-receipt users. `displayName`, `avatarUrl`, `nftAvatarUrl`, `twitterHandle`, and `discordHandle` are not canonical user fields.

Canonical names: friend data under `friend`, pending requester under `requester`, participant data under `user`; avatar `profilePicture`; social handles `xUsername` / `telegramUsername`; upload `{uploadURL, objectPath, metadata}`. A DM has exactly two distinct valid participants. Conversation creation is atomic, returns hydrated details, and appears immediately.

`PATCH /users/:id` changes only supplied editable fields. Omitted fields remain unchanged; use explicit `null` for nullable fields. Verified identity fields and unknown fields are rejected. SDK `client.updateProfile` is typed accordingly.

Opt-in `/api/v1` failures are `{error:{code,message}}`; `ApeIMError` exposes `status`, `code`, `message`, and optional `retryAfter`. Legacy `/api` consumers keep their old error shape. Prefer the typed methods; `client.request<T>("/api/...", options)` is the escape hatch for schema-documented endpoints and automatically selects `/api/v1`.

The schema covers every endpoint requested in the feedback. `/users/me/nfts` is an additive alias for the authenticated primary wallet's NFT lookup. Optional external GIF/NFT services may return an empty result when not configured. `polls/:id/vote` takes a **poll option ID**, not a poll ID.

## 5. Media without leaking credentials

```ts
const upload = await client.upload(fileBlob, "photo.png");
await client.sendAttachment(conversationId, upload);
const blob = await client.fetchMedia(upload.objectPath);
// If you create a blob URL yourself, revoke it on reference/account change.
```

`uploadURL` is an authenticated relative PUT endpoint, not a public signed URL. The server checks owner, actual bytes, type, metadata, and size (up to 10 MiB). Image messages use `[img:/objects/uploads/...]` references and bind an upload to one conversation. Private media access still requires conversation membership. Existing ACL-free media requires saved message references; guessing a path grants nothing.

Use `useMedia(reference)` or `UserAvatar` / `MessageContent` for React: references resolve against `apiUrl`, private media is fetched with the session header, and blob URLs are revoked on cleanup/account changes. `resolveMediaUrl` resolves deliberately public image URLs; it does not make an upload public. Never send session headers to external image hosts. Publicly shared avatars can be resolved directly, but `/objects` still passes through the authenticated service. Arbitrarily public/cacheable chat attachments are intentionally unsupported.

## 6. Events, reconnect, and composition

Connect to the configured base URL's `/ws`, replacing HTTP(S) with WS(S). Within ten seconds send:

```json
{"type":"auth","sessionToken":"<in-memory session>","partnerId":"<public partner id>"}
```

Browser Origin must match that partner's allowlist. Omit Origin only for non-browser clients. Never put authentication in the WebSocket URL. Server replies `auth_success {userId}` or `auth_error {error}`. After authentication send `{type:"typing",conversationId}` or `{type:"message",conversationId,content,formatting?}`. REST sending is recommended because it provides a direct persisted response and structured errors.

The SDK shares one socket per client, cleans up subscribers, reconnects with exponential backoff (500 ms to 30 s), and emits `resync` after each successful connection. Hooks reload authoritative state on resync; ordinary list changes do not use interval polling. A 1008 close or `auth_error` expires the local session rather than reconnecting indefinitely with revoked credentials.

All application events have `{type, data}`. Exported `EventData` and `ApeIMEvent` define the additive typed catalog:

| Event | Data |
|---|---|
| `message` | Hydrated `Message`, including `conversationId` and public `sender`. Merge by message ID to deduplicate REST echoes. |
| `typing` | `{conversationId,userId,user?}`; expires locally after three seconds. |
| `conversation_created`, `conversation_updated` | `{conversation}` with participants, latest message, and recipient-specific unread count. |
| `unread_updated`, `conversation_read` | `{conversationId,unreadCount}`. Group unread state is participant-specific. |
| `conversation_removed` | `{conversationId,userId,hidden? ,left?}`. A peer leaving does not remove the remaining members' room. |
| `friends_updated` | `{friends,categories,pending}` for this user only. |
| `categories_updated` | `{friends,categories}` for this user only. |
| `presence_updated` | `{user}` sent to accepted friends only. |
| `poll_updated` | `{conversationId,messageId,poll}`, hydrated separately for each participant's `votedByMe`. |
| `membership_revoked` | `{conversationId,reason,tokenName?}`. Clear any open thread's private data. |

`client.on("conversation_updated", callback)` and `client.subscribe(callback)` return unsubscribe functions. `useApeIMEvents(callback)` reports connection state. Legacy `friend_request`, `friend_accepted`, `friend_removed`, reactions, pinning, poll creation, and read-receipt notifications remain available; the typed catalog includes legacy notifications used by the SDK and the server guide documents their corresponding payloads.

The SDK exports `ConversationList`, `Thread`, `Composer`, `FriendCategories`, `UserAvatar`, and `MessageContent` separately; the existing `ChatWidget` remains available. `Thread` and the list hook use the shared typed client. Missing users/messages render safely; send failures remain visible and preserve drafts. Public components accept ordinary styling via their namespaced CSS classes.

## 7. Categories and conversation removal

Categories are owner-scoped and persisted, not localStorage:

- `GET/POST /friend-categories`, `PATCH/DELETE /friend-categories/:id`.
- `PATCH /friends/:friendUserId/category {categoryId}`; `null` clears the category.
- `FriendCategories` supplies create, rename, delete, and assignment controls.

`DELETE /conversations/:id` and `POST /conversations/:id/leave` have the same semantics: a DM is hidden **only for the caller**, while a group removes the caller's membership. Shared history is never deleted. Reopening/creating the same DM or receiving a new message restores it. Group history is no longer accessible after leaving; token-gated rooms can be rejoined only after verification. Group rename is limited to the creator while still a member. Foreign categories, invalid users, self-DMs, and nonmember operations fail explicitly.

## Compatibility and feedback resolution

| Feedback section | Resolution / evidence |
|---|---|
| 1 CORS / proxy | Exact-origin REST, preflight, media, and WebSocket tests in `server/partner-readiness.integration.test.ts`; no wildcard credentials. |
| 2 Wallet injection | Explicit provider or address/sign-message adapter; no global writes. |
| 3 Identity | Claimed-address/audience-bound challenges, EOA and deterministic EIP-1271/6492 tests in `server/walletVerification.test.ts`; no auto-merge. Real partner smart-wallet browser retest is still required before release. |
| 4 Session internals | Public instance getters/listeners and shared typed client; memory only. |
| 5 Wallet lookup | Rate-limited authenticated public lookup and `client.startDM(address)`. |
| 6 Response shapes | Versioned OpenAPI, hydrated distinct participants, nested-public-user boundary, opt-in standardized errors. |
| 7 Relative media | API-base resolution, authenticated private fetching, blob cleanup; private media deliberately not made public. |
| 8 SDK user type | Explicit PublicUser vs Account with canonical fields and ISO date strings. No invented avatar/display-name aliases. |
| 9 New conversation visibility | Atomic creation, immediate response/list visibility, additive creation events. |
| 10 Real-time protocol | Shared typed socket, event subscriptions, reconnect/resync, multi-device fanout, no routine SDK list polling. |
| 11 Categories | Persistent owner-scoped CRUD/assignment and reusable controls, cross-device integration tests. |
| 12 Removal | Consistent personal DM hide vs group leave; history retained and access tested. |
| 13 PATCH | Strict partial profile updates with omitted-field retention regression checks. |
| 14 Widget / packaging | Message guards, peer names, avatars, visible send errors, reusable components, dual CJS/ESM/types/CSS build and clean-consumer script. |
| 15 Partner controls | Server-only scoped credentials, hashes/rotation, grants/community flags, rate limits, revocation, payload-free audit records; HTTP and open-socket tests. |

## Retest and release gate

Run the server/SDK tests, authenticated-integrity script, production build, and `scripts/verify-sdk-consumer.mjs`. The consumer script installs the packed SDK into an isolated Vite fixture and checks public exports/types/styles and a normal Vite build without patches or dependency exclusions.

Before publication, test ApeAtlas's actual embedded-wallet browser flow on desktop and mobile: verify the displayed smart-wallet address, refresh/reconnect behavior, DM/group creation, category changes on two devices, public avatars, private image/voice access, denied origins, grant/community revocation, and logout. Automated tests use deterministic wallet/RPC cases and an in-memory substitute only for cloud file persistence; they do not claim a live hosted-wallet, live-cloud, or signed-in browser test. Do not approve a multi-instance deployment until the runtime boundary above is addressed.
