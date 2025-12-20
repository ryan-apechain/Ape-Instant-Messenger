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

const navItems = [
  { id: "getting-started", title: "Getting Started", icon: Book },
  { id: "authentication", title: "Authentication", icon: Key },
  { id: "messaging", title: "Messaging API", icon: MessageCircle },
  { id: "users", title: "Users API", icon: Users },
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
                    <li>Real-time messaging with WebSocket support</li>
                    <li>Crypto tipping integration with ApeChain</li>
                    <li>NFT profile verification</li>
                    <li>Group chat support</li>
                    <li>Rich text formatting</li>
                    <li>Emoji and GIF support</li>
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
                    and sign a message to authenticate.
                  </p>

                  <h2 className="text-lg font-bold mb-3">Using the useApeIM Hook</h2>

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

                  <h2 className="text-lg font-bold mb-3 mt-6">REST API Authentication</h2>
                  <p className="text-sm text-muted-foreground mb-4">
                    For server-side integrations, use API keys:
                  </p>

                  <CodeBlock
                    language="bash"
                    code={`curl -X POST https://api.apeim.io/v1/auth/verify \\
  -H "Authorization: Bearer YOUR_API_KEY" \\
  -H "Content-Type: application/json" \\
  -d '{"walletAddress": "0x..."}'`}
                  />
                </div>
              </RetroWindow>
            )}

            {activeSection === "messaging" && (
              <RetroWindow title="Messaging API" showControls={false}>
                <div className={cn("p-6", isDark ? "bg-[#2a2a2a]" : "bg-white")}>
                  <h1 className="text-xl font-bold mb-4">Messaging API</h1>
                  <p className="text-sm text-muted-foreground mb-6">
                    Send and receive messages in real-time with WebSocket or REST APIs.
                  </p>

                  <h2 className="text-lg font-bold mb-3">Send a Message</h2>

                  <CodeBlock
                    language="tsx"
                    code={`import { useMessages } from '@ape-im/sdk-react';

function Chat({ conversationId }) {
  const { sendMessage, messages, isLoading } = useMessages(conversationId);

  const handleSend = async (content) => {
    await sendMessage({
      content,
      formatting: { bold: false, italic: false }
    });
  };

  return (
    <div>
      {messages.map(msg => (
        <div key={msg.id}>{msg.content}</div>
      ))}
    </div>
  );
}`}
                  />

                  <h2 className="text-lg font-bold mb-3 mt-6">REST Endpoint</h2>

                  <CodeBlock
                    language="bash"
                    code={`POST /api/v1/conversations/:conversationId/messages

{
  "content": "Hello, world!",
  "formatting": {
    "bold": false,
    "italic": false,
    "underline": false,
    "color": "#000000"
  }
}`}
                  />
                </div>
              </RetroWindow>
            )}

            {activeSection === "users" && (
              <RetroWindow title="Users API" showControls={false}>
                <div className={cn("p-6", isDark ? "bg-[#2a2a2a]" : "bg-white")}>
                  <h1 className="text-xl font-bold mb-4">Users API</h1>
                  <p className="text-sm text-muted-foreground mb-6">
                    Manage user profiles, friends, and online status.
                  </p>

                  <h2 className="text-lg font-bold mb-3">Get User Profile</h2>

                  <CodeBlock
                    language="bash"
                    code={`GET /api/v1/users/:userId

Response:
{
  "id": "user_123",
  "username": "CryptoApe",
  "walletAddress": "0x...",
  "status": "online",
  "profilePicture": "https://...",
  "awayMessage": "brb getting bananas"
}`}
                  />

                  <h2 className="text-lg font-bold mb-3 mt-6">Search Users</h2>

                  <CodeBlock
                    language="bash"
                    code={`GET /api/v1/users/search?q=crypto

Response:
{
  "users": [
    { "id": "user_123", "username": "CryptoApe", "status": "online" },
    { "id": "user_456", "username": "CryptoKing", "status": "away" }
  ]
}`}
                  />
                </div>
              </RetroWindow>
            )}

            {activeSection === "tipping" && (
              <RetroWindow title="Crypto Tipping" showControls={false}>
                <div className={cn("p-6", isDark ? "bg-[#2a2a2a]" : "bg-white")}>
                  <h1 className="text-xl font-bold mb-4">Crypto Tipping</h1>
                  <p className="text-sm text-muted-foreground mb-6">
                    Enable users to send crypto tips directly within chat conversations.
                  </p>

                  <h2 className="text-lg font-bold mb-3">Send a Tip</h2>

                  <CodeBlock
                    language="tsx"
                    code={`import { useTipping } from '@ape-im/sdk-react';

function TipButton({ recipientId }) {
  const { sendTip, isPending } = useTipping();

  const handleTip = async () => {
    await sendTip({
      recipientId,
      amount: "0.1", // in APE
      tokenType: "native"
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
                    <li>ERC-20 tokens</li>
                    <li>ERC-721 NFTs</li>
                    <li>ERC-1155 tokens</li>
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
                    <li><code>message.updated</code> - Message edited</li>
                    <li><code>tip.completed</code> - Crypto tip confirmed</li>
                    <li><code>user.status_changed</code> - User online status changed</li>
                    <li><code>friend.request</code> - Friend request received</li>
                  </ul>

                  <h2 className="text-lg font-bold mb-3">Webhook Payload</h2>

                  <CodeBlock
                    language="json"
                    code={`{
  "event": "message.created",
  "timestamp": "2024-01-15T10:30:00Z",
  "data": {
    "messageId": "msg_123",
    "conversationId": "conv_456",
    "senderId": "user_789",
    "content": "Hello!",
    "createdAt": "2024-01-15T10:30:00Z"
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
                        Main hook for authentication and user state
                      </p>
                    </div>
                    <div className={cn(
                      "p-3 border rounded-none",
                      isDark ? "border-[#404040] bg-[#1a1a1a]" : "border-[#c0c0c0] bg-[#f5f5f5]"
                    )}>
                      <code className="text-xs font-mono font-bold">useMessages(conversationId)</code>
                      <p className="text-xs text-muted-foreground mt-1">
                        Hook for sending and receiving messages
                      </p>
                    </div>
                    <div className={cn(
                      "p-3 border rounded-none",
                      isDark ? "border-[#404040] bg-[#1a1a1a]" : "border-[#c0c0c0] bg-[#f5f5f5]"
                    )}>
                      <code className="text-xs font-mono font-bold">useFriends()</code>
                      <p className="text-xs text-muted-foreground mt-1">
                        Hook for managing friend list and requests
                      </p>
                    </div>
                    <div className={cn(
                      "p-3 border rounded-none",
                      isDark ? "border-[#404040] bg-[#1a1a1a]" : "border-[#c0c0c0] bg-[#f5f5f5]"
                    )}>
                      <code className="text-xs font-mono font-bold">useTipping()</code>
                      <p className="text-xs text-muted-foreground mt-1">
                        Hook for sending crypto tips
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
                        Context provider for the SDK
                      </p>
                    </div>
                    <div className={cn(
                      "p-3 border rounded-none",
                      isDark ? "border-[#404040] bg-[#1a1a1a]" : "border-[#c0c0c0] bg-[#f5f5f5]"
                    )}>
                      <code className="text-xs font-mono font-bold">&lt;ChatWidget&gt;</code>
                      <p className="text-xs text-muted-foreground mt-1">
                        Drop-in chat widget component
                      </p>
                    </div>
                    <div className={cn(
                      "p-3 border rounded-none",
                      isDark ? "border-[#404040] bg-[#1a1a1a]" : "border-[#c0c0c0] bg-[#f5f5f5]"
                    )}>
                      <code className="text-xs font-mono font-bold">&lt;BuddyList&gt;</code>
                      <p className="text-xs text-muted-foreground mt-1">
                        Friend list component with categories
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
