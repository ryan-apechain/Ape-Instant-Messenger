import type { Conversation, Message } from './types';

export function mergeMessages(current: Message[], incoming: unknown): Message[] {
  const items = Array.isArray(incoming) ? incoming : [incoming];
  const byId = new Map(current.filter(isMessage).map(message => [message.id, message]));
  for (const message of items) if (isMessage(message)) byId.set(message.id, message);
  return [...byId.values()].sort((a, b) => Date.parse(String(a.createdAt)) - Date.parse(String(b.createdAt)));
}

export function isMessage(value: unknown): value is Message {
  return !!value && typeof value === 'object' && typeof (value as Message).id === 'string'
    && typeof (value as Message).conversationId === 'string' && typeof (value as Message).content === 'string';
}

export function conversationName(conversation: Conversation, userId?: string): string {
  return conversation.name || conversation.participants?.filter(p => p?.userId !== userId)
    .map(p => p?.user?.username).filter(Boolean).join(', ') || 'Chat';
}
