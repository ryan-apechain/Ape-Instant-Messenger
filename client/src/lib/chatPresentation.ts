import type { ConversationWithDetails, User } from "@shared/schema";

export function displayName(user?: Pick<User, "username" | "walletAddress"> | null): string {
  return user?.username || shortAddress(user?.walletAddress) || "Unknown member";
}

export function shortAddress(address?: string | null): string {
  if (!address) return "";
  return address.length > 16 ? `${address.slice(0, 6)}…${address.slice(-4)}` : address;
}

export function conversationName(conversation: ConversationWithDetails, currentUserId?: string): string {
  if (conversation.isGroup && conversation.name) return conversation.name;
  const others = conversation.participants.filter(p => p.userId !== currentUserId);
  return others.map(p => displayName(p.user)).join(", ") || (conversation.isGroup ? "Group chat" : "Conversation");
}

export function messagePreview(conversation: ConversationWithDetails): string {
  const message = conversation.lastMessage;
  if (!message) return conversation.isGroup ? `${conversation.participants.length} members` : "Start a conversation";
  if (message.messageType === "image") return "Photo";
  if (message.messageType === "voice") return "Voice message";
  if (message.messageType === "poll" || message.content?.startsWith("[poll]")) return "Poll";
  if (message.messageType === "feel") return "Feels sticker";
  if (message.messageType === "tip") return "Crypto tip";
  return message.content || "Message";
}

export function matchesConversation(conversation: ConversationWithDetails, query: string, currentUserId?: string): boolean {
  const text = [conversationName(conversation, currentUserId), ...conversation.participants
    .filter(p => p.userId !== currentUserId)
    .flatMap(p => [p.user.username || "", p.user.walletAddress])].join(" ").toLowerCase();
  return text.includes(query.trim().toLowerCase());
}

export function sharedGroups(conversations: ConversationWithDetails[], currentUserId: string, otherUserId: string) {
  return conversations.filter(c => c.isGroup &&
    c.participants.some(p => p.userId === currentUserId) &&
    c.participants.some(p => p.userId === otherUserId));
}
