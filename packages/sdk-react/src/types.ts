export interface User {
  id: string;
  walletAddress: string;
  username: string | null;
  profilePicture: string | null;
  status: 'online' | 'away' | 'offline';
  awayMessage: string | null;
  isProfileComplete: boolean;
  readReceiptsEnabled: boolean;
  twitterHandle: string | null;
  discordHandle: string | null;
  createdAt: Date;
}

export interface Message {
  id: string;
  conversationId: string;
  senderId: string;
  content: string;
  formatting: MessageFormatting | null;
  messageType: 'text' | 'gif' | 'image' | 'sticker' | 'voice' | 'poll';
  isEphemeral: boolean;
  ephemeralExpiresAt: Date | null;
  readAt: Date | null;
  createdAt: Date;
  parentMessageId: string | null;
  replyCount: number;
  sender: User;
  reactions?: Reaction[];
  tips?: Tip[];
}

export interface MessageFormatting {
  bold?: boolean;
  italic?: boolean;
  underline?: boolean;
  color?: string;
  fontSize?: string;
}

export interface Conversation {
  id: string;
  name: string | null;
  isGroup: boolean;
  createdAt: Date;
  lastMessageAt: Date | null;
  participants: ConversationParticipant[];
  lastMessage?: Message;
  unreadCount?: number;
}

export interface ConversationParticipant {
  userId: string;
  conversationId: string;
  joinedAt: Date;
  user: User;
}

export interface Reaction {
  id: string;
  messageId: string;
  userId: string;
  emoji: string;
  createdAt: Date;
  user: User;
}

export interface Tip {
  id: string;
  messageId: string | null;
  senderId: string;
  recipientId: string;
  amount: string;
  transactionHash: string;
  createdAt: Date;
}

export interface ApeIMProviderProps {
  children: React.ReactNode;
  apiUrl?: string;
  provider?: WalletProvider;
  getAddress?: () => string | Promise<string>;
  signMessage?: (message: string) => Promise<string>;
  theme?: 'light' | 'dark' | 'system';
  onConnect?: (user: User) => void;
  onDisconnect?: () => void;
}

export interface WalletProvider {
  request(args: { method: string; params?: unknown[] }): Promise<unknown>;
  on?(event: string, listener: (...args: any[]) => void): void;
  removeListener?(event: string, listener: (...args: any[]) => void): void;
}

export interface ChatWidgetProps {
  position?: 'bottom-right' | 'bottom-left';
  offset?: { x: number; y: number };
  defaultOpen?: boolean;
  bubbleSize?: number;
  zIndex?: number;
}

export interface ApeIMContextValue {
  user: User | null;
  isConnected: boolean;
  isLoading: boolean;
  sessionToken: string | null;
  apiUrl: string;
  theme: 'light' | 'dark' | 'system';
  connect: () => Promise<void>;
  disconnect: () => void;
  openWidget: () => void;
  closeWidget: () => void;
  isWidgetOpen: boolean;
}

export interface ConversationsContextValue {
  conversations: Conversation[];
  isLoading: boolean;
  error: Error | null;
  startConversation: (userId: string) => Promise<Conversation>;
  createGroup: (name: string, participantIds: string[]) => Promise<Conversation>;
  refetch: () => void;
}

export interface ChatContextValue {
  messages: Message[];
  isLoading: boolean;
  sendMessage: (content: string, formatting?: MessageFormatting) => Promise<void>;
  sendReaction: (messageId: string, emoji: string) => Promise<void>;
  isTyping: User[];
  participants: User[];
  markAsRead: () => void;
}
