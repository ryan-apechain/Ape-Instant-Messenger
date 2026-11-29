# Threat Model — Ape Instant Messenger

## Overview
AOL-IM-style Web3 chat app. React/Vite frontend, Express + PostgreSQL (Drizzle) backend, WebSocket realtime, Google Cloud (Replit) object storage. Deployed publicly at apeinstantmessenger.com (autoscale, public visibility).

## Trust boundaries
- **Unauthenticated internet → Express API / WS.** Several routes intentionally public (auth challenge/verify, invite info, token info). Others are mistakenly public (see findings).
- **Authenticated user → their own data & conversations they belong to.** Enforced via in-memory session tokens (`x-session-token`) and `isConversationMember` checks.
- **Server → ApeChain RPC / Alchemy / GIPHY.** Outbound reads for token balances and NFT/GIF metadata.
- **Server → object storage bucket** via Replit sidecar signed URLs.

## Authentication
- Wallet signature challenge/response (viem `verifyMessage`); session tokens are 32-byte crypto-random, stored in-memory `Map`, 24h TTL. Token stored client-side in `localStorage`.
- WebSocket authenticated via `auth` message carrying session token.

## Key assets
- Private/token-gated conversation contents and membership.
- User PII (email, wallet address, linked wallets).
- Uploaded media (voice messages) in private bucket.
- Token-gating authorization decisions (control access to gated chats).

## Known weaknesses (this scan, baseline d81e992)
- Token-gating relies on client-supplied `linkedWallets` and client-settable `walletAddress` with no ownership proof → access-control bypass (HIGH).
- `PATCH /api/users/:id` mass-assignment (no field allowlist) (HIGH).
- Object serving (`GET /objects/*`) and upload-URL issuance have no auth/ACL (MEDIUM).
- Poll read/vote endpoints lack membership checks (IDOR, MEDIUM).
- Unauthenticated user search / profile endpoints leak email + wallets (MEDIUM).
- Session token in localStorage; PII in debug logs (LOW).

## Assumptions
- `NODE_ENV=production` in deployment; TLS handled by Replit.
- On-chain balances/ownership are public information (so trusting unverified wallet claims is the core flaw, not the chain reads themselves).
