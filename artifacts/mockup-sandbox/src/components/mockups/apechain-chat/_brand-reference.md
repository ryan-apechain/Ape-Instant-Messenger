# Read-only Rolodex brand reference

Source: `ryan-apechain/ApeChain-Rolodex`, `artifacts/rolodex/src/index.css` and messaging/connections screens, read through the user's GitHub connection.

The user asked to take initial font, color, and brand guidance from Rolodex and assume chat will eventually live at `chat.apechain.com`. Do not modify Rolodex, configure a domain, or present a future integration as already connected.

## Extracted brand language
- Headings: self-hosted Manuka Bold, uppercase, condensed, confident.
- Body and conversation text: self-hosted DM Sans, weights 400–700.
- Labels and timestamps: DM Mono, weights 400 and 500.
- Electric brand blue: `#0054FA`.
- Pale foreground: `#E2F0FF`.
- Primary navy: `#030A21`.
- Deeper surface: `#020315`.
- Sky accent: `#8DBBFF`.
- Occasional pink and purple accents: `#F2B6E6`, `#B9A6FF`.
- Focus indication: high-contrast sky outline.
- Rolodex uses rounded panels, real avatars with initials fallback, clear connection states, restrained motion, blue sent messages, and dark incoming messages.

## Available downloaded assets
All came from `artifacts/rolodex/public/` in the reference repository. These are available only inside this sandbox and are not hotlinked from GitHub.
- `/__mockup/apechain-reference/fonts/Manuka-Bold.otf`
- `/__mockup/apechain-reference/fonts/DM-Sans-400-700-latin.woff2`
- `/__mockup/apechain-reference/fonts/DM-Mono-400-latin.woff2`
- `/__mockup/apechain-reference/fonts/DM-Mono-500-latin.woff2`
- `/__mockup/apechain-reference/brand/ape-mark.svg`
- `/__mockup/apechain-reference/brand/apechain-wordmark.svg`

## Existing chat and partner context
The actual current messenger source was extracted into `_Messenger.tsx`, `_BuddyList.tsx`, `_ChatWindow.tsx`, and supporting components. `_fixtures.tsx` stubs authentication, queries, modals, and sockets; no production data or credentials are used. Start by reading the extraction to understand feature scope; preserve the Current comparison unchanged.

The main app currently supports DMs, group and token-gated chats, buddy requests, profile/presence, attachments, polls, voice messages, tips, scheduling, and message threading. It need not show every tool simultaneously in the first redesign.

Rolodex connects ApeChain builders and professionals. Its current messaging opens from accepted connections, links from a thread to the member profile, shows unread counts, and pages earlier messages. Useful inspiration: context on where you met a contact, profile details, shared communities, and one-click messaging from another ecosystem app. These are conceptual integration affordances here, not a live Rolodex connection.
