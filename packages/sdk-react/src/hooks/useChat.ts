import { useState, useEffect, useCallback, useRef } from 'react';
import { useApeIM } from '../context';
import type { Message, User, MessageFormatting, ChatContextValue } from '../types';
import { mergeMessages } from '../data';

export function useChat(conversationId: string | null): ChatContextValue {
  const { apiUrl, sessionToken, user } = useApeIM();
  const [messages, setMessages] = useState<Message[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isTyping, setIsTyping] = useState<User[]>([]);
  const [participants, setParticipants] = useState<User[]>([]);
  const wsRef = useRef<WebSocket | null>(null);
  const typingTimeoutsRef = useRef<Map<string, NodeJS.Timeout>>(new Map());

  useEffect(() => {
    setMessages([]);
    setParticipants([]);
    setIsTyping([]);
    if (!conversationId || !sessionToken) { setIsLoading(false); return; }
    let cancelled = false;

    const fetchMessages = async () => {
      setIsLoading(true);
      try {
        const res = await fetch(`${apiUrl}/api/conversations/${conversationId}/messages`, {
          headers: { 'X-Session-Token': sessionToken }
        });
        if (res.ok) {
          const data = await res.json();
          if (!cancelled) setMessages(prev => mergeMessages(prev, data.messages || data));
        }
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    };

    const fetchParticipants = async () => {
      try {
        const res = await fetch(`${apiUrl}/api/conversations/${conversationId}`, {
          headers: { 'X-Session-Token': sessionToken }
        });
        if (res.ok) {
          const data = await res.json();
          if (!cancelled) setParticipants(data.participants?.map((p: { user: User }) => p?.user).filter(Boolean) || []);
        }
      } catch (err) {
        console.error('Failed to fetch participants:', err);
      }
    };

    fetchMessages();
    fetchParticipants();
    return () => { cancelled = true; };
  }, [conversationId, apiUrl, sessionToken]);

  useEffect(() => {
    if (!sessionToken) return;

    const wsUrl = apiUrl.replace(/^http/, 'ws') + '/ws';
    const ws = new WebSocket(wsUrl);
    wsRef.current = ws;

    ws.onopen = () => {
      ws.send(JSON.stringify({ type: 'auth', sessionToken }));
    };

    ws.onmessage = (event) => {
      try {
        const data = JSON.parse(event.data);
        
        if (data.type === 'message' && data.data?.conversationId === conversationId) {
          setMessages(prev => mergeMessages(prev, data.data));
        }
        
        if (data.type === 'typing' && data.data?.conversationId === conversationId) {
          const typingUser = data.data.user;
          if (typingUser && typingUser.id !== user?.id) {
            setIsTyping(prev => {
              if (prev.find(u => u.id === typingUser.id)) return prev;
              return [...prev, typingUser];
            });
            
            const existingTimeout = typingTimeoutsRef.current.get(typingUser.id);
            if (existingTimeout) clearTimeout(existingTimeout);
            
            const timeout = setTimeout(() => {
              setIsTyping(prev => prev.filter(u => u.id !== typingUser.id));
              typingTimeoutsRef.current.delete(typingUser.id);
            }, 3000);
            
            typingTimeoutsRef.current.set(typingUser.id, timeout);
          }
        }
      } catch (err) {
        console.error('WebSocket message parse error:', err);
      }
    };

    return () => {
      ws.close();
      typingTimeoutsRef.current.forEach(timeout => clearTimeout(timeout));
      typingTimeoutsRef.current.clear();
    };
  }, [apiUrl, sessionToken, conversationId, user?.id]);

  const sendMessage = useCallback(async (content: string, formatting?: MessageFormatting) => {
    if (!conversationId || !sessionToken) throw new Error('Not ready to send');

    const res = await fetch(`${apiUrl}/api/conversations/${conversationId}/messages`, {
      method: 'POST',
      headers: { 
        'Content-Type': 'application/json',
        'X-Session-Token': sessionToken 
      },
      body: JSON.stringify({ content, formatting })
    });

    if (!res.ok) throw new Error('Failed to send message');
    const data = await res.json();
    setMessages(prev => mergeMessages(prev, data));
  }, [apiUrl, sessionToken, conversationId]);

  const sendReaction = useCallback(async (messageId: string, emoji: string) => {
    if (!sessionToken) throw new Error('Not authenticated');

    await fetch(`${apiUrl}/api/messages/${messageId}/reactions`, {
      method: 'POST',
      headers: { 
        'Content-Type': 'application/json',
        'X-Session-Token': sessionToken 
      },
      body: JSON.stringify({ emoji })
    });
  }, [apiUrl, sessionToken]);

  const markAsRead = useCallback(async () => {
    if (!conversationId || !sessionToken) return;

    await fetch(`${apiUrl}/api/conversations/${conversationId}/read`, {
      method: 'POST',
      headers: { 'X-Session-Token': sessionToken }
    });
  }, [apiUrl, sessionToken, conversationId]);

  const sendTypingIndicator = useCallback(() => {
    if (wsRef.current?.readyState === WebSocket.OPEN && conversationId) {
      wsRef.current.send(JSON.stringify({ 
        type: 'typing', 
        conversationId 
      }));
    }
  }, [conversationId]);

  return {
    messages,
    isLoading,
    sendMessage,
    sendReaction,
    isTyping,
    participants,
    markAsRead,
  };
}
