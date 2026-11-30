# ape-im-sdk-react

ApeChain messaging SDK. **2.0.0-rc.1 is prepared locally and not yet published.**

```tsx
import { createApeIMClient, ApeIMProvider, ChatWidget } from "ape-im-sdk-react";
import "ape-im-sdk-react/styles.css";

const client = createApeIMClient({
  apiUrl: CHAT_API_BASE,
  partnerId: PUBLIC_PARTNER_ID
});

function App() {
  return (
    <ApeIMProvider
      client={client}
      getAddress={() => address}
      signMessage={message => wallet.signMessage({message})}
    >
      <YourApp />
      <ChatWidget />
    </ApeIMProvider>
  );
}
```

React 18+ is a peer dependency. No provider injection, reverse proxy, Vite dependency exclusions, or internal browser-storage access is required. An explicit EIP-1193 `provider` prop is also supported. Browser origins must be provisioned and the user/community must have server-side partner grants.

## Public interfaces

- `createApeIMClient`: shared instance-scoped typed REST client and socket transport.
- `client.connect({getAddress,signMessage,getChainId?})`, `disconnect`, `dispose`.
- `client.getSessionToken()`, `getSession()`, `subscribeSession(callback)`.
- `client.on(type, callback)`, `subscribe(callback)`, `getConnectionState()`.
- `useApeIM`, `useConversations`, `useChat`, `useApeIMEvents`, `useMedia`.
- `ConversationList`, `Thread`, `Composer`, `FriendCategories`, `UserAvatar`, `MessageContent`, `ChatWidget`.
- Typed conversations, messages, account/profile, wallet lookup/start-DM, friends/categories, media, poll, and structured-error methods. `request<T>("/api/...", options)` supports the other documented API operations.

`useConversations` exposes loading/error state, start-DM, create-group, and refetch. `useChat` exposes messages, participants, typing, loading/error state, send, react, and mark-read. Hooks share the client's one socket and resynchronize on reconnect without recurring list polling.

## Migration from 1.0.5

Version 2 separates public `User` from authenticated `Account`, uses ISO strings for wire dates, and sends requests to additive `/api/v1` endpoints with `{error:{code,message}}` failures. Legacy `/api` routes and the widget remain supported. The canonical fields are `profilePicture`, `xUsername`, and `telegramUsername`; undocumented aliases are not promised.

SDK credentials stay in memory only. Do not read or recreate `ape_im_sdk_session` or persist tokens elsewhere. Use the same client instance inside and outside React; each client has its own session. Show `user.walletAddress` so the authenticated primary wallet is clear. Smart-wallet and owner accounts are not automatically merged.

Use `client.upload`, `sendAttachment`, `fetchMedia`, or `useMedia`. Relative media is resolved against the configured API base. Private objects still require membership and are never turned into public cacheable attachments or token-bearing URLs.

DM removal hides only your inbox entry; group removal leaves the room. The other participants' history is not deleted. Categories persist server-side and sync across devices.

## Full contract and release notes

- Runtime schema: `GET /api/contracts/v1/openapi.json`.
- Runtime guide: `GET /api/contracts/v1/guide`.
- Packed contract: `ape-im-sdk-react/openapi.json`.
- Packed guide: `ape-im-sdk-react/partner-guide.md`.
- Source guide: `docs/partner-integration.md`, including the 15-section partner-feedback matrix, scoped credential provisioning, real-time protocol, and retest checklist.

Partner credentials are **server-only** and are never passed to this provider. CORS is not authorization. Current session/challenge/rate/socket state is single-process; this release candidate requires one application instance with sticky routing, not independent scale-out instances. See the guide's runtime boundary.

Builds produce CJS, ESM, declarations, styles, and contract files. Package publication and production deployment remain explicit user actions.
