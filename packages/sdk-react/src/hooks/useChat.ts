import { useState, useEffect, useCallback, useRef } from 'react';
import { useApeIM } from '../context';
import type { Message, User, MessageFormatting, ChatContextValue } from '../types';
import { mergeMessages } from '../data';

export function useChat(conversationId: string | null): ChatContextValue {
  const { client, sessionToken, user } = useApeIM();
  const [messages, setMessages] = useState<Message[]>([]);
  const [participants, setParticipants] = useState<User[]>([]);
  const [isTyping, setIsTyping] = useState<User[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<Error | null>(null);
  const epoch = useRef(0);
  useEffect(() => {
    const current = ++epoch.current;
    const timeouts = new Map<string, ReturnType<typeof setTimeout>>();
    let revoked = false;
    setMessages([]); setParticipants([]); setIsTyping([]); setError(null);
    if (!conversationId || !sessionToken) { setIsLoading(false); return; }
    const load = async () => {
      if (revoked) return;
      setIsLoading(true);
      try {
        const [page, conversation] = await Promise.all([client.messages(conversationId), client.getConversation(conversationId)]);
        if (current !== epoch.current) return;
        setMessages(previous => mergeMessages(previous, page.messages));
        setParticipants(conversation.participants.map(p => p.user).filter(Boolean));
        setError(null);
      } catch (cause) { if (current === epoch.current) setError(cause instanceof Error ? cause : new Error('Chat request failed')); }
      finally { if (current === epoch.current) setIsLoading(false); }
    };
    const unsubscribe = client.subscribe(event => {
      if (revoked) return;
      if (event.type === 'resync') void load();
      if (event.type === 'message' && event.data.conversationId === conversationId) setMessages(previous => mergeMessages(previous, event.data));
      if (event.type === 'typing' && event.data.conversationId === conversationId && event.data.user && event.data.user.id !== user?.id) {
        const typing = event.data.user;
        setIsTyping(previous => [...previous.filter(u => u.id !== typing.id), typing]);
        clearTimeout(timeouts.get(typing.id));
        timeouts.set(typing.id, setTimeout(() => { setIsTyping(previous => previous.filter(u => u.id !== typing.id)); timeouts.delete(typing.id); }, 3000));
      }
      if (event.type === 'conversation_updated' && event.data.conversation.id === conversationId) {
        setParticipants(event.data.conversation.participants.map(p => p.user));
        if (event.data.conversation.lastMessage) setMessages(previous => mergeMessages(previous, event.data.conversation.lastMessage));
      }
      if (event.type === 'membership_revoked' && event.data.conversationId === conversationId) {
        revoked = true; epoch.current++; timeouts.forEach(clearTimeout);
        setMessages([]); setParticipants([]); setIsTyping([]); setIsLoading(false); setError(new Error('Conversation access revoked'));
      }
      if (event.type === 'conversation_removed' && event.data.conversationId === conversationId && event.data.userId === user?.id) {
        revoked = true; epoch.current++; timeouts.forEach(clearTimeout);
        setMessages([]); setParticipants([]); setIsTyping([]); setIsLoading(false);
      }
    });
    void load();
    return () => { epoch.current++; unsubscribe(); timeouts.forEach(clearTimeout); };
  }, [client, sessionToken, conversationId, user?.id]);

  const sendMessage = useCallback(async (content: string, formatting?: MessageFormatting) => {
    if (!conversationId) throw new Error('Select a conversation first');
    const current = epoch.current;
    const message = await client.sendMessage(conversationId, content, formatting);
    if (current === epoch.current) setMessages(previous => mergeMessages(previous, message));
  }, [client, conversationId]);
  const sendReaction = useCallback(async (id: string, emoji: string) => { await client.react(id, emoji); }, [client]);
  const markAsRead = useCallback(() => {
    if (conversationId) void client.markRead(conversationId).catch(cause => setError(cause instanceof Error ? cause : new Error('Unable to mark messages read')));
  }, [client, conversationId]);
  const sendTyping = useCallback(() => { if (conversationId) client.sendTyping(conversationId); }, [client, conversationId]);
  return { messages, participants, isTyping, isLoading, error, sendMessage, sendReaction, markAsRead, sendTyping };
}
