import React, { useState, useEffect } from 'react';
import { useApeIM } from './context';
import { useConversations } from './hooks/useConversations';
import { useChat } from './hooks/useChat';
import type { ChatWidgetProps, Conversation, Message } from './types';
import { conversationName, isMessage } from './data';
import { UserAvatar, MessageContent } from './components';

// Ape IM logo - hosted on production for consistency across integrations
const APE_LOGO_URL = 'https://www.apeinstantmessenger.com/favicon.png';

const ApeIcon = ({ size = 32 }: { size?: number }) => (
  <img 
    src={APE_LOGO_URL} 
    alt="Ape IM" 
    width={size} 
    height={size}
    style={{ 
      width: size, 
      height: size, 
      objectFit: 'contain',
      borderRadius: '4px'
    }} 
  />
);

// SSR safety check - don't render on server
const isBrowser = typeof window !== 'undefined';

export function ChatWidget({ 
  position = 'bottom-right',
  offset = { x: 20, y: 20 },
  defaultOpen = false,
  bubbleSize = 60,
  zIndex = 9999,
}: ChatWidgetProps) {
  const { client, user, isConnected, connect, isLoading, isWidgetOpen, openWidget, closeWidget, theme } = useApeIM();
  const { conversations } = useConversations();
  const [selectedConversation, setSelectedConversation] = useState<Conversation | null>(null);
  const { messages, sendMessage, isTyping, error: chatError } = useChat(selectedConversation?.id || null);
  const [messageInput, setMessageInput] = useState('');
  const [isOpen, setIsOpen] = useState(defaultOpen);
  const [isMounted, setIsMounted] = useState(false);
  const [sendError, setSendError] = useState('');
  const [sending, setSending] = useState(false);
  const [removingConversation, setRemovingConversation] = useState(false);
  useEffect(() => {
    setSelectedConversation(null); setMessageInput(''); setSendError('');
  }, [user?.id]);
  useEffect(() => client.subscribe(event => {
    if ((event.type === 'conversation_removed' && event.data.userId === user?.id) || event.type === 'membership_revoked') {
      setSelectedConversation(current => current?.id === event.data.conversationId ? null : current);
    }
    if (event.type === 'conversation_updated') {
      setSelectedConversation(current => current?.id === event.data.conversation.id ? event.data.conversation : current);
    }
  }), [client, user?.id]);

  // Only render after mount to avoid SSR hydration issues
  useEffect(() => {
    setIsMounted(true);
  }, []);

  useEffect(() => {
    if (isWidgetOpen) setIsOpen(true);
  }, [isWidgetOpen]);

  const handleClose = () => {
    setIsOpen(false);
    closeWidget();
  };

  const handleSend = async () => {
    if (!messageInput.trim() || !selectedConversation || sending) return;
    setSending(true);
    setSendError('');
    try { await sendMessage(messageInput); setMessageInput(''); }
    catch (cause) { setSendError(cause instanceof Error ? cause.message : 'Message was not sent'); }
    finally { setSending(false); }
  };

  // SSR-safe dark mode detection
  const isDark = theme === 'dark' || (theme === 'system' && isBrowser && window.matchMedia('(prefers-color-scheme: dark)').matches);

  // Don't render on server or before mount
  if (!isBrowser || !isMounted) {
    return null;
  }

  const positionStyles = {
    'bottom-right': { bottom: offset.y, right: offset.x },
    'bottom-left': { bottom: offset.y, left: offset.x },
  };

  const containerStyle: React.CSSProperties = {
    position: 'fixed',
    zIndex,
    fontFamily: '"DM Sans", -apple-system, BlinkMacSystemFont, sans-serif',
    ...positionStyles[position],
  };

  const bubbleStyle: React.CSSProperties = {
    width: bubbleSize,
    height: bubbleSize,
    borderRadius: '50%',
    background: 'linear-gradient(135deg, #1D3FE7 0%, #142B99 100%)',
    border: '3px solid #E8EDFF',
    boxShadow: '0 4px 20px rgba(29, 63, 231, 0.4)',
    cursor: 'pointer',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    transition: 'transform 0.2s, box-shadow 0.2s',
  };

  const windowStyle: React.CSSProperties = {
    width: 360,
    height: 500,
    background: isDark ? '#1a1a1a' : '#c0c0c0',
    border: `2px solid ${isDark ? '#404040' : '#808080'}`,
    boxShadow: isDark 
      ? '4px 4px 0 #000, inset 1px 1px 0 #404040' 
      : '4px 4px 0 #404040, inset 1px 1px 0 #fff',
    display: 'flex',
    flexDirection: 'column',
    borderRadius: 0,
  };

  const titleBarStyle: React.CSSProperties = {
    background: 'linear-gradient(90deg, #1D3FE7 0%, #142B99 100%)',
    padding: '6px 8px',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    color: 'white',
    fontWeight: 'bold',
    fontSize: '12px',
  };

  if (!isOpen) {
    return (
      <div style={containerStyle}>
        <button
          onClick={() => setIsOpen(true)}
          style={bubbleStyle}
          onMouseEnter={(e) => {
            e.currentTarget.style.transform = 'scale(1.1)';
            e.currentTarget.style.boxShadow = '0 6px 24px rgba(29, 63, 231, 0.5)';
          }}
          onMouseLeave={(e) => {
            e.currentTarget.style.transform = 'scale(1)';
            e.currentTarget.style.boxShadow = '0 4px 20px rgba(29, 63, 231, 0.4)';
          }}
          aria-label="Open Ape IM"
          data-testid="button-open-chat-widget"
        >
          <ApeIcon />
        </button>
      </div>
    );
  }

  return (
    <div style={containerStyle}>
      <div style={windowStyle}>
        <div style={titleBarStyle}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <ApeIcon size={18} />
            <span>Ape Instant Messenger</span>
          </div>
          <button
            onClick={handleClose}
            style={{
              background: '#c0c0c0',
              border: '2px outset #fff',
              width: 18,
              height: 18,
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontFamily: 'monospace',
              fontSize: 10,
              fontWeight: 'bold',
            }}
            data-testid="button-close-chat-widget"
          >
            ×
          </button>
        </div>

        <div style={{ flex: 1, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
          {!isConnected ? (
            <div style={{ 
              flex: 1, 
              display: 'flex', 
              flexDirection: 'column', 
              alignItems: 'center', 
              justifyContent: 'center',
              padding: 24,
              gap: 16,
              background: isDark ? '#2a2a2a' : '#e0e0e0',
            }}>
              <ApeIcon size={48} />
              <p style={{ 
                textAlign: 'center', 
                fontSize: 13, 
                color: isDark ? '#ccc' : '#333',
                margin: 0,
              }}>
                Connect your wallet to start chatting
              </p>
              {sendError && <p role="alert" style={{ color: '#b91c1c', fontSize: 12 }}>{sendError}</p>}
              <button
                onClick={() => {
                  setSendError('');
                  void connect().catch(cause => setSendError(cause instanceof Error ? cause.message : 'Wallet connection failed'));
                }}
                disabled={isLoading}
                style={{
                  background: 'linear-gradient(135deg, #1D3FE7 0%, #142B99 100%)',
                  color: 'white',
                  border: '2px outset #5577ff',
                  padding: '10px 24px',
                  fontSize: 12,
                  fontWeight: 'bold',
                  cursor: isLoading ? 'wait' : 'pointer',
                  opacity: isLoading ? 0.7 : 1,
                }}
                data-testid="button-connect-wallet"
              >
                {isLoading ? 'Connecting...' : 'Connect Wallet'}
              </button>
            </div>
          ) : !selectedConversation ? (
            <div style={{ flex: 1, overflow: 'auto', background: isDark ? '#2a2a2a' : '#e0e0e0' }}>
              <div style={{ 
                padding: '8px 12px', 
                fontSize: 11, 
                fontWeight: 'bold',
                color: isDark ? '#888' : '#666',
                textTransform: 'uppercase',
              }}>
                 Conversations
                 <div style={{ fontSize: 10, textTransform: 'none', overflowWrap: 'anywhere' }}>
                   Signed in as {user?.walletAddress}
                 </div>
              </div>
              {conversations.length === 0 ? (
                <div style={{ 
                  padding: 24, 
                  textAlign: 'center', 
                  color: isDark ? '#666' : '#888',
                  fontSize: 12,
                }}>
                  No conversations yet
                </div>
              ) : (
                conversations.map((conv) => (
                  <button
                    key={conv.id}
                    onClick={() => setSelectedConversation(conv)}
                    style={{
                      width: '100%',
                      display: 'flex',
                      alignItems: 'center',
                      gap: 10,
                      padding: '10px 12px',
                      background: 'transparent',
                      border: 'none',
                      borderBottom: `1px solid ${isDark ? '#404040' : '#c0c0c0'}`,
                      cursor: 'pointer',
                      textAlign: 'left',
                    }}
                    data-testid={`conversation-${conv.id}`}
                  >
                    <div style={{
                      width: 36,
                      height: 36,
                      borderRadius: '50%',
                      background: '#1D3FE7',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      color: 'white',
                      fontSize: 14,
                      fontWeight: 'bold',
                    }}>
                       <UserAvatar user={conv.participants?.find(p => p?.userId !== user?.id)?.user} />
                    </div>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ 
                        fontSize: 13, 
                        fontWeight: 500,
                        color: isDark ? '#fff' : '#000',
                        whiteSpace: 'nowrap',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                      }}>
                         {conversationName(conv, user?.id)}
                      </div>
                      {conv.lastMessage && (
                        <div style={{
                          fontSize: 11,
                          color: isDark ? '#888' : '#666',
                          whiteSpace: 'nowrap',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                        }}>
                          {conv.lastMessage.content}
                        </div>
                      )}
                    </div>
                  </button>
                ))
              )}
            </div>
          ) : (
            <>
              <button
                onClick={() => setSelectedConversation(null)}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 6,
                  padding: '8px 12px',
                  background: isDark ? '#1a1a1a' : '#d0d0d0',
                  border: 'none',
                  borderBottom: `1px solid ${isDark ? '#404040' : '#a0a0a0'}`,
                  cursor: 'pointer',
                  fontSize: 12,
                  color: isDark ? '#ccc' : '#333',
                }}
                data-testid="button-back-to-conversations"
              >
                ← Back
              </button>
              <button type="button" disabled={removingConversation} style={{ padding: 8, cursor: 'pointer', background: 'transparent', color: isDark ? '#ddd' : '#333', border: 'none', fontSize: 11 }}
                onClick={() => {
                  const id = selectedConversation.id;
                  setRemovingConversation(true); setSendError('');
                  void client.removeConversation(id).then(() => setSelectedConversation(current => current?.id === id ? null : current))
                    .catch(cause => setSendError(cause instanceof Error ? cause.message : 'Conversation could not be removed'))
                    .finally(() => setRemovingConversation(false));
                }}>
                {removingConversation ? 'Removing…' : selectedConversation.isGroup ? 'Leave group' : 'Hide DM'} · Shared history is kept
              </button>

              <div style={{ 
                flex: 1, 
                overflow: 'auto', 
                padding: 12,
                background: isDark ? '#2a2a2a' : '#e8e8e8',
                display: 'flex',
                flexDirection: 'column',
                gap: 8,
              }}>
                 {messages.filter(isMessage).map((msg: Message) => (
                  <div
                    key={msg.id}
                    style={{
                      display: 'flex',
                      justifyContent: msg.senderId === user?.id ? 'flex-end' : 'flex-start',
                    }}
                  >
                    <div style={{
                      maxWidth: '80%',
                      padding: '8px 12px',
                      borderRadius: 4,
                      background: msg.senderId === user?.id 
                        ? '#1D3FE7' 
                        : (isDark ? '#404040' : '#fff'),
                      color: msg.senderId === user?.id 
                        ? '#fff' 
                        : (isDark ? '#fff' : '#000'),
                      fontSize: 13,
                      boxShadow: '1px 1px 2px rgba(0,0,0,0.1)',
                    }}>
                      <MessageContent message={msg} />
                    </div>
                  </div>
                ))}
                {isTyping.length > 0 && (
                  <div style={{ 
                    fontSize: 11, 
                    color: isDark ? '#888' : '#666',
                    fontStyle: 'italic',
                  }}>
                    {isTyping.map(u => u.username).join(', ')} typing...
                  </div>
                )}
              </div>

              {(sendError || chatError) && <p role="alert" style={{ color: '#b91c1c', padding: 8 }}>{sendError || chatError?.message}</p>}
              <div style={{ 
                display: 'flex', 
                gap: 8, 
                padding: 8,
                background: isDark ? '#1a1a1a' : '#c0c0c0',
                borderTop: `1px solid ${isDark ? '#404040' : '#a0a0a0'}`,
              }}>
                <input
                  type="text"
                  value={messageInput}
                  onChange={(e) => setMessageInput(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && handleSend()}
                  placeholder="Type a message..."
                  style={{
                    flex: 1,
                    padding: '8px 12px',
                    border: `2px inset ${isDark ? '#000' : '#808080'}`,
                    background: isDark ? '#0a0a0a' : '#fff',
                    color: isDark ? '#fff' : '#000',
                    fontSize: 13,
                    outline: 'none',
                  }}
                  data-testid="input-message"
                />
                <button
                  onClick={handleSend}
                  disabled={sending || !messageInput.trim()}
                  style={{
                    background: 'linear-gradient(135deg, #1D3FE7 0%, #142B99 100%)',
                    color: 'white',
                    border: '2px outset #5577ff',
                    padding: '8px 16px',
                    fontSize: 12,
                    fontWeight: 'bold',
                    cursor: 'pointer',
                  }}
                  data-testid="button-send-message"
                >
                  {sending ? 'Sending…' : 'Send'}
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
