import { useState, useEffect, useCallback, useRef } from 'react';
import { useApeIM } from '../context';
import type { Conversation, ConversationsContextValue } from '../types';

export function useConversations(): ConversationsContextValue {
  const { client, sessionToken, user } = useApeIM();
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<Error | null>(null);
  const generation = useRef(0);
  const revision = useRef(0);
  const changed = useRef(new Map<string, number>());
  const removed = useRef(new Set<string>());
  const upsert = useCallback((conversation: Conversation) => {
    changed.current.set(conversation.id, ++revision.current);
    removed.current.delete(conversation.id);
    setConversations(current => [conversation, ...current.filter(c => c.id !== conversation.id)]);
  }, []);
  const refetch = useCallback(async () => {
    if (!sessionToken) return;
    const epoch = generation.current;
    const startedAt = revision.current;
    setIsLoading(true);
    try {
      const list = await client.listConversations();
      if (epoch !== generation.current) return;
      setConversations(current => {
        const merged = new Map(list.filter(c => !removed.current.has(c.id)).map(c => [c.id, c]));
        for (const conversation of current) if ((changed.current.get(conversation.id) || 0) > startedAt) merged.set(conversation.id, conversation);
        return [...merged.values()].sort((a, b) => (b.lastMessageAt || '').localeCompare(a.lastMessageAt || ''));
      });
      setError(null);
    } catch (cause) { if (epoch === generation.current) setError(cause instanceof Error ? cause : new Error('Conversation request failed')); }
    finally { if (epoch === generation.current) setIsLoading(false); }
  }, [client, sessionToken]);

  useEffect(() => {
    generation.current++;
    changed.current.clear(); removed.current.clear();
    setConversations([]); setError(null);
    if (!sessionToken) { setIsLoading(false); return; }
    void refetch();
    return () => { generation.current++; };
  }, [sessionToken, refetch]);

  useEffect(() => client.subscribe(event => {
    if (event.type === 'membership_revoked') {
      removed.current.add(event.data.conversationId);
      setConversations(current => current.filter(c => c.id !== event.data.conversationId));
    }
    if (event.type === 'conversation_created' || event.type === 'conversation_updated') upsert(event.data.conversation);
    if (event.type === 'unread_updated' || event.type === 'conversation_read') {
      changed.current.set(event.data.conversationId, ++revision.current);
      setConversations(current => current.map(c => c.id === event.data.conversationId ? { ...c, unreadCount: event.data.unreadCount } : c));
    }
    if (event.type === 'conversation_removed') {
      if (event.data.userId === user?.id) {
        removed.current.add(event.data.conversationId);
        setConversations(current => current.filter(c => c.id !== event.data.conversationId));
      } else {
        setConversations(current => current.map(c => c.id === event.data.conversationId ? { ...c, participants: c.participants.filter(p => p.userId !== event.data.userId) } : c));
      }
    }
    if (event.type === 'presence_updated') setConversations(current => current.map(c => ({
      ...c, participants: c.participants.map(p => p.userId === event.data.user.id ? { ...p, user: event.data.user } : p),
    })));
    if (event.type === 'resync') void refetch();
  }), [client, refetch, upsert, user?.id]);

  const startConversation = useCallback(async (id: string) => {
    const result = await client.createConversation([id]);
    upsert(result); return result;
  }, [client, upsert]);
  const createGroup = useCallback(async (name: string, ids: string[]) => {
    const result = await client.createConversation(ids, name, true);
    upsert(result); return result;
  }, [client, upsert]);
  return { conversations, isLoading, error, startConversation, createGroup, refetch };
}
