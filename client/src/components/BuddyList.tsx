import { useState } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { Check, LogOut, Plus, Search, Settings, Shield, UserPlus, Users, X } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { useToast } from "@/hooks/use-toast";
import { apiRequest, getQueryFn, queryClient } from "@/lib/queryClient";
import { conversationName, displayName, matchesConversation, messagePreview } from "@/lib/chatPresentation";
import { MemberAvatar } from "@/components/chat/MemberAvatar";
import type { ConversationWithDetails, Friend, FriendCategory, FriendWithUser, User } from "@shared/schema";

interface BuddyListProps {
  onSelectUser: (user: User) => void;
  onSelectGroupChat?: (conversation: ConversationWithDetails) => void;
  onOpenProfile: () => void;
  onOpenUserSearch: () => void;
  onOpenGroupChat: () => void;
  onOpenTokenGated: () => void;
  onOpenDirectory: () => void;
  selectedUserId?: string;
  selectedConversationId?: string;
}

export function BuddyList(props: BuddyListProps) {
  const { user, logout } = useAuth();
  const { toast } = useToast();
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<"all" | "people" | "groups">("all");
  const { data: friendsData, isError: friendsError, refetch: retryFriends } = useQuery<{ friends: FriendWithUser[]; categories: FriendCategory[] }>({
    queryKey: ["/api/friends"], queryFn: getQueryFn({ on401: "throw" }), enabled: !!user,
  });
  const { data: pending = [], isError: requestsError, refetch: retryRequests } = useQuery<(Friend & { requester: User })[]>({
    queryKey: ["/api/friends/pending"], queryFn: getQueryFn({ on401: "throw" }), enabled: !!user, refetchInterval: 10000,
  });
  const { data: suggested = [] } = useQuery<User[]>({
    queryKey: ["/api/users/suggested"], queryFn: getQueryFn({ on401: "throw" }), enabled: !!user, refetchInterval: 60000,
  });
  const { data: conversations = [], isLoading, isError, refetch } = useQuery<ConversationWithDetails[]>({
    queryKey: ["/api/conversations"], queryFn: getQueryFn({ on401: "throw" }), enabled: !!user, refetchInterval: 30000,
  });
  const friendAction = useMutation({
    mutationFn: async ({ id, action }: { id: string; action: "add" | "accept" | "reject" }) => {
      return action === "add" ? apiRequest("POST", "/api/friends", { friendId: id })
        : apiRequest(action === "accept" ? "POST" : "DELETE", `/api/friends/${id}${action === "accept" ? "/accept" : ""}`);
    },
    onSuccess: () => {
      ["/api/friends", "/api/friends/pending", "/api/users/suggested"].forEach(key => queryClient.invalidateQueries({ queryKey: [key] }));
    },
    onError: (error: Error) => toast({ title: "Could not update connection", description: error.message, variant: "destructive" }),
  });
  const friends = friendsData?.friends || [];
  const normalized = search.trim().toLowerCase();
  const matchesUser = (member: User) => `${displayName(member)} ${member.walletAddress}`.toLowerCase().includes(normalized);
  const visible = (conversations || []).filter(c =>
    (filter === "all" || (filter === "groups" ? c.isGroup : !c.isGroup)) && matchesConversation(c, search, user?.id));
  const friendsWithoutChat = filter === "groups" ? [] : friends.filter(f =>
    matchesUser(f.friend) && !(conversations || []).some(c => !c.isGroup && c.participants.some(p => p.userId === f.friend.id)));
  const openConversation = (conversation: ConversationWithDetails) => {
    if (conversation.isGroup) props.onSelectGroupChat?.(conversation);
    else {
      const other = conversation.participants.find(p => p.userId !== user?.id)?.user;
      if (other) props.onSelectUser(other);
    }
  };
  const renderPerson = (person: User, action?: "add" | "request") => <div key={person.id} className="ape-chat__connection">
    <button className="ape-chat__conversation" onClick={() => props.onSelectUser(person)} data-testid={`buddy-item-${person.id}`} aria-current={props.selectedUserId === person.id ? "true" : undefined}>
      <MemberAvatar user={person} className="ape-chat__avatar--small" />
      <div className="ape-chat__conversation-main">
        <div className="ape-chat__conversation-name">{displayName(person)}</div>
        <div className="ape-chat__conversation-preview">{action === "request" ? "Wants to connect" : person.awayMessage || person.status}</div>
      </div>
    </button>
    {action && <div className="ape-chat__connection-actions">
      <button className="ape-chat__icon-button" aria-label={action === "add" ? `Add ${displayName(person)}` : `Accept ${displayName(person)}`} disabled={friendAction.isPending}
        data-testid={`button-${action === "add" ? "add-buddy" : "accept"}-${person.id}`}
        onClick={() => friendAction.mutate({ id: person.id, action: action === "add" ? "add" : "accept" })}>
        {action === "add" ? <UserPlus size={16} /> : <Check size={16} />}
      </button>
      {action === "request" && <button className="ape-chat__icon-button" aria-label={`Decline ${displayName(person)}`} disabled={friendAction.isPending} data-testid={`button-reject-${person.id}`} onClick={() => friendAction.mutate({ id: person.id, action: "reject" })}><X size={16} /></button>}
    </div>}
  </div>;

  return <aside className="ape-chat__sidebar" aria-label="Inbox and contacts">
    <div className="ape-chat__sidebar-head">
      <div className="ape-chat__eyebrow">Your corner of the chain</div>
      <h1 className="ape-chat__section-title">Messages</h1>
      <label className="ape-chat__search">
        <Search className="ape-chat__search-icon" size={16} aria-hidden="true" />
        <input type="search" placeholder="Search people, groups..." aria-label="Search conversations and contacts" value={search} onChange={e => setSearch(e.target.value)} data-testid="input-buddy-search" />
      </label>
    </div>
    <div className="ape-chat__tabs" role="group" aria-label="Conversation filters">
      {(["all", "people", "groups"] as const).map(tab => <button key={tab} className={`ape-chat__tab ${filter === tab ? "is-active" : ""}`} aria-pressed={filter === tab} onClick={() => setFilter(tab)}>{tab === "all" ? "All" : tab === "people" ? "People" : "Groups"}</button>)}
    </div>
    <div className="ape-chat__inbox-actions">
      <button onClick={props.onOpenUserSearch} data-testid="button-add-buddy"><UserPlus size={14} /> Add</button>
      <button onClick={props.onOpenGroupChat} data-testid="button-group-chat"><Plus size={14} /> Group</button>
      <button onClick={props.onOpenTokenGated} data-testid="button-token-gated"><Shield size={14} /> Gated</button>
      <button onClick={props.onOpenDirectory} data-testid="button-user-directory"><Users size={14} /> Explore</button>
    </div>
    <div className="ape-chat__inbox-scroll">
      {(isError || friendsError || requestsError) && <div className="ape-chat__empty" role="alert">Could not load {isError ? "conversations" : friendsError ? "contacts" : "requests"}. <button onClick={() => { refetch(); retryFriends(); retryRequests(); }}>Try again</button></div>}
      {isLoading && <p className="ape-chat__empty" role="status">Loading conversations…</p>}
      {!!pending?.length && filter !== "groups" && <section aria-label="Connection requests">
        <h2 className="ape-chat__list-label">Connection requests · {pending.length}</h2>
        {pending.filter(r => matchesUser(r.requester)).map(request => renderPerson(request.requester, "request"))}
      </section>}
      <div className="ape-chat__list-label"><span>Recent conversations</span><span>{visible.length} chats</span></div>
      <div className="ape-chat__conversation-list">
        {visible.map(conversation => {
          const other = conversation.participants.find(p => p.userId !== user?.id)?.user;
          const selected = props.selectedConversationId === conversation.id || (!conversation.isGroup && other?.id === props.selectedUserId);
          const date = new Date(conversation.lastMessageAt);
          return <button key={conversation.id} className={`ape-chat__conversation ${selected ? "is-selected" : ""}`}
            aria-current={selected ? "true" : undefined} onClick={() => openConversation(conversation)} data-testid={`button-conversation-${conversation.id}`}>
            <div className="ape-chat__avatar-wrap">
              {conversation.isGroup ? <div className="ape-chat__avatar ape-chat__avatar--small group-avatar">{conversation.isTokenGated ? <Shield size={20} /> : <Users size={20} />}</div> : <MemberAvatar user={other} className="ape-chat__avatar--small" />}
              {!conversation.isGroup && <i className={`ape-chat__presence ${other?.status === "online" ? "" : other?.status === "away" ? "ape-chat__presence--away" : "ape-chat__presence--offline"}`} />}
            </div>
            <div className="ape-chat__conversation-main">
              <div className="ape-chat__conversation-top">
                <span className="ape-chat__conversation-name">{conversationName(conversation, user?.id)}</span>
                <time className="ape-chat__conversation-time" dateTime={Number.isNaN(+date) ? undefined : date.toISOString()}>{Number.isNaN(+date) ? "" : date.toLocaleDateString(undefined, { month: "short", day: "numeric" })}</time>
              </div>
              <div className="ape-chat__conversation-bottom">
                <span className="ape-chat__conversation-preview">{messagePreview(conversation)}</span>
                {!!conversation.unreadCount && <span className="ape-chat__unread" aria-label={`${conversation.unreadCount} unread messages`}>{conversation.unreadCount > 99 ? "99+" : conversation.unreadCount}</span>}
              </div>
            </div>
          </button>;
        })}
      </div>
      {!isLoading && !isError && visible.length === 0 && <p className="ape-chat__empty">{search ? "No matching conversations." : filter === "groups" ? "No groups yet. Create a group to bring your people together." : "Your next conversation starts here. Add a contact or explore the directory."}</p>}
      {!!friendsWithoutChat.length && <section aria-label="Contacts">
        <h2 className="ape-chat__list-label">Contacts</h2>{friendsWithoutChat.map(f => renderPerson(f.friend))}
      </section>}
      {filter !== "groups" && !!suggested?.filter(matchesUser).length && <section aria-label="Suggested contacts">
        <h2 className="ape-chat__list-label">Discover people</h2>{suggested.filter(matchesUser).map(person => renderPerson(person, "add"))}
      </section>}
    </div>
    <div className="ape-chat__sidebar-foot">
      <span><i className="ape-chat__presence" />{friends.filter(f => f.friend.status === "online").length} contacts online</span>
      <div className="flex items-center gap-1">
        <button className="ape-chat__icon-button" aria-label="Edit your profile" title="Profile settings" onClick={props.onOpenProfile} data-testid="button-open-profile"><Settings size={16} /></button>
        <button className="ape-chat__icon-button" aria-label="Sign out" title="Sign out" onClick={logout} data-testid="button-logout"><LogOut size={16} /></button>
      </div>
    </div>
  </aside>;
}
