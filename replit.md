# ApeChain Chat

## Overview
ApeChain Chat is a wallet-authenticated messenger for the ApeChain ecosystem. Its main messenger and sign-in page use the approved ApeChain/Rolodex-inspired responsive branding. Existing messaging, tipping, group chats, and profile dialogs remain connected to the same services.

## Tech Stack
- **Frontend**: React, TypeScript, Vite, Tailwind CSS, Shadcn UI components
- **Backend**: Express.js, Node.js, PostgreSQL with Drizzle ORM
- **Web3**: wagmi, viem for wallet connectivity and transactions
- **Real-time**: WebSocket for live messaging

## Project Structure
```
├── client/src/
│   ├── components/
│   │   ├── retro/          # Retro-styled UI components (RetroWindow, RetroButton, etc.)
│   │   ├── ui/             # Shadcn UI components
│   │   ├── BuddyList.tsx   # Friend list sidebar with categories
│   │   ├── ChatWindow.tsx  # Real-time chat interface with formatting
│   │   ├── ProfileModal.tsx # User profile editor
│   │   ├── TipModal.tsx    # Crypto tipping interface
│   │   ├── UserSearchModal.tsx # User discovery
│   │   └── WalletConnectButton.tsx # Wallet connection
│   ├── contexts/
│   │   ├── AuthContext.tsx  # Authentication state with wagmi
│   │   └── ThemeContext.tsx # Light/dark theme support
│   ├── pages/
│   │   ├── Landing.tsx      # Home page with features
│   │   ├── Messenger.tsx    # Main chat interface
│   │   └── Docs.tsx         # API documentation
│   └── lib/
│       ├── wagmi.ts         # ApeChain wagmi configuration
│       └── queryClient.ts   # React Query client
├── server/
│   ├── routes.ts           # API endpoints + WebSocket
│   ├── storage.ts          # Database operations
│   └── db.ts               # PostgreSQL connection
└── shared/
    └── schema.ts           # Drizzle schema definitions
```

## Features
1. **Landing Page** - Hero section, features showcase, testimonials
2. **Wallet Authentication** - Connect via MetaMask or injected wallet
3. **User Profiles** - Username, profile picture, away message, social handles
4. **Buddy List** - Friends organized by online/offline status
5. **Real-time Messaging** - 1-on-1 chats with rich text formatting
6. **Crypto Tipping** - Send APE tokens directly in chat
7. **API Documentation** - Developer docs for SDK integration
8. **Token-Gated Chats** - Create group chats requiring ERC20/721/1155 token ownership
   - Shareable invite links with token requirement verification
   - On-chain ownership verification via ApeChain RPC
   - Token ownership checks use only the authenticated primary wallet; client-reported linked wallets are not trusted
   - Background validation every 5 minutes with automatic revocation
   - Real-time WebSocket notifications when access is revoked
9. **NFT Profile Pictures** - Use NFTs from linked wallets as profile pictures
   - Uses `useGlyphOwnershipCheck` hook for verified ownership (v1.0.25+)
   - Automatically includes NFTs from linked wallets and delegated NFTs
   - Ownership verified via Glyph's on-chain verification including delegation chains
   - Visual indicators for linked wallet and delegated NFTs
   - Pre-seeded with 80+ popular ApeChain/Ethereum collections (BAYC, MAYC, Kodas, etc.)
   - Known collections defined in `shared/collections.ts`

## Design Guidelines
- **Authoritative core palette**: Blue `#0054FA`, Deep Navy `#020315`, Pale Blue `#E2F0FF`, White `#FFFFFF`, from the user's supplied ApeCoin styleguide.
- **Typography**: Use the authentic user-supplied, self-hosted Manuka Bold (not the old Test Manuka assets) and self-hosted DM Sans. The styleguide's desktop type targets are in points: navigation Manuka Bold 26pt; H1 Manuka Bold 160pt; H2 Manuka Bold 88pt; H3 DM Sans Bold 18pt; eyebrows DM Sans Bold 16pt; body DM Sans Regular 16pt; buttons Manuka Bold 22pt.
- Use responsive scaling for smaller screens. Dense chat controls/headings and metadata retain compact, readable sizes; do not apply oversized marketing H1/H2 sizes to every messenger heading. DM Mono remains appropriate for technical addresses/code/metadata, not brand eyebrows or ordinary descriptive copy.
- **Buttons**: Manuka Bold labels, filled blue with white text for primary actions, transparent/light-outline secondary actions, modest corner rounding, and accessible focus/hover/disabled states. Preserve compact icon-only controls and touch targets.
- Preserve the approved responsive inbox/conversation/context layout and mobile inbox-to-thread navigation.
- Branded styles are scoped to `.ape-chat`; the existing retro components remain available for legacy surfaces.
- Dark is the initial brand theme; explicitly saved light/dark preferences and specialty conversation themes remain supported.
- Rolodex is a read-only brand reference and potential future integration partner, not a live data source. Do not invent shared communities or profile facts.
- `chat.apechain.com` is a future intended domain; do not change domains or publishing as part of visual updates.

## API Endpoints
- `POST /api/auth/login` - Login with wallet address
- `GET/PATCH /api/users/:id` - User CRUD
- `GET /api/users/search?q=` - Search users
- `GET/POST /api/friends` - Friend management
- `GET/POST /api/conversations` - Conversation management
- `GET/POST /api/conversations/:id/messages` - Messages
- `POST /api/tips` - Record crypto tips

## Database Schema
- **users** - User profiles with wallet, username, status
- **friends** - Friend relationships with categories
- **friend_categories** - Custom buddy list organization
- **conversations** - 1-on-1 and group chats
- **conversation_participants** - Who's in each conversation
- **messages** - Chat messages with formatting
- **tips** - Crypto tip records

## Running Locally
The app runs on port 5000 with the workflow command `npm run dev`.
