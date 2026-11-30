import { useState, useEffect, useCallback } from 'react';
import { useApeIM } from '../context';
import type { Conversation, ConversationsContextValue } from '../types';

export function useConversations(): ConversationsContextValue {
  const { apiUrl, sessionToken, isConnected } = useApeIM();
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<Error | null>(null);

  const fetchConversations = useCallback(async () => {
    if (!sessionToken) return;
    
    setIsLoading(true);
    try {
      const res = await fetch(`${apiUrl}/api/conversations`, {
        headers: { 'X-Session-Token': sessionToken }
      });
      if (!res.ok) throw new Error('Failed to fetch conversations');
      const data = await res.json();
      setConversations(data);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err : new Error('Unknown error'));
    } finally {
      setIsLoading(false);
    }
  }, [apiUrl, sessionToken]);

  useEffect(() => {
    if (isConnected) {
      fetchConversations();
    } else {
      setConversations([]);
      setIsLoading(false);
    }
  }, [isConnected, fetchConversations]);

  const startConversation = useCallback(async (userId: string): Promise<Conversation> => {
    if (!sessionToken) throw new Error('Not authenticated');

    const res = await fetch(`${apiUrl}/api/conversations`, {
      method: 'POST',
      headers: { 
        'Content-Type': 'application/json',
        'X-Session-Token': sessionToken 
      },
      body: JSON.stringify({ participantIds: [userId], isGroup: false })
    });

    if (!res.ok) throw new Error('Failed to create conversation');
    const conversation = await res.json();
    setConversations(prev => [conversation, ...prev.filter(c => c.id !== conversation.id)]);
    return conversation;
  }, [apiUrl, sessionToken, fetchConversations]);

  const createGroup = useCallback(async (name: string, participantIds: string[]): Promise<Conversation> => {
    if (!sessionToken) throw new Error('Not authenticated');

    const res = await fetch(`${apiUrl}/api/conversations`, {
      method: 'POST',
      headers: { 
        'Content-Type': 'application/json',
        'X-Session-Token': sessionToken 
      },
      body: JSON.stringify({ name, participantIds, isGroup: true })
    });

    if (!res.ok) throw new Error('Failed to create group');
    const conversation = await res.json();
    setConversations(prev => [conversation, ...prev.filter(c => c.id !== conversation.id)]);
    return conversation;
  }, [apiUrl, sessionToken, fetchConversations]);

  return {
    conversations,
    isLoading,
    error,
    startConversation,
    createGroup,
    refetch: fetchConversations,
  };
}
