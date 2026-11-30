export interface User {
  id: string;
  username: string | null;
  profilePicture: string | null;
  status: 'online' | 'away' | 'busy' | 'offline';
}

/** Only returned for the authenticated account, never for peers. Dates are ISO strings. */
export interface Account extends User {
  walletAddress: string;
  email: string | null;
  awayMessage: string | null;
  isProfileComplete: boolean;
  readReceiptsEnabled: boolean;
  xUsername: string | null;
  telegramUsername: string | null;
  nftPfpContract: string | null;
  nftPfpTokenId: string | null;
  linkedWallets: string[] | null;
  createdAt: string;
}

export interface Message {
  id: string;
  conversationId: string;
  senderId: string;
  content: string;
  formatting: MessageFormatting | null;
  messageType: 'text' | 'gif' | 'image' | 'sticker' | 'feel' | 'voice' | 'poll' | 'tip';
  isEphemeral: boolean;
  ephemeralExpiresAt: string | null;
  readAt: string | null;
  createdAt: string;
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
  createdAt: string;
  lastMessageAt: string | null;
  isTokenGated?: boolean;
  inviteCode?: string | null;
  participants: ConversationParticipant[];
  lastMessage?: Message;
  unreadCount?: number;
}

export interface ConversationParticipant {
  userId: string;
  conversationId: string;
  joinedAt: string;
  user: User;
}

export interface Reaction {
  id: string;
  messageId: string;
  userId: string;
  emoji: string;
  createdAt: string;
  user: User;
}

export interface Tip {
  id: string;
  messageId: string | null;
  senderId: string;
  recipientId: string;
  amount: string;
  txHash: string | null;
  tokenType: string;
  status: string;
  createdAt: string;
}

export interface ApeIMProviderProps {
  children: React.ReactNode;
  apiUrl?: string;
  partnerId?: string;
  client?: import('./client').ApeIMClient;
  provider?: WalletProvider;
  getAddress?: () => string | Promise<string>;
  signMessage?: (message: string) => Promise<string>;
  theme?: 'light' | 'dark' | 'system';
  onConnect?: (user: Account) => void;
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
  user: Account | null;
  client: import('./client').ApeIMClient;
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
  error: Error | null;
  sendMessage: (content: string, formatting?: MessageFormatting) => Promise<void>;
  sendReaction: (messageId: string, emoji: string) => Promise<void>;
  isTyping: User[];
  participants: User[];
  markAsRead: () => void;
  sendTyping: () => void;
}

export interface FriendCategory { id: string; userId: string; name: string; sortOrder: number }
export interface Friend { id: string; userId: string; friendId: string; categoryId: string | null; status: string; createdAt: string; friend: User }
export interface FriendList { friends: Friend[]; categories: FriendCategory[] }
export interface PendingFriend { id: string; userId: string; friendId: string; status: string; requester: User }
export interface Poll { id: string; messageId: string; question: string; allowMultiple: boolean; expiresAt: string | null; createdAt: string; totalVotes: number; options: { id: string; label: string; votes: number; votedByMe: boolean }[] }
export interface Upload { uploadURL: string; objectPath: string; metadata: { name: string; size: number; contentType: string } }
export interface Session { user: Account; sessionToken: string; expiresAt: number }
export type ProfileUpdate = Partial<Pick<Account, 'username' | 'email' | 'profilePicture' | 'xUsername' | 'telegramUsername' | 'awayMessage' | 'status' | 'nftPfpContract' | 'nftPfpTokenId' | 'readReceiptsEnabled'>>;
export type ConnectionState = 'disconnected' | 'connecting' | 'connected' | 'reconnecting' | 'expired';
export interface EventData {
  message: Message;
  typing: { userId: string; conversationId: string; user?: User };
  conversation_created: { conversation: Conversation };
  conversation_updated: { conversation: Conversation };
  conversation_removed: { conversationId: string; userId: string; hidden?: boolean; left?: boolean };
  conversation_read: { conversationId: string; unreadCount: number };
  unread_updated: { conversationId: string; unreadCount: number };
  friends_updated: FriendList & { pending: PendingFriend[] };
  categories_updated: FriendList;
  presence_updated: { user: User };
  poll_updated: { conversationId: string; messageId: string; poll: Poll };
  friend_request: { from: User; friendshipId: string };
  friend_accepted: { by: User; friendshipId: string };
  friend_removed: { by: string };
  membership_revoked: { conversationId: string; reason: string; tokenName?: string };
  reaction: { conversationId: string; messageId: string; action: 'add'; reaction: Reaction } | { conversationId: string; messageId: string; action: 'remove'; userId: string; emoji: string };
  poll_created: { conversationId: string; messageId: string; pollId: string };
  read_receipt: { conversationId: string; readBy: string; readAt: string };
  member_joined: { conversationId: string; user: User };
  message_pinned: { conversationId: string; pinnedMessage: Record<string, unknown> };
  message_unpinned: { conversationId: string };
  connection: { state: ConnectionState };
  resync: { reason: 'connected' | 'reconnected' };
}
export type ApeIMEvent = { [K in keyof EventData]: { type: K; data: EventData[K] } }[keyof EventData];
