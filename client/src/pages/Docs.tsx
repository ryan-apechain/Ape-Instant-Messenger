import { useState } from "react";
import { useLocation } from "wouter";
import {
  ChevronRight,
  ChevronDown,
  Copy,
  Check,
  Home,
  Book,
  Code,
  Zap,
  MessageCircle,
  Users,
  Coins,
  Key,
} from "lucide-react";
import { RetroWindow } from "@/components/retro/RetroWindow";
import { RetroButton } from "@/components/retro/RetroButton";
import { ApeIcon } from "@/components/retro/AIMIcon";
import { ThemeToggle } from "@/components/ThemeToggle";
import { useTheme } from "@/contexts/ThemeContext";
import { cn } from "@/lib/utils";

import { UserPlus, MessagesSquare, Wifi, Shield, Mic, Timer, BarChart3, Settings, Bell } from "lucide-react";

const navItems = [
  { id: "getting-started", title: "Getting Started", icon: Book },
  { id: "authentication", title: "Authentication", icon: Key },
  { id: "users", title: "Users API", icon: Users },
  { id: "friends", title: "Friends API", icon: UserPlus },
  { id: "conversations", title: "Conversations", icon: MessagesSquare },
  { id: "token-gated", title: "Token-Gated Chats", icon: Shield },
  { id: "messaging", title: "Messages API", icon: MessageCircle },
  { id: "polls", title: "Polls API", icon: BarChart3 },
  { id: "voice-messages", title: "Voice Messages", icon: Mic },
  { id: "scheduled", title: "Scheduled Messages", icon: Timer },
  { id: "preferences", title: "User Preferences", icon: Settings },
  { id: "websocket", title: "WebSocket Events", icon: Wifi },
  { id: "tipping", title: "Crypto Tipping", icon: Coins },
  { id: "webhooks", title: "Webhooks", icon: Zap },
  { id: "sdk", title: "SDK Reference", icon: Code },
];

function CodeBlock({ code, language = "typescript" }: { code: string; language?: string }) {
  const [copied, setCopied] = useState(false);
  const { theme } = useTheme();
  const isDark = theme === "dark";

  const handleCopy = () => {
    navigator.clipboard.writeText(code);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className={cn(
      "relative group border-2 my-4",
      isDark
        ? "bg-[#0a0a0a] border-[#404040]"
        : "bg-[#1a1a1a] border-[#808080]"
    )}>
      <div className={cn(
        "flex items-center justify-between px-3 py-1 border-b",
        isDark ? "border-[#404040] bg-[#1a1a1a]" : "border-[#606060] bg-[#2a2a2a]"
      )}>
        <span className="text-[10px] text-white/60 font-mono">{language}</span>
        <button
          onClick={handleCopy}
          className="text-white/60 hover:text-white transition-colors"
          title="Copy code"
          data-testid="button-copy-code"
        >
          {copied ? (
            <Check className="w-3.5 h-3.5 text-status-online" />
          ) : (
            <Copy className="w-3.5 h-3.5" />
          )}
        </button>
      </div>
      <pre className="p-4 overflow-x-auto text-xs font-mono text-white/90 leading-relaxed">
        <code>{code}</code>
      </pre>
    </div>
  );
}

export default function Docs() {
  const [, navigate] = useLocation();
  const { theme } = useTheme();
  const isDark = theme === "dark";
  const [activeSection, setActiveSection] = useState("getting-started");
  const [expandedSections, setExpandedSections] = useState<Set<string>>(new Set(["getting-started"]));

  const toggleSection = (id: string) => {
    setExpandedSections((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
    setActiveSection(id);
  };

  return (
    <div className={cn(
      "min-h-screen",
      isDark ? "bg-[#1a1a1a]" : "bg-[#c0c0c0]"
    )}>
      <header className={cn(
        "fixed top-0 left-0 right-0 z-50 border-b-2",
        isDark
          ? "bg-[#1a1a1a]/95 backdrop-blur border-[#404040]"
          : "bg-[#e0e0e0]/95 backdrop-blur border-[#808080]"
      )}>
        <div className="max-w-7xl mx-auto px-4 py-2 flex items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <button
              onClick={() => navigate("/")}
              className="flex items-center gap-2"
              data-testid="link-home"
            >
              <ApeIcon size="sm" />
              <span className="text-sm font-bold">Ape IM</span>
            </button>
            <div className="text-xs text-muted-foreground">API Documentation</div>
          </div>
          <div className="flex items-center gap-2">
            <ThemeToggle />
            <RetroButton variant="primary" size="sm" onClick={() => navigate("/")} data-testid="button-back-home">
              <Home className="w-3 h-3" />
              Back to App
            </RetroButton>
          </div>
        </div>
      </header>

      <div className="pt-14 flex">
        <nav className={cn(
          "w-56 fixed left-0 top-14 bottom-0 overflow-y-auto border-r-2 retro-scrollbar",
          isDark ? "bg-[#0a0a0a] border-[#404040]" : "bg-[#d0d0d0] border-[#808080]"
        )}>
          <div className="p-4">
            <div className="text-[10px] font-bold uppercase text-muted-foreground mb-3">
              Documentation
            </div>
            {navItems.map((item) => (
              <button
                key={item.id}
                onClick={() => toggleSection(item.id)}
                className={cn(
                  "w-full flex items-center gap-2 px-3 py-2 text-xs text-left rounded-none mb-1 transition-none",
                  activeSection === item.id
                    ? isDark
                      ? "bg-aim-blue/20 text-white"
                      : "bg-aim-blue/20 text-black"
                    : "hover:bg-black/5 dark:hover:bg-white/5"
                )}
                data-testid={`nav-${item.id}`}
              >
                <item.icon className="w-3.5 h-3.5 flex-shrink-0" />
                <span className="flex-1">{item.title}</span>
                {expandedSections.has(item.id) ? (
                  <ChevronDown className="w-3 h-3" />
                ) : (
                  <ChevronRight className="w-3 h-3" />
                )}
              </button>
            ))}
          </div>
        </nav>

        <main className="ml-56 flex-1 p-8 max-w-4xl">
          <div className="prose prose-sm dark:prose-invert max-w-none">
            {activeSection === "getting-started" && (
              <RetroWindow title="Getting Started" showControls={false}>
                <div className={cn("p-6", isDark ? "bg-[#2a2a2a]" : "bg-white")}>
                  <h1 className="text-xl font-bold mb-4">Ape Instant Messenger API</h1>
                  <p className="text-sm text-muted-foreground mb-6">
                    Integrate real-time messaging into your ApeChain dApp with the Ape IM SDK.
                    This documentation covers everything you need to add native chat functionality
                    to your application.
                  </p>

                  <h2 className="text-lg font-bold mb-3">Quick Start</h2>
                  <p className="text-sm text-muted-foreground mb-4">
                    Install the SDK using your preferred package manager:
                  </p>

                  <CodeBlock
                    language="bash"
                    code={`npm install @ape-im/sdk-react`}
                  />

                  <h2 className="text-lg font-bold mb-3 mt-6">One-Line Integration</h2>
                  <p className="text-sm text-muted-foreground mb-4">
                    Add the chat widget to your app with just a few lines:
                  </p>

                  <CodeBlock
                    language="tsx"
                    code={`import { ApeIMProvider, ChatWidget } from '@ape-im/sdk-react';
import '@ape-im/sdk-react/styles.css';

function App() {
  return (
    <ApeIMProvider 
      apiUrl="https://ape-im.replit.app"
      theme="dark"
    >
      <YourApp />
      <ChatWidget position="bottom-right" />
    </ApeIMProvider>
  );
}`}
                  />

                  <p className="text-sm text-muted-foreground mt-4">
                    That's it! Your users can now click the floating chat bubble to connect their wallet and start chatting.
                  </p>

                  <h2 className="text-lg font-bold mb-3 mt-6">Configuration Options</h2>
                  <CodeBlock
                    language="tsx"
                    code={`<ApeIMProvider
  apiUrl="https://your-ape-im-instance.com"  // Required: Your API endpoint
  theme="dark"                               // 'light' | 'dark' | 'system'
  onConnect={(user) => console.log(user)}   // Callback when user connects
  onDisconnect={() => console.log('bye')}   // Callback when user disconnects
>
  <ChatWidget
    position="bottom-right"    // 'bottom-right' | 'bottom-left'
    offset={{ x: 20, y: 20 }} // Distance from corner
    defaultOpen={false}        // Start with widget open
    bubbleSize={60}           // Size of chat bubble in px
    zIndex={9999}             // CSS z-index
  />
</ApeIMProvider>`}
                  />

                  <h2 className="text-lg font-bold mb-3 mt-6">Features</h2>
                  <ul className="text-sm text-muted-foreground space-y-2 list-disc list-inside">
                    <li>Glyph wallet authentication on ApeChain</li>
                    <li>Real-time messaging with WebSocket support</li>
                    <li>1-on-1 and group chat conversations</li>
                    <li>Token-gated chats (ERC20, ERC721, ERC1155)</li>
                    <li>NFT profile picture verification</li>
                    <li>Crypto tipping with APE tokens</li>
                    <li>Rich text formatting (bold, italic, colors)</li>
                    <li>Emoji reactions, GIF support, and Otherside Feels stickers</li>
                    <li>Voice messages with waveform visualization</li>
                    <li>Ephemeral/disappearing messages</li>
                    <li>In-chat polls with voting</li>
                    <li>Scheduled messages</li>
                    <li>Custom chat themes and notification sounds</li>
                    <li>Read receipts with privacy toggle</li>
                    <li>Buddy list with friend categories</li>
                    <li>Suggested buddies and user discovery</li>
                    <li>Typing indicators</li>
                  </ul>
                </div>
              </RetroWindow>
            )}

            {activeSection === "authentication" && (
              <RetroWindow title="Authentication" showControls={false}>
                <div className={cn("p-6", isDark ? "bg-[#2a2a2a]" : "bg-white")}>
                  <h1 className="text-xl font-bold mb-4">Authentication</h1>
                  <p className="text-sm text-muted-foreground mb-6">
                    Ape IM uses Glyph for Web3 authentication. Users connect their wallets
                    and the backend creates a session for authenticated requests.
                  </p>

                  <h2 className="text-lg font-bold mb-3">Login with Wallet</h2>
                  <p className="text-sm text-muted-foreground mb-4">
                    After Glyph wallet connection, login to create a session:
                  </p>

                  <CodeBlock
                    language="bash"
                    code={`POST /api/auth/login

Request:
{
  "walletAddress": "0x..."
}

Response:
{
  "user": {
    "id": "uuid",
    "walletAddress": "0x...",
    "username": "CryptoApe",
    "status": "online",
    "isProfileComplete": true
  },
  "sessionToken": "abc123...",
  "expiresAt": "2024-01-16T10:30:00Z"
}`}
                  />

                  <h2 className="text-lg font-bold mb-3 mt-6">Session Token Usage</h2>
                  <p className="text-sm text-muted-foreground mb-4">
                    Include the session token in all authenticated requests:
                  </p>

                  <CodeBlock
                    language="bash"
                    code={`curl -X GET /api/users/me \\
  -H "X-Session-Token: YOUR_SESSION_TOKEN"`}
                  />

                  <h2 className="text-lg font-bold mb-3 mt-6">Logout</h2>

                  <CodeBlock
                    language="bash"
                    code={`POST /api/auth/logout
Header: X-Session-Token: YOUR_SESSION_TOKEN

Response:
{ "success": true }`}
                  />

                  <h2 className="text-lg font-bold mb-3 mt-6">SDK Hook</h2>

                  <CodeBlock
                    language="tsx"
                    code={`import { useApeIM } from '@ape-im/sdk-react';

function AuthButton() {
  const { 
    connect,        // Connect wallet function
    disconnect,     // Disconnect function
    isConnected,    // Boolean connection state
    isLoading,      // Loading state during auth
    user,           // Current user object or null
    openWidget,     // Programmatically open chat widget
    closeWidget,    // Programmatically close chat widget
  } = useApeIM();

  if (isConnected) {
    return (
      <div>
        <p>Connected as {user.username}</p>
        <button onClick={disconnect}>Disconnect</button>
      </div>
    );
  }

  return (
    <button onClick={connect} disabled={isLoading}>
      {isLoading ? 'Connecting...' : 'Connect Wallet'}
    </button>
  );
}`}
                  />
                </div>
              </RetroWindow>
            )}

            {activeSection === "messaging" && (
              <RetroWindow title="Messages API" showControls={false}>
                <div className={cn("p-6", isDark ? "bg-[#2a2a2a]" : "bg-white")}>
                  <h1 className="text-xl font-bold mb-4">Messages API</h1>
                  <p className="text-sm text-muted-foreground mb-6">
                    Send and receive messages with rich formatting, reactions, and read receipts.
                  </p>

                  <h2 className="text-lg font-bold mb-3">Get Messages</h2>

                  <CodeBlock
                    language="bash"
                    code={`GET /api/conversations/:conversationId/messages?limit=50
Header: X-Session-Token: YOUR_SESSION_TOKEN

Response:
[
  {
    "id": "msg-uuid",
    "conversationId": "conv-uuid",
    "senderId": "user-uuid",
    "content": "Hello!",
    "formatting": { "bold": false, "italic": false },
    "createdAt": "2024-01-15T10:30:00Z",
    "isRead": true,
    "sender": { "id": "uuid", "username": "CryptoApe" }
  }
]`}
                  />

                  <h2 className="text-lg font-bold mb-3 mt-6">Send Message (REST)</h2>

                  <CodeBlock
                    language="bash"
                    code={`POST /api/conversations/:conversationId/messages
Header: X-Session-Token: YOUR_SESSION_TOKEN

Request:
{
  "content": "Hello, world!",
  "formatting": {
    "bold": false,
    "italic": true,
    "underline": false,
    "color": "#1D3FE7"
  }
}

Response: Message object with sender`}
                  />

                  <h2 className="text-lg font-bold mb-3 mt-6">Mark Messages as Read</h2>
                  <p className="text-sm text-muted-foreground mb-4">
                    Mark all messages in a conversation as read. Respects user's read receipt privacy setting.
                  </p>

                  <CodeBlock
                    language="bash"
                    code={`POST /api/conversations/:conversationId/read
Header: X-Session-Token: YOUR_SESSION_TOKEN

Response:
{
  "markedRead": 5,
  "readReceiptsEnabled": true
}`}
                  />

                  <h2 className="text-lg font-bold mb-3 mt-6">Add Reaction</h2>

                  <CodeBlock
                    language="bash"
                    code={`POST /api/messages/:messageId/reactions
Header: X-Session-Token: YOUR_SESSION_TOKEN

Request:
{ "emoji": "fire" }

Response: Reaction object`}
                  />

                  <h2 className="text-lg font-bold mb-3 mt-6">Search GIFs</h2>
                  <p className="text-sm text-muted-foreground mb-4">
                    Search for GIFs to embed in messages (via GIPHY):
                  </p>

                  <CodeBlock
                    language="bash"
                    code={`GET /api/gifs/search?q=celebrate
Header: X-Session-Token: YOUR_SESSION_TOKEN

Response:
[
  {
    "id": "gif123",
    "url": "https://giphy.com/...",
    "preview": "https://giphy.com/..."
  }
]`}
                  />
                </div>
              </RetroWindow>
            )}

            {activeSection === "websocket" && (
              <RetroWindow title="WebSocket Events" showControls={false}>
                <div className={cn("p-6", isDark ? "bg-[#2a2a2a]" : "bg-white")}>
                  <h1 className="text-xl font-bold mb-4">WebSocket Events</h1>
                  <p className="text-sm text-muted-foreground mb-6">
                    Real-time messaging via WebSocket connection at <code>/ws</code>.
                  </p>

                  <h2 className="text-lg font-bold mb-3">Connect & Authenticate</h2>

                  <CodeBlock
                    language="javascript"
                    code={`const ws = new WebSocket('wss://your-domain/ws');

ws.onopen = () => {
  // Authenticate with session token
  ws.send(JSON.stringify({
    type: 'auth',
    sessionToken: 'YOUR_SESSION_TOKEN'
  }));
};

ws.onmessage = (event) => {
  const data = JSON.parse(event.data);
  
  if (data.type === 'auth_success') {
    console.log('Authenticated as:', data.userId);
  }
};`}
                  />

                  <h2 className="text-lg font-bold mb-3 mt-6">Send Message via WebSocket</h2>

                  <CodeBlock
                    language="javascript"
                    code={`ws.send(JSON.stringify({
  type: 'message',
  conversationId: 'conv-uuid',
  content: 'Hello in real-time!',
  formatting: { bold: false, italic: false }
}));`}
                  />

                  <h2 className="text-lg font-bold mb-3 mt-6">Event Types</h2>
                  <div className="space-y-3">
                    <div className={cn("p-3 border rounded-none", isDark ? "border-[#404040] bg-[#1a1a1a]" : "border-[#c0c0c0] bg-[#f5f5f5]")}>
                      <code className="text-xs font-mono font-bold">auth_success</code>
                      <p className="text-xs text-muted-foreground mt-1">Authentication confirmed</p>
                    </div>
                    <div className={cn("p-3 border rounded-none", isDark ? "border-[#404040] bg-[#1a1a1a]" : "border-[#c0c0c0] bg-[#f5f5f5]")}>
                      <code className="text-xs font-mono font-bold">message</code>
                      <p className="text-xs text-muted-foreground mt-1">New message received in a conversation</p>
                    </div>
                    <div className={cn("p-3 border rounded-none", isDark ? "border-[#404040] bg-[#1a1a1a]" : "border-[#c0c0c0] bg-[#f5f5f5]")}>
                      <code className="text-xs font-mono font-bold">typing</code>
                      <p className="text-xs text-muted-foreground mt-1">User is typing in a conversation</p>
                    </div>
                    <div className={cn("p-3 border rounded-none", isDark ? "border-[#404040] bg-[#1a1a1a]" : "border-[#c0c0c0] bg-[#f5f5f5]")}>
                      <code className="text-xs font-mono font-bold">read_receipt</code>
                      <p className="text-xs text-muted-foreground mt-1">Messages marked as read by a user</p>
                    </div>
                    <div className={cn("p-3 border rounded-none", isDark ? "border-[#404040] bg-[#1a1a1a]" : "border-[#c0c0c0] bg-[#f5f5f5]")}>
                      <code className="text-xs font-mono font-bold">reaction</code>
                      <p className="text-xs text-muted-foreground mt-1">Reaction added to a message</p>
                    </div>
                  </div>

                  <h2 className="text-lg font-bold mb-3 mt-6">Typing Indicator</h2>

                  <CodeBlock
                    language="javascript"
                    code={`// Send typing indicator
ws.send(JSON.stringify({
  type: 'typing',
  conversationId: 'conv-uuid'
}));

// Receive typing indicator
ws.onmessage = (event) => {
  const data = JSON.parse(event.data);
  if (data.type === 'typing') {
    console.log(data.data.userId, 'is typing...');
  }
};`}
                  />
                </div>
              </RetroWindow>
            )}

            {activeSection === "users" && (
              <RetroWindow title="Users API" showControls={false}>
                <div className={cn("p-6", isDark ? "bg-[#2a2a2a]" : "bg-white")}>
                  <h1 className="text-xl font-bold mb-4">Users API</h1>
                  <p className="text-sm text-muted-foreground mb-6">
                    Manage user profiles, NFT verification, and online status.
                  </p>

                  <h2 className="text-lg font-bold mb-3">Get Current User</h2>

                  <CodeBlock
                    language="bash"
                    code={`GET /api/users/me
Header: X-Session-Token: YOUR_SESSION_TOKEN

Response:
{
  "id": "uuid",
  "username": "CryptoApe",
  "walletAddress": "0x...",
  "status": "online",
  "profilePicture": "https://...",
  "awayMessage": "brb getting bananas",
  "isProfileComplete": true,
  "readReceiptsEnabled": true,
  "twitterHandle": "cryptoape",
  "discordHandle": "cryptoape#1234"
}`}
                  />

                  <h2 className="text-lg font-bold mb-3 mt-6">Get User by ID</h2>

                  <CodeBlock
                    language="bash"
                    code={`GET /api/users/:userId

Response:
{
  "id": "uuid",
  "username": "CryptoApe",
  "walletAddress": "0x...",
  "status": "online",
  "profilePicture": "https://..."
}`}
                  />

                  <h2 className="text-lg font-bold mb-3 mt-6">Update Profile</h2>

                  <CodeBlock
                    language="bash"
                    code={`PATCH /api/users/:userId
Header: X-Session-Token: YOUR_SESSION_TOKEN

Request:
{
  "username": "NewUsername",
  "awayMessage": "Gone fishing",
  "status": "away",
  "readReceiptsEnabled": false,
  "twitterHandle": "myhandle",
  "discordHandle": "myhandle#0000"
}

Response: Updated user object`}
                  />

                  <h2 className="text-lg font-bold mb-3 mt-6">Search Users</h2>

                  <CodeBlock
                    language="bash"
                    code={`GET /api/users/search?q=crypto

Response:
[
  { "id": "uuid", "username": "CryptoApe", "status": "online" },
  { "id": "uuid2", "username": "CryptoKing", "status": "away" }
]`}
                  />

                  <h2 className="text-lg font-bold mb-3 mt-6">Fetch NFTs for Profile Picture</h2>
                  <p className="text-sm text-muted-foreground mb-4">
                    Retrieve NFTs owned by a wallet (via Alchemy on ApeChain):
                  </p>

                  <CodeBlock
                    language="bash"
                    code={`GET /api/nfts/:walletAddress
Header: X-Session-Token: YOUR_SESSION_TOKEN

Response:
[
  {
    "contractAddress": "0x...",
    "tokenId": "123",
    "name": "Bored Ape #123",
    "image": "https://...",
    "collection": "Bored Ape Yacht Club"
  }
]`}
                  />
                </div>
              </RetroWindow>
            )}

            {activeSection === "friends" && (
              <RetroWindow title="Friends API" showControls={false}>
                <div className={cn("p-6", isDark ? "bg-[#2a2a2a]" : "bg-white")}>
                  <h1 className="text-xl font-bold mb-4">Friends API</h1>
                  <p className="text-sm text-muted-foreground mb-6">
                    Manage buddy list, friend requests, and categories.
                  </p>

                  <h2 className="text-lg font-bold mb-3">Get Friends List</h2>

                  <CodeBlock
                    language="bash"
                    code={`GET /api/friends
Header: X-Session-Token: YOUR_SESSION_TOKEN

Response:
[
  {
    "id": "friendship-uuid",
    "userId": "your-uuid",
    "friendId": "friend-uuid",
    "status": "accepted",
    "category": "Online",
    "friend": {
      "id": "friend-uuid",
      "username": "CryptoFren",
      "status": "online",
      "profilePicture": "https://..."
    }
  }
]`}
                  />

                  <h2 className="text-lg font-bold mb-3 mt-6">Get Pending Requests</h2>

                  <CodeBlock
                    language="bash"
                    code={`GET /api/friends/pending
Header: X-Session-Token: YOUR_SESSION_TOKEN

Response:
[
  {
    "id": "request-uuid",
    "requester": {
      "id": "uuid",
      "username": "NewFren",
      "profilePicture": "https://..."
    }
  }
]`}
                  />

                  <h2 className="text-lg font-bold mb-3 mt-6">Send Friend Request</h2>

                  <CodeBlock
                    language="bash"
                    code={`POST /api/friends
Header: X-Session-Token: YOUR_SESSION_TOKEN

Request:
{ "friendId": "user-uuid" }

Response: Friend request object`}
                  />

                  <h2 className="text-lg font-bold mb-3 mt-6">Accept Friend Request</h2>

                  <CodeBlock
                    language="bash"
                    code={`POST /api/friends/:friendId/accept
Header: X-Session-Token: YOUR_SESSION_TOKEN

Response: Updated friendship object`}
                  />

                  <h2 className="text-lg font-bold mb-3 mt-6">Remove Friend</h2>

                  <CodeBlock
                    language="bash"
                    code={`DELETE /api/friends/:friendId
Header: X-Session-Token: YOUR_SESSION_TOKEN

Response: { "success": true }`}
                  />
                </div>
              </RetroWindow>
            )}

            {activeSection === "conversations" && (
              <RetroWindow title="Conversations API" showControls={false}>
                <div className={cn("p-6", isDark ? "bg-[#2a2a2a]" : "bg-white")}>
                  <h1 className="text-xl font-bold mb-4">Conversations API</h1>
                  <p className="text-sm text-muted-foreground mb-6">
                    Create and manage 1-on-1 and group conversations.
                  </p>

                  <h2 className="text-lg font-bold mb-3">Get All Conversations</h2>

                  <CodeBlock
                    language="bash"
                    code={`GET /api/conversations
Header: X-Session-Token: YOUR_SESSION_TOKEN

Response:
[
  {
    "id": "conv-uuid",
    "isGroup": false,
    "name": null,
    "createdBy": "user-uuid",
    "participants": [
      { "userId": "uuid1", "username": "You" },
      { "userId": "uuid2", "username": "Friend" }
    ]
  }
]`}
                  />

                  <h2 className="text-lg font-bold mb-3 mt-6">Create 1-on-1 Conversation</h2>

                  <CodeBlock
                    language="bash"
                    code={`POST /api/conversations
Header: X-Session-Token: YOUR_SESSION_TOKEN

Request:
{
  "participantIds": ["friend-uuid"]
}

Response: Conversation object with participants`}
                  />

                  <h2 className="text-lg font-bold mb-3 mt-6">Create Group Chat</h2>

                  <CodeBlock
                    language="bash"
                    code={`POST /api/conversations
Header: X-Session-Token: YOUR_SESSION_TOKEN

Request:
{
  "participantIds": ["uuid1", "uuid2", "uuid3"],
  "isGroup": true,
  "name": "Ape Gang"
}

Response: Group conversation object`}
                  />

                  <h2 className="text-lg font-bold mb-3 mt-6">Get Conversation Details</h2>

                  <CodeBlock
                    language="bash"
                    code={`GET /api/conversations/:conversationId
Header: X-Session-Token: YOUR_SESSION_TOKEN

Response: Conversation object with participants`}
                  />
                </div>
              </RetroWindow>
            )}

            {activeSection === "token-gated" && (
              <RetroWindow title="Token-Gated Chats" showControls={false}>
                <div className={cn("p-6", isDark ? "bg-[#2a2a2a]" : "bg-white")}>
                  <h1 className="text-xl font-bold mb-4">Token-Gated Chats</h1>
                  <p className="text-sm text-muted-foreground mb-6">
                    Create exclusive group chats that require ownership of specific tokens (ERC20, ERC721, or ERC1155) on ApeChain.
                  </p>

                  <h2 className="text-lg font-bold mb-3">Create Token-Gated Chat</h2>

                  <CodeBlock
                    language="bash"
                    code={`POST /api/conversations/token-gated
Header: X-Session-Token: YOUR_SESSION_TOKEN

Request:
{
  "name": "Holder's Lounge",
  "tokenAddress": "0x...",
  "tokenStandard": "erc20", // erc20, erc721, or erc1155
  "tokenId": "1", // required for erc1155
  "minBalance": "1000000000000000000" // in wei for erc20
}

Response:
{
  "id": "conv-uuid",
  "name": "Holder's Lounge",
  "inviteLink": "/invite/abc123",
  "tokenAddress": "0x...",
  "tokenStandard": "erc20",
  "minBalance": "1000000000000000000"
}`}
                  />

                  <h2 className="text-lg font-bold mb-3 mt-6">Get Invite Details</h2>

                  <CodeBlock
                    language="bash"
                    code={`GET /api/invite/:code

Response:
{
  "conversationId": "conv-uuid",
  "name": "Holder's Lounge",
  "tokenAddress": "0x...",
  "tokenStandard": "erc20",
  "tokenName": "ApeCoin",
  "tokenSymbol": "APE",
  "minBalance": "1000000000000000000",
  "memberCount": 15
}`}
                  />

                  <h2 className="text-lg font-bold mb-3 mt-6">Join Token-Gated Chat</h2>
                  <p className="text-sm text-muted-foreground mb-4">
                    User's token balance is verified on-chain before joining:
                  </p>

                  <CodeBlock
                    language="bash"
                    code={`POST /api/invite/:code/join
Header: X-Session-Token: YOUR_SESSION_TOKEN

Response:
{
  "success": true,
  "conversationId": "conv-uuid"
}

// If token requirement not met:
{
  "error": "Insufficient token balance"
}`}
                  />

                  <h2 className="text-lg font-bold mb-3 mt-6">Access Revocation</h2>
                  <p className="text-sm text-muted-foreground mb-4">
                    Token ownership is validated periodically. When a user no longer holds the required tokens,
                    they receive a WebSocket event and are removed from the chat:
                  </p>

                  <CodeBlock
                    language="javascript"
                    code={`// WebSocket event when access is revoked
{
  "type": "membership_revoked",
  "conversationId": "conv-uuid",
  "reason": "Token requirement no longer met",
  "tokenName": "ApeCoin"
}`}
                  />
                </div>
              </RetroWindow>
            )}

            {activeSection === "polls" && (
              <RetroWindow title="Polls API" showControls={false}>
                <div className={cn("p-6", isDark ? "bg-[#2a2a2a]" : "bg-white")}>
                  <h1 className="text-xl font-bold mb-4">Polls API</h1>
                  <p className="text-sm text-muted-foreground mb-6">
                    Create interactive polls within chat conversations for group decisions and feedback.
                  </p>

                  <h2 className="text-lg font-bold mb-3">Create Poll</h2>

                  <CodeBlock
                    language="bash"
                    code={`POST /api/polls
Header: X-Session-Token: YOUR_SESSION_TOKEN

Request:
{
  "conversationId": "conv-uuid",
  "question": "Where should we meet?",
  "options": ["Coffee Shop", "Park", "Online"],
  "allowMultiple": false
}

Response:
{
  "messageId": "msg-uuid",
  "pollId": "poll-uuid"
}`}
                  />

                  <h2 className="text-lg font-bold mb-3 mt-6">Get Poll</h2>

                  <CodeBlock
                    language="bash"
                    code={`GET /api/messages/:messageId/poll
Header: X-Session-Token: YOUR_SESSION_TOKEN

Response:
{
  "id": "poll-uuid",
  "question": "Where should we meet?",
  "allowMultiple": false,
  "options": [
    { "id": "opt1", "label": "Coffee Shop", "votes": 5, "votedByMe": true },
    { "id": "opt2", "label": "Park", "votes": 3, "votedByMe": false },
    { "id": "opt3", "label": "Online", "votes": 2, "votedByMe": false }
  ],
  "totalVotes": 10
}`}
                  />

                  <h2 className="text-lg font-bold mb-3 mt-6">Vote on Poll</h2>

                  <CodeBlock
                    language="bash"
                    code={`POST /api/polls/:optionId/vote
Header: X-Session-Token: YOUR_SESSION_TOKEN

Response: { "success": true }

// Remove vote:
DELETE /api/polls/:optionId/vote
Header: X-Session-Token: YOUR_SESSION_TOKEN`}
                  />
                </div>
              </RetroWindow>
            )}

            {activeSection === "voice-messages" && (
              <RetroWindow title="Voice Messages" showControls={false}>
                <div className={cn("p-6", isDark ? "bg-[#2a2a2a]" : "bg-white")}>
                  <h1 className="text-xl font-bold mb-4">Voice Messages</h1>
                  <p className="text-sm text-muted-foreground mb-6">
                    Record and send voice messages with waveform visualization stored in object storage.
                  </p>

                  <h2 className="text-lg font-bold mb-3">Request Upload URL</h2>
                  <p className="text-sm text-muted-foreground mb-4">
                    Get a signed URL for uploading voice audio:
                  </p>

                  <CodeBlock
                    language="bash"
                    code={`POST /api/voice-messages/request-url
Header: X-Session-Token: YOUR_SESSION_TOKEN

Request:
{
  "conversationId": "conv-uuid",
  "duration": 15.5, // in seconds
  "mimeType": "audio/webm"
}

Response:
{
  "uploadUrl": "https://storage.../signed-url",
  "objectKey": "voice/conv-uuid/msg-uuid.webm"
}`}
                  />

                  <h2 className="text-lg font-bold mb-3 mt-6">Create Voice Message</h2>
                  <p className="text-sm text-muted-foreground mb-4">
                    After uploading audio, create the message:
                  </p>

                  <CodeBlock
                    language="bash"
                    code={`POST /api/voice-messages
Header: X-Session-Token: YOUR_SESSION_TOKEN

Request:
{
  "conversationId": "conv-uuid",
  "objectKey": "voice/conv-uuid/msg-uuid.webm",
  "duration": 15.5,
  "waveform": [0.1, 0.3, 0.8, 0.5, ...] // normalized amplitudes
}

Response: Message object with voiceUrl`}
                  />
                </div>
              </RetroWindow>
            )}

            {activeSection === "scheduled" && (
              <RetroWindow title="Scheduled Messages" showControls={false}>
                <div className={cn("p-6", isDark ? "bg-[#2a2a2a]" : "bg-white")}>
                  <h1 className="text-xl font-bold mb-4">Scheduled Messages</h1>
                  <p className="text-sm text-muted-foreground mb-6">
                    Schedule messages to be sent at a specific time in the future.
                  </p>

                  <h2 className="text-lg font-bold mb-3">Schedule a Message</h2>

                  <CodeBlock
                    language="bash"
                    code={`POST /api/scheduled
Header: X-Session-Token: YOUR_SESSION_TOKEN

Request:
{
  "conversationId": "conv-uuid",
  "content": "Happy Birthday!",
  "scheduledAt": "2024-01-20T09:00:00Z",
  "formatting": { "bold": true }
}

Response:
{
  "id": "sched-uuid",
  "content": "Happy Birthday!",
  "scheduledAt": "2024-01-20T09:00:00Z",
  "status": "pending"
}`}
                  />

                  <h2 className="text-lg font-bold mb-3 mt-6">Get Scheduled Messages</h2>

                  <CodeBlock
                    language="bash"
                    code={`GET /api/scheduled
Header: X-Session-Token: YOUR_SESSION_TOKEN

Response:
[
  {
    "id": "sched-uuid",
    "conversationId": "conv-uuid",
    "content": "Happy Birthday!",
    "scheduledAt": "2024-01-20T09:00:00Z",
    "status": "pending"
  }
]`}
                  />

                  <h2 className="text-lg font-bold mb-3 mt-6">Cancel Scheduled Message</h2>

                  <CodeBlock
                    language="bash"
                    code={`DELETE /api/scheduled/:id
Header: X-Session-Token: YOUR_SESSION_TOKEN

Response: { "success": true }`}
                  />
                </div>
              </RetroWindow>
            )}

            {activeSection === "preferences" && (
              <RetroWindow title="User Preferences" showControls={false}>
                <div className={cn("p-6", isDark ? "bg-[#2a2a2a]" : "bg-white")}>
                  <h1 className="text-xl font-bold mb-4">User Preferences</h1>
                  <p className="text-sm text-muted-foreground mb-6">
                    Customize chat appearance with themes, bubble colors, and notification sounds.
                  </p>

                  <h2 className="text-lg font-bold mb-3">Get Preferences</h2>

                  <CodeBlock
                    language="bash"
                    code={`GET /api/preferences
Header: X-Session-Token: YOUR_SESSION_TOKEN

Response:
{
  "userId": "user-uuid",
  "theme": "aim-classic",
  "bubbleColor": "#1D3FE7",
  "soundEnabled": true,
  "notificationSound": "aim-classic"
}`}
                  />

                  <h2 className="text-lg font-bold mb-3 mt-6">Update Preferences</h2>

                  <CodeBlock
                    language="bash"
                    code={`PATCH /api/preferences
Header: X-Session-Token: YOUR_SESSION_TOKEN

Request:
{
  "theme": "dark-mode",
  "bubbleColor": "#FF5722",
  "soundEnabled": true,
  "notificationSound": "gentle-chime"
}

Response: Updated preferences object`}
                  />

                  <h2 className="text-lg font-bold mb-3 mt-6">Conversation-Specific Preferences</h2>
                  <p className="text-sm text-muted-foreground mb-4">
                    Override global settings for specific conversations:
                  </p>

                  <CodeBlock
                    language="bash"
                    code={`GET /api/conversations/:id/preferences
PATCH /api/conversations/:id/preferences

Request:
{
  "customTheme": "ocean-blue",
  "customBubbleColor": "#00BCD4",
  "notificationSound": "bubble-pop",
  "muted": false
}`}
                  />

                  <h2 className="text-lg font-bold mb-3 mt-6">Available Themes</h2>
                  <ul className="text-sm text-muted-foreground space-y-2 list-disc list-inside">
                    <li><code>aim-classic</code> - Classic AIM blue</li>
                    <li><code>dark-mode</code> - Dark theme</li>
                    <li><code>ocean-blue</code> - Ocean blues</li>
                    <li><code>forest-green</code> - Forest greens</li>
                    <li><code>sunset-orange</code> - Warm sunset tones</li>
                  </ul>

                  <h2 className="text-lg font-bold mb-3 mt-6">Notification Sounds</h2>
                  <ul className="text-sm text-muted-foreground space-y-2 list-disc list-inside">
                    <li><code>aim-classic</code> - Classic AIM door sound</li>
                    <li><code>gentle-chime</code> - Soft chime</li>
                    <li><code>bubble-pop</code> - Bubble pop</li>
                    <li><code>digital-blip</code> - Digital notification</li>
                    <li><code>none</code> - Silent</li>
                  </ul>
                </div>
              </RetroWindow>
            )}

            {activeSection === "tipping" && (
              <RetroWindow title="Crypto Tipping" showControls={false}>
                <div className={cn("p-6", isDark ? "bg-[#2a2a2a]" : "bg-white")}>
                  <h1 className="text-xl font-bold mb-4">Crypto Tipping</h1>
                  <p className="text-sm text-muted-foreground mb-6">
                    Enable users to send APE crypto tips directly within chat conversations on ApeChain.
                  </p>

                  <h2 className="text-lg font-bold mb-3">Record a Tip</h2>
                  <p className="text-sm text-muted-foreground mb-4">
                    After sending a transaction on-chain, record the tip in the system:
                  </p>

                  <CodeBlock
                    language="bash"
                    code={`POST /api/tips
Header: X-Session-Token: YOUR_SESSION_TOKEN

Request:
{
  "recipientId": "user-uuid",
  "amount": "0.1",
  "transactionHash": "0x...",
  "conversationId": "conv-uuid" // optional
}

Response:
{
  "id": "tip-uuid",
  "senderId": "your-uuid",
  "recipientId": "user-uuid",
  "amount": "0.1",
  "transactionHash": "0x...",
  "status": "pending",
  "createdAt": "2024-01-15T10:30:00Z"
}`}
                  />

                  <h2 className="text-lg font-bold mb-3 mt-6">Tip Status Values</h2>
                  <ul className="text-sm text-muted-foreground space-y-2 list-disc list-inside">
                    <li><code>pending</code> - Transaction submitted, awaiting confirmation</li>
                    <li><code>confirmed</code> - Transaction confirmed on ApeChain</li>
                    <li><code>failed</code> - Transaction failed</li>
                  </ul>

                  <h2 className="text-lg font-bold mb-3 mt-6">SDK Hook</h2>

                  <CodeBlock
                    language="tsx"
                    code={`import { useTipping } from '@ape-im/sdk-react';

function TipButton({ recipientId, conversationId }) {
  const { sendTip, isPending } = useTipping();

  const handleTip = async () => {
    await sendTip({
      recipientId,
      amount: "0.1", // in APE
      conversationId // optional - shows tip in chat
    });
  };

  return (
    <button onClick={handleTip} disabled={isPending}>
      {isPending ? 'Sending...' : 'Send 0.1 APE'}
    </button>
  );
}`}
                  />

                  <h2 className="text-lg font-bold mb-3 mt-6">Supported Tokens</h2>
                  <ul className="text-sm text-muted-foreground space-y-2 list-disc list-inside">
                    <li>APE (Native token on ApeChain)</li>
                  </ul>
                </div>
              </RetroWindow>
            )}

            {activeSection === "webhooks" && (
              <RetroWindow title="Webhooks" showControls={false}>
                <div className={cn("p-6", isDark ? "bg-[#2a2a2a]" : "bg-white")}>
                  <h1 className="text-xl font-bold mb-4">Webhooks</h1>
                  <p className="text-sm text-muted-foreground mb-6">
                    Receive real-time notifications for messaging events in your backend.
                  </p>

                  <h2 className="text-lg font-bold mb-3">Webhook Events</h2>
                  <ul className="text-sm text-muted-foreground space-y-2 list-disc list-inside mb-6">
                    <li><code>message.created</code> - New message sent</li>
                    <li><code>message.reaction</code> - Reaction added to message</li>
                    <li><code>message.read</code> - Messages marked as read</li>
                    <li><code>message.voice</code> - Voice message sent</li>
                    <li><code>message.scheduled</code> - Scheduled message delivered</li>
                    <li><code>poll.created</code> - New poll created</li>
                    <li><code>poll.voted</code> - Vote cast on poll</li>
                    <li><code>tip.created</code> - Crypto tip initiated</li>
                    <li><code>tip.confirmed</code> - Crypto tip confirmed on-chain</li>
                    <li><code>user.status_changed</code> - User online status changed</li>
                    <li><code>user.profile_updated</code> - User profile updated</li>
                    <li><code>friend.request</code> - Friend request received</li>
                    <li><code>friend.accepted</code> - Friend request accepted</li>
                    <li><code>conversation.created</code> - New conversation created</li>
                    <li><code>conversation.token_gated</code> - Token-gated chat created</li>
                    <li><code>membership.revoked</code> - User removed from token-gated chat</li>
                  </ul>

                  <h2 className="text-lg font-bold mb-3">Webhook Payload</h2>

                  <CodeBlock
                    language="json"
                    code={`{
  "event": "message.created",
  "timestamp": "2024-01-15T10:30:00Z",
  "data": {
    "messageId": "msg-uuid",
    "conversationId": "conv-uuid",
    "senderId": "user-uuid",
    "content": "Hello!",
    "formatting": { "bold": false, "italic": false },
    "createdAt": "2024-01-15T10:30:00Z"
  }
}`}
                  />

                  <h2 className="text-lg font-bold mb-3 mt-6">Tip Webhook Example</h2>

                  <CodeBlock
                    language="json"
                    code={`{
  "event": "tip.confirmed",
  "timestamp": "2024-01-15T10:31:00Z",
  "data": {
    "tipId": "tip-uuid",
    "senderId": "user-uuid",
    "recipientId": "recipient-uuid",
    "amount": "0.1",
    "transactionHash": "0x...",
    "status": "confirmed"
  }
}`}
                  />
                </div>
              </RetroWindow>
            )}

            {activeSection === "sdk" && (
              <RetroWindow title="SDK Reference" showControls={false}>
                <div className={cn("p-6", isDark ? "bg-[#2a2a2a]" : "bg-white")}>
                  <h1 className="text-xl font-bold mb-4">SDK Reference</h1>
                  <p className="text-sm text-muted-foreground mb-6">
                    Complete reference for all SDK hooks and components.
                  </p>

                  <h2 className="text-lg font-bold mb-3">Core Hooks</h2>
                  <div className="space-y-4">
                    <div className={cn(
                      "p-3 border rounded-none",
                      isDark ? "border-[#404040] bg-[#1a1a1a]" : "border-[#c0c0c0] bg-[#f5f5f5]"
                    )}>
                      <code className="text-xs font-mono font-bold">useApeIM()</code>
                      <p className="text-xs text-muted-foreground mt-1">
                        Main hook for authentication and widget control. Returns: user, isConnected, isLoading, connect, disconnect, openWidget, closeWidget, sessionToken
                      </p>
                    </div>
                    <div className={cn(
                      "p-3 border rounded-none",
                      isDark ? "border-[#404040] bg-[#1a1a1a]" : "border-[#c0c0c0] bg-[#f5f5f5]"
                    )}>
                      <code className="text-xs font-mono font-bold">useConversations()</code>
                      <p className="text-xs text-muted-foreground mt-1">
                        Hook for listing and creating conversations. Returns: conversations, isLoading, error, startConversation, createGroup, refetch
                      </p>
                    </div>
                    <div className={cn(
                      "p-3 border rounded-none",
                      isDark ? "border-[#404040] bg-[#1a1a1a]" : "border-[#c0c0c0] bg-[#f5f5f5]"
                    )}>
                      <code className="text-xs font-mono font-bold">useChat(conversationId)</code>
                      <p className="text-xs text-muted-foreground mt-1">
                        Hook for real-time messaging. Returns: messages, sendMessage, sendReaction, isTyping, participants, markAsRead
                      </p>
                    </div>
                    <div className={cn(
                      "p-3 border rounded-none",
                      isDark ? "border-[#404040] bg-[#1a1a1a]" : "border-[#c0c0c0] bg-[#f5f5f5]"
                    )}>
                      <code className="text-xs font-mono font-bold">useFriends()</code>
                      <p className="text-xs text-muted-foreground mt-1">
                        Hook for buddy list management. Returns: friends, pendingRequests, addFriend, acceptFriend, removeFriend
                      </p>
                    </div>
                    <div className={cn(
                      "p-3 border rounded-none",
                      isDark ? "border-[#404040] bg-[#1a1a1a]" : "border-[#c0c0c0] bg-[#f5f5f5]"
                    )}>
                      <code className="text-xs font-mono font-bold">useTipping()</code>
                      <p className="text-xs text-muted-foreground mt-1">
                        Hook for sending APE crypto tips. Returns: sendTip, isPending
                      </p>
                    </div>
                    <div className={cn(
                      "p-3 border rounded-none",
                      isDark ? "border-[#404040] bg-[#1a1a1a]" : "border-[#c0c0c0] bg-[#f5f5f5]"
                    )}>
                      <code className="text-xs font-mono font-bold">useWebSocket()</code>
                      <p className="text-xs text-muted-foreground mt-1">
                        Hook for real-time WebSocket events. Returns: isConnected, sendTyping, onMessage
                      </p>
                    </div>
                    <div className={cn(
                      "p-3 border rounded-none",
                      isDark ? "border-[#404040] bg-[#1a1a1a]" : "border-[#c0c0c0] bg-[#f5f5f5]"
                    )}>
                      <code className="text-xs font-mono font-bold">useUserSearch(query)</code>
                      <p className="text-xs text-muted-foreground mt-1">
                        Hook for searching users. Returns: users, isLoading
                      </p>
                    </div>
                    <div className={cn(
                      "p-3 border rounded-none",
                      isDark ? "border-[#404040] bg-[#1a1a1a]" : "border-[#c0c0c0] bg-[#f5f5f5]"
                    )}>
                      <code className="text-xs font-mono font-bold">useNFTs(walletAddress)</code>
                      <p className="text-xs text-muted-foreground mt-1">
                        Hook for fetching NFTs for profile pictures. Returns: nfts, isLoading
                      </p>
                    </div>
                    <div className={cn(
                      "p-3 border rounded-none",
                      isDark ? "border-[#404040] bg-[#1a1a1a]" : "border-[#c0c0c0] bg-[#f5f5f5]"
                    )}>
                      <code className="text-xs font-mono font-bold">usePolls(conversationId)</code>
                      <p className="text-xs text-muted-foreground mt-1">
                        Hook for creating polls and voting. Returns: createPoll, vote, removeVote
                      </p>
                    </div>
                    <div className={cn(
                      "p-3 border rounded-none",
                      isDark ? "border-[#404040] bg-[#1a1a1a]" : "border-[#c0c0c0] bg-[#f5f5f5]"
                    )}>
                      <code className="text-xs font-mono font-bold">useVoiceMessages()</code>
                      <p className="text-xs text-muted-foreground mt-1">
                        Hook for recording and sending voice messages. Returns: startRecording, stopRecording, isRecording, sendVoice
                      </p>
                    </div>
                    <div className={cn(
                      "p-3 border rounded-none",
                      isDark ? "border-[#404040] bg-[#1a1a1a]" : "border-[#c0c0c0] bg-[#f5f5f5]"
                    )}>
                      <code className="text-xs font-mono font-bold">useScheduledMessages()</code>
                      <p className="text-xs text-muted-foreground mt-1">
                        Hook for scheduling future messages. Returns: scheduled, scheduleMessage, cancelScheduled
                      </p>
                    </div>
                    <div className={cn(
                      "p-3 border rounded-none",
                      isDark ? "border-[#404040] bg-[#1a1a1a]" : "border-[#c0c0c0] bg-[#f5f5f5]"
                    )}>
                      <code className="text-xs font-mono font-bold">usePreferences()</code>
                      <p className="text-xs text-muted-foreground mt-1">
                        Hook for user preferences and themes. Returns: preferences, updatePreferences
                      </p>
                    </div>
                    <div className={cn(
                      "p-3 border rounded-none",
                      isDark ? "border-[#404040] bg-[#1a1a1a]" : "border-[#c0c0c0] bg-[#f5f5f5]"
                    )}>
                      <code className="text-xs font-mono font-bold">useTokenGatedChat()</code>
                      <p className="text-xs text-muted-foreground mt-1">
                        Hook for creating and joining token-gated chats. Returns: createTokenGatedChat, joinWithCode, verifyOwnership
                      </p>
                    </div>
                    <div className={cn(
                      "p-3 border rounded-none",
                      isDark ? "border-[#404040] bg-[#1a1a1a]" : "border-[#c0c0c0] bg-[#f5f5f5]"
                    )}>
                      <code className="text-xs font-mono font-bold">useEphemeralMessages()</code>
                      <p className="text-xs text-muted-foreground mt-1">
                        Hook for sending disappearing messages. Returns: sendEphemeral, setExpiry, remainingTime
                      </p>
                    </div>
                  </div>

                  <h2 className="text-lg font-bold mb-3 mt-6">Components</h2>
                  <div className="space-y-4">
                    <div className={cn(
                      "p-3 border rounded-none",
                      isDark ? "border-[#404040] bg-[#1a1a1a]" : "border-[#c0c0c0] bg-[#f5f5f5]"
                    )}>
                      <code className="text-xs font-mono font-bold">&lt;ApeIMProvider&gt;</code>
                      <p className="text-xs text-muted-foreground mt-1">
                        Context provider for the SDK. Props: apiUrl (required), theme, onConnect, onDisconnect
                      </p>
                    </div>
                    <div className={cn(
                      "p-3 border rounded-none",
                      isDark ? "border-[#404040] bg-[#1a1a1a]" : "border-[#c0c0c0] bg-[#f5f5f5]"
                    )}>
                      <code className="text-xs font-mono font-bold">&lt;ChatWidget&gt;</code>
                      <p className="text-xs text-muted-foreground mt-1">
                        Floating chat bubble widget. Props: position, offset, defaultOpen, bubbleSize, zIndex
                      </p>
                    </div>
                    <div className={cn(
                      "p-3 border rounded-none",
                      isDark ? "border-[#404040] bg-[#1a1a1a]" : "border-[#c0c0c0] bg-[#f5f5f5]"
                    )}>
                      <code className="text-xs font-mono font-bold">&lt;BuddyList&gt;</code>
                      <p className="text-xs text-muted-foreground mt-1">
                        Friend list with categories. Props: onSelectUser, showCategories
                      </p>
                    </div>
                    <div className={cn(
                      "p-3 border rounded-none",
                      isDark ? "border-[#404040] bg-[#1a1a1a]" : "border-[#c0c0c0] bg-[#f5f5f5]"
                    )}>
                      <code className="text-xs font-mono font-bold">&lt;ChatWindow&gt;</code>
                      <p className="text-xs text-muted-foreground mt-1">
                        Chat interface with formatting toolbar. Props: conversationId, showTipping
                      </p>
                    </div>
                    <div className={cn(
                      "p-3 border rounded-none",
                      isDark ? "border-[#404040] bg-[#1a1a1a]" : "border-[#c0c0c0] bg-[#f5f5f5]"
                    )}>
                      <code className="text-xs font-mono font-bold">&lt;TipButton&gt;</code>
                      <p className="text-xs text-muted-foreground mt-1">
                        Crypto tipping button. Props: recipientId, conversationId
                      </p>
                    </div>
                    <div className={cn(
                      "p-3 border rounded-none",
                      isDark ? "border-[#404040] bg-[#1a1a1a]" : "border-[#c0c0c0] bg-[#f5f5f5]"
                    )}>
                      <code className="text-xs font-mono font-bold">&lt;VoiceRecorder&gt;</code>
                      <p className="text-xs text-muted-foreground mt-1">
                        Voice message recording UI. Props: conversationId, onSend, maxDuration
                      </p>
                    </div>
                    <div className={cn(
                      "p-3 border rounded-none",
                      isDark ? "border-[#404040] bg-[#1a1a1a]" : "border-[#c0c0c0] bg-[#f5f5f5]"
                    )}>
                      <code className="text-xs font-mono font-bold">&lt;PollCreator&gt;</code>
                      <p className="text-xs text-muted-foreground mt-1">
                        Poll creation interface. Props: conversationId, onCreated
                      </p>
                    </div>
                    <div className={cn(
                      "p-3 border rounded-none",
                      isDark ? "border-[#404040] bg-[#1a1a1a]" : "border-[#c0c0c0] bg-[#f5f5f5]"
                    )}>
                      <code className="text-xs font-mono font-bold">&lt;TokenGateModal&gt;</code>
                      <p className="text-xs text-muted-foreground mt-1">
                        Token-gated chat creation. Props: onCreated, supportedTokens
                      </p>
                    </div>
                    <div className={cn(
                      "p-3 border rounded-none",
                      isDark ? "border-[#404040] bg-[#1a1a1a]" : "border-[#c0c0c0] bg-[#f5f5f5]"
                    )}>
                      <code className="text-xs font-mono font-bold">&lt;FeelsSticker&gt;</code>
                      <p className="text-xs text-muted-foreground mt-1">
                        Otherside Feels sticker picker. Props: onSelect, tokenIds
                      </p>
                    </div>
                  </div>
                </div>
              </RetroWindow>
            )}
          </div>
        </main>
      </div>
    </div>
  );
}
