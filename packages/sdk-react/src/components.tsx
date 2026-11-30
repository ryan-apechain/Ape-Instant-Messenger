import React, { useEffect, useState, type FormEvent } from 'react';
import { useApeIM } from './context';
import { useChat } from './hooks/useChat';
import { useMedia } from './hooks/useMedia';
import { conversationName, isMessage } from './data';
import type { Conversation, FriendList, Message, User } from './types';

export function UserAvatar({ user, size = 36 }: { user?: User; size?: number }) {
  const { url } = useMedia(user?.profilePicture);
  const [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [url]);
  return <span className="ape-im-avatar" style={{ width: size, height: size, display: 'inline-flex', flexShrink: 0, borderRadius: '25%', background: '#0054fa', color: '#fff', alignItems: 'center', justifyContent: 'center', overflow: 'hidden' }}>
    {url && !failed ? <img src={url} alt={user?.username || 'Profile'} onError={() => setFailed(true)} style={{ width: '100%', height: '100%', objectFit: 'cover' }} /> : (user?.username || '?').slice(0, 2).toUpperCase()}
  </span>;
}

export function ConversationList({ conversations, selectedId, onSelect, isLoading, error, onRemove, allowRemoval = true }: {
  conversations: Conversation[]; selectedId?: string | null; onSelect: (conversation: Conversation) => void; isLoading?: boolean; error?: Error | null;
  onRemove?: (conversation: Conversation) => Promise<unknown> | void; allowRemoval?: boolean;
}) {
  const { user, client } = useApeIM();
  const [removing, setRemoving] = useState<string | null>(null);
  const [actionError, setActionError] = useState('');
  const remove = async (conversation: Conversation) => {
    setRemoving(conversation.id); setActionError('');
    try { if (onRemove) await onRemove(conversation); else await client.removeConversation(conversation.id); }
    catch (cause) { setActionError(cause instanceof Error ? cause.message : 'Conversation could not be removed'); }
    finally { setRemoving(null); }
  };
  if (isLoading && !conversations.length) return <p role="status">Loading conversations…</p>;
  if (error) return <p role="alert">{error.message}</p>;
  return <div className="ape-im-conversation-list" aria-label="Conversations">
    {!conversations.length && <p>No conversations yet.</p>}
    {actionError && <p role="alert">{actionError}</p>}
    {conversations.filter(Boolean).map(conversation => <div key={conversation.id} className="ape-im-conversation-row"><button type="button" aria-current={selectedId === conversation.id ? 'true' : undefined}
      className="ape-im-conversation-item" onClick={() => onSelect(conversation)}>
      <UserAvatar user={conversation.participants?.find(p => p?.userId !== user?.id)?.user} />
      <span><strong>{conversationName(conversation, user?.id)}</strong><span>{conversation.lastMessage?.content || 'Start a conversation'}</span></span>
      {!!conversation.unreadCount && <span aria-label={`${conversation.unreadCount} unread`}>{conversation.unreadCount}</span>}
    </button>{allowRemoval && <button type="button" className="ape-im-remove-conversation" disabled={!!removing}
      aria-label={`${conversation.isGroup ? 'Leave group' : 'Hide DM'} ${conversationName(conversation, user?.id)}. Shared history is kept.`}
      title={conversation.isGroup ? 'Leave this group and lose access. Shared history is kept.' : 'Hide this DM only for you. Shared history is kept.'}
      onClick={() => void remove(conversation)}>{removing === conversation.id ? 'Removing…' : conversation.isGroup ? 'Leave' : 'Hide'}</button>}</div>)}
  </div>;
}

export function Composer({ onSend, onTyping, disabled = false, placeholder = 'Message…' }: {
  onSend: (message: string) => Promise<void>; onTyping?: () => void; disabled?: boolean; placeholder?: string;
}) {
  const [draft, setDraft] = useState('');
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const send = async (event?: FormEvent) => {
    event?.preventDefault();
    if (disabled || pending || !draft.trim()) return;
    setPending(true); setError('');
    try { await onSend(draft.trim()); setDraft(''); }
    catch (cause) { setError(cause instanceof Error ? cause.message : 'Message was not sent'); }
    finally { setPending(false); }
  };
  return <form className="ape-im-composer" onSubmit={send}>
    <textarea aria-label="Message" placeholder={placeholder} value={draft} disabled={disabled || pending}
      onChange={event => { setDraft(event.target.value); onTyping?.(); }}
      onKeyDown={event => { if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) { event.preventDefault(); void send(); } }} />
    <button type="submit" disabled={disabled || pending || !draft.trim()}>{pending ? 'Sending…' : 'Send'}</button>
    {error && <p role="alert">{error}</p>}
  </form>;
}

function Attachment({ reference, audio = false }: { reference: string; audio?: boolean }) {
  const { url, error } = useMedia(reference);
  if (error) return <span>Attachment unavailable</span>;
  if (!url) return <span>Loading attachment…</span>;
  return audio ? <audio src={url} controls /> : <img src={url} alt="Message attachment" style={{ maxWidth: '100%', maxHeight: 320 }} />;
}
export function MessageContent({ message }: { message: Message }) {
  const voice = message as Message & { voiceMessage?: { audioUrl?: string } };
  if (message.messageType === 'voice' && voice.voiceMessage?.audioUrl) return <Attachment reference={voice.voiceMessage.audioUrl} audio />;
  if (message.messageType === 'image' || message.messageType === 'gif') return <Attachment reference={message.content} />;
  if (message.content.includes('[img:')) return <span style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>
    {message.content.split(/(\[img:[^\]]+\])/g).map((part, index) => {
      const image = /^\[img:([^\]]+)\]$/.exec(part);
      return image ? <Attachment key={index} reference={image[1]} /> : <span key={index}>{part}</span>;
    })}
  </span>;
  return <span style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{message.content}</span>;
}
export function Thread({ conversationId }: { conversationId: string | null }) {
  const { messages, isLoading, error, sendMessage, sendTyping, markAsRead } = useChat(conversationId);
  const { user } = useApeIM();
  useEffect(() => { if (conversationId) markAsRead(); }, [conversationId, messages.length, markAsRead]);
  if (!conversationId) return <p>Select a conversation.</p>;
  return <section className="ape-im-thread">
    {isLoading && <p role="status">Loading messages…</p>}
    {error && <p role="alert">{error.message}</p>}
    <div role="log" aria-label="Messages" className="ape-im-thread-messages">
      {messages.filter(isMessage).map(message => <article key={message.id} className={message.senderId === user?.id ? 'is-own' : ''}>
        <UserAvatar user={message.sender} size={28} />
        <div><strong>{message.sender?.username || 'Member'}</strong><MessageContent message={message} /></div>
      </article>)}
    </div>
    <Composer key={conversationId} onSend={sendMessage} onTyping={sendTyping} disabled={!user} />
  </section>;
}

/** Owner-scoped categories are persisted upstream and synchronize via events. */
export function FriendCategories() {
  const { client, sessionToken } = useApeIM();
  const [list, setList] = useState<FriendList>({ friends: [], categories: [] });
  const [name, setName] = useState('');
  const [error, setError] = useState('');
  useEffect(() => {
    let active = true;
    setList({ friends: [], categories: [] });
    if (!sessionToken) return;
    const load = () => void client.friends().then(value => { if (active) setList(value); }).catch(cause => { if (active) setError(String(cause)); });
    load();
    const unsubscribe = client.subscribe(event => {
      if (event.type === 'categories_updated' || event.type === 'friends_updated') setList(event.data);
      if (event.type === 'resync') load();
    });
    return () => { active = false; unsubscribe(); };
  }, [client, sessionToken]);
  const mutate = async (operation: () => Promise<unknown>) => {
    try { setError(''); await operation(); setList(await client.friends()); }
    catch (cause) { setError(cause instanceof Error ? cause.message : 'Category update failed'); }
  };
  return <section className="ape-im-categories" aria-label="Friend categories">
    <h2>Friend categories</h2>
    <form onSubmit={event => { event.preventDefault(); if (name.trim()) void mutate(async () => { await client.createCategory(name.trim()); setName(''); }); }}>
      <input aria-label="New category name" value={name} maxLength={50} onChange={event => setName(event.target.value)} />
      <button disabled={!sessionToken || !name.trim()}>Create category</button>
    </form>
    {list.categories.map(category => <div key={category.id}>
      <input aria-label={`Rename ${category.name}`} defaultValue={category.name} maxLength={50}
        onBlur={event => { if (event.target.value.trim() && event.target.value !== category.name) void mutate(() => client.updateCategory(category.id, { name: event.target.value.trim() })); }} />
      <button type="button" onClick={() => void mutate(() => client.deleteCategory(category.id))}>Remove category</button>
    </div>)}
    {list.friends.map(friend => <label key={friend.id}>
      {friend.friend?.username || 'Member'}
      <select value={friend.categoryId || ''} onChange={event => void mutate(() => client.assignCategory(friend.friendId, event.target.value || null))}>
        <option value="">Uncategorized</option>
        {list.categories.map(category => <option key={category.id} value={category.id}>{category.name}</option>)}
      </select>
    </label>)}
    {error && <p role="alert">{error}</p>}
  </section>;
}
