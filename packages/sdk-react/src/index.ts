export { ApeIMProvider, useApeIM } from './context';
export { ChatWidget } from './ChatWidget';
export { useConversations } from './hooks/useConversations';
export { useChat } from './hooks/useChat';
export { ApeIMClient, createApeIMClient, ApeIMError } from './client';
export type { ClientOptions, WalletAdapter } from './client';
export { useApeIMEvents } from './hooks/useApeIMEvents';
export { useMedia } from './hooks/useMedia';
export { ConversationList, Thread, Composer, UserAvatar, MessageContent, FriendCategories } from './components';

export type {
  User,
  Message,
  MessageFormatting,
  Conversation,
  ConversationParticipant,
  Reaction,
  Tip,
  ApeIMProviderProps,
  ChatWidgetProps,
  ApeIMContextValue,
  ConversationsContextValue,
  ChatContextValue,
  WalletProvider,
  Account,
  Session,
  ProfileUpdate,
  Friend,
  FriendCategory,
  FriendList,
  PendingFriend,
  Poll,
  Upload,
  ConnectionState,
  EventData,
  ApeIMEvent,
} from './types';
