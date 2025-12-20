# Ape Instant Messenger - Design Guidelines

## Design Approach: 90s Nostalgia with Modern Web3 Integration + ApeChain Brand

**Primary Reference:** AOL Instant Messenger (AIM) circa 1997-2003
**Brand Guidelines:** ApeChain official brand standards
**Core Principle:** Authentic retro aesthetic meeting modern cryptocurrency functionality with ApeChain brand identity

## Color Palette - ApeChain Brand

**Primary Palette Distribution:** 46% Blue, 29% White, 20% Gray, 5% Accent

**ApeChain Colors:**
- Primary Blue: #1D3FE7 (hsl 227 84% 48%)
- Dark Blue: #142B99 (hsl 227 84% 35%)
- Light Blue/Accent: #E8EDFF (hsl 227 84% 92%)
- White: #FFFFFF
- Gray: #F0F2F8

**Usage:**
- Title bars, headers, primary actions: ApeChain Blue
- Backgrounds (light mode): White and Light Gray
- Backgrounds (dark mode): Dark Blue tones
- Text on blue backgrounds: White
- Accents and highlights: Light Blue

## Typography

**Primary Font:** DM Sans (ApeChain brand font)
**Headline Font:** Manuka Bold/Black (ApeChain brand headlines)

- Headlines/H1-H3: Manuka Bold/Black, tracking-tight
- Headers: DM Sans Bold, 14-16px
- Body: DM Sans Regular, 11-12px  
- Usernames: DM Sans Bold, 12px
- Timestamps: DM Sans Regular, 9px (muted color)
- Code/Technical: DM Mono
- Away Messages: Comic Neue, 11px (retro touch)

**Hierarchy:**
- Window titles: Bold, 12px
- Tab labels: Regular, 11px
- Button text: Bold, 10px
- Chat messages: Regular, 12px
- Status text: Regular, 10px

## Layout System

**Spacing Units:** Use Tailwind units of 1, 2, 3, 4, 6 (tight, retro spacing)

**Window-Based Layout:**
- Everything lives in bordered "windows" with title bars
- Windows have classic 3D beveled borders (2px ridge effect)
- Title bars: 24px height with gradient background
- Window controls (minimize/maximize/close) in top-right of title bars

**Key Layout Patterns:**
- Buddy List: 240px fixed width sidebar
- Chat Windows: 480px × 360px default (resizable feel)
- Profile Editor: 520px × 600px centered modal
- Landing Page: Full-width sections with centered content (max-w-4xl)

## Component Library

### Landing Page Components

**Hero Section:**
- ApeChain blue gradient background (#1D3FE7 to #142B99)
- Large pixelated AIM-style logo
- Tagline in classic system font
- "Sign Up" and "Login" buttons styled as 3D beveled Windows 95 buttons
- Scrolling marquee with feature highlights
- Background: Animated starfield or geometric patterns (90s screensaver aesthetic)

**Features Grid:**
- 2×2 grid on desktop, stack on mobile
- Each feature in a beveled panel with icon
- Icons: Pixelated or simple line drawings
- Panels have subtle drop shadows

**Social Proof:**
- Styled as AIM chat bubbles with user avatars
- Alternating left/right alignment
- Small timestamps like "5:42 PM"

**Footer:**
- Classic gray gradient bar
- Links styled as underlined blue text
- Copyright notice in small Arial

### Messaging Interface Components

**Buddy List Window:**
- Title bar: "Buddy List - [Username]"
- Tabs for different friend categories (collapsible groups)
- User entries: Avatar (32×32) + Username + Status icon
- Online users show green dot, away shows yellow, offline shows red
- Search bar at top with beveled input
- "Add Buddy" button at bottom

**Chat Window:**
- Title bar shows recipient username
- Top toolbar with formatting buttons (B, I, U, Font, Color, Emoji)
- Chat history area with alternating message bubbles
- Your messages: Right-aligned, light blue background
- Their messages: Left-aligned, white background
- Crypto tip button (gold coin icon) next to message input
- Input area: Multi-line textarea with beveled border
- Send button: Classic 3D button style

**Profile Editor:**
- Form fields in beveled panels
- Avatar upload: Circular preview with "Change" button
- Fields: Username, Email, X, Telegram, Away Message
- NFT PFP selector showing wallet NFTs in grid
- Save/Cancel buttons at bottom

**Crypto Tipping Modal:**
- Small popup window (320×400)
- Token selector dropdown
- Amount input with preset buttons ($1, $5, $10)
- Wallet balance display
- Animated coin flip on successful send

### Navigation & Structure

**Landing Page Flow:**
- Fixed header with logo + Sign Up/Login buttons
- Scroll-based sections (no viewport forcing)
- Sticky "Get Started" CTA in header

**App Navigation:**
- Always-visible Buddy List sidebar (collapsible on mobile)
- Chat windows open in main area (tabbed interface)
- Settings icon in top-right corner opens profile modal
- Logout button in Buddy List title bar

## Visual Style

**Borders & Shadows:**
- All windows: 2px outset border (3D effect)
- Buttons: 2px outset, inset on press
- Inputs: 2px inset border
- Drop shadows: 2px offset, low opacity

**Backgrounds:**
- Landing page: Gradient or animated retro pattern
- App interface: Light gray (#E0E0E0)
- Chat areas: White
- Buddy list: Slightly darker gray (#D4D4D4)

**Interactive States:**
- Buttons press inward (border style flip)
- Links turn darker blue on hover
- Chat bubbles slightly lift on hover

## Images

**Landing Page Hero:**
- Large hero image showing AIM-style interface screenshot (nostalgic computer setup or retro aesthetic)
- Placement: Full-width background with overlay, or centered 800px wide
- Style: Slightly pixelated or low-fi aesthetic

**Feature Sections:**
- Screenshot mockups of interface in retro monitor frames
- GIF demonstrations of key features (authentic 90s low-frame animations)
- Pixel art icons for feature highlights

**Profile & Chat:**
- User avatars: 32×32 for buddy list, 64×64 for profiles
- NFT previews: 48×48 in tip modal, 128×128 in profile selector
- Emoji/GIF pickers: Grid layouts with previews

## Accessibility

- Maintain WCAG AA contrast ratios despite retro aesthetic
- All interactive elements keyboard navigable
- Screen reader labels for icon-only buttons
- Focus states visible with dotted outlines (classic Windows style)

## Animation Philosophy

**Minimal & Purposeful:**
- Window "pop-in" when opening (scale from 0.95 to 1)
- Message send: Brief highlight flash
- Typing indicators: Three-dot bounce
- Successful crypto tip: Coin flip animation (0.5s)
- NO smooth scrolling, NO parallax, NO hover lifts (except chat bubbles)

## API/SDK Documentation Page

- Styled as retro "Help File" interface
- Left sidebar navigation (collapsed topics)
- Code blocks in monospace with syntax highlighting
- Copy button on code samples
- Breadcrumb navigation at top
- Classic Windows help icon aesthetic