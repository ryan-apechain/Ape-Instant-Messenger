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

import { UserPlus, MessagesSquare, Wifi } from "lucide-react";

const navItems = [
  { id: "getting-started", title: "Getting Started", icon: Book },
  { id: "authentication", title: "Authentication", icon: Key },
  { id: "users", title: "Users API", icon: Users },
  { id: "friends", title: "Friends API", icon: UserPlus },
  { id: "conversations", title: "Conversations", icon: MessagesSquare },
  { id: "messaging", title: "Messages API", icon: MessageCircle },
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
                    code={`npm install @ape-im/sdk-react wagmi viem @tanstack/react-query`}
                  />

                  <h2 className="text-lg font-bold mb-3 mt-6">Basic Setup</h2>
                  <p className="text-sm text-muted-foreground mb-4">
                    Wrap your application with the ApeIMProvider:
                  </p>

                  <CodeBlock
                    language="tsx"
                    code={`import { ApeIMProvider, ChatWidget } from '@ape-im/sdk-react';
import { apeChain } from 'viem/chains';

function App() {
  return (
    <ApeIMProvider 
      chains={[apeChain]}
      apiKey={process.env.APE_IM_API_KEY}
    >
      <YourApp />
      <ChatWidget position="bottom-right" />
    </ApeIMProvider>
  );
}`}
                  />

                  <h2 className="text-lg font-bold mb-3 mt-6">Features</h2>
                  <ul className="text-sm text-muted-foreground space-y-2 list-disc list-inside">
                    <li>Glyph wallet authentication on ApeChain</li>
                    <li>Real-time messaging with WebSocket support</li>
                    <li>1-on-1 and group chat conversations</li>
                    <li>NFT profile picture verification</li>
                    <li>Crypto tipping with APE tokens</li>
                    <li>Rich text formatting (bold, italic, colors)</li>
                    <li>Emoji reactions and GIF support</li>
                    <li>Read receipts with privacy toggle</li>
                    <li>Buddy list with friend categories</li>
                    <li>User discovery and search</li>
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
  const { connect, disconnect, isConnected, user } = useApeIM();

  if (isConnected) {
    return (
      <div>
        <p>Connected as {user.username}</p>
        <button onClick={disconnect}>Disconnect</button>
      </div>
    );
  }

  return <button onClick={connect}>Connect with Glyph</button>;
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
                    <li><code>tip.created</code> - Crypto tip initiated</li>
                    <li><code>tip.confirmed</code> - Crypto tip confirmed on-chain</li>
                    <li><code>user.status_changed</code> - User online status changed</li>
                    <li><code>user.profile_updated</code> - User profile updated</li>
                    <li><code>friend.request</code> - Friend request received</li>
                    <li><code>friend.accepted</code> - Friend request accepted</li>
                    <li><code>conversation.created</code> - New conversation created</li>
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

                  <h2 className="text-lg font-bold mb-3">Hooks</h2>
                  <div className="space-y-4">
                    <div className={cn(
                      "p-3 border rounded-none",
                      isDark ? "border-[#404040] bg-[#1a1a1a]" : "border-[#c0c0c0] bg-[#f5f5f5]"
                    )}>
                      <code className="text-xs font-mono font-bold">useApeIM()</code>
                      <p className="text-xs text-muted-foreground mt-1">
                        Main hook for authentication and user state. Returns: connect, disconnect, isConnected, user, sessionToken
                      </p>
                    </div>
                    <div className={cn(
                      "p-3 border rounded-none",
                      isDark ? "border-[#404040] bg-[#1a1a1a]" : "border-[#c0c0c0] bg-[#f5f5f5]"
                    )}>
                      <code className="text-xs font-mono font-bold">useConversations()</code>
                      <p className="text-xs text-muted-foreground mt-1">
                        Hook for listing and creating conversations. Returns: conversations, createConversation, createGroupChat
                      </p>
                    </div>
                    <div className={cn(
                      "p-3 border rounded-none",
                      isDark ? "border-[#404040] bg-[#1a1a1a]" : "border-[#c0c0c0] bg-[#f5f5f5]"
                    )}>
                      <code className="text-xs font-mono font-bold">useMessages(conversationId)</code>
                      <p className="text-xs text-muted-foreground mt-1">
                        Hook for sending and receiving messages. Returns: messages, sendMessage, markAsRead, isLoading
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
                  </div>

                  <h2 className="text-lg font-bold mb-3 mt-6">Components</h2>
                  <div className="space-y-4">
                    <div className={cn(
                      "p-3 border rounded-none",
                      isDark ? "border-[#404040] bg-[#1a1a1a]" : "border-[#c0c0c0] bg-[#f5f5f5]"
                    )}>
                      <code className="text-xs font-mono font-bold">&lt;ApeIMProvider&gt;</code>
                      <p className="text-xs text-muted-foreground mt-1">
                        Context provider for the SDK. Props: chains, apiKey
                      </p>
                    </div>
                    <div className={cn(
                      "p-3 border rounded-none",
                      isDark ? "border-[#404040] bg-[#1a1a1a]" : "border-[#c0c0c0] bg-[#f5f5f5]"
                    )}>
                      <code className="text-xs font-mono font-bold">&lt;ChatWidget&gt;</code>
                      <p className="text-xs text-muted-foreground mt-1">
                        Drop-in chat widget. Props: position, theme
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
