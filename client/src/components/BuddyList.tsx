import { useState } from "react";
import { ChevronDown, ChevronRight, UserPlus, Users, Search, Settings, LogOut, Check, X, Sparkles, MessageCircle, Shield } from "lucide-react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { RetroWindow } from "@/components/retro/RetroWindow";
import { RetroButton } from "@/components/retro/RetroButton";
import { RetroInput } from "@/components/retro/RetroInput";
import { StatusIndicator } from "@/components/retro/StatusIndicator";
import { ApeIcon } from "@/components/retro/AIMIcon";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { useAuth } from "@/contexts/AuthContext";
import { useTheme } from "@/contexts/ThemeContext";
import { cn } from "@/lib/utils";
import { apiRequest, queryClient, getQueryFn } from "@/lib/queryClient";
import type { FriendWithUser, FriendCategory, User, Friend, ConversationWithDetails } from "@shared/schema";

interface PendingFriendRequest extends Friend {
  requester: User;
}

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

interface CategoryGroup {
  category: FriendCategory | null;
  friends: FriendWithUser[];
  isExpanded: boolean;
}

export function BuddyList({
  onSelectUser,
  onSelectGroupChat,
  onOpenProfile,
  onOpenUserSearch,
  onOpenGroupChat,
  onOpenTokenGated,
  onOpenDirectory,
  selectedUserId,
  selectedConversationId,
}: BuddyListProps) {
  const { user, logout } = useAuth();
  const { theme } = useTheme();
  const isDark = theme === "dark";
  const [searchQuery, setSearchQuery] = useState("");
  const [expandedCategories, setExpandedCategories] = useState<Set<string>>(
    new Set(["online", "offline", "uncategorized", "pending", "suggested", "groups"])
  );

  const { data: friendsData } = useQuery<{ friends: FriendWithUser[]; categories: FriendCategory[] }>({
    queryKey: ["/api/friends"],
    queryFn: getQueryFn({ on401: "returnNull" }),
    enabled: !!user,
  });

  const { data: pendingRequests = [] } = useQuery<PendingFriendRequest[]>({
    queryKey: ["/api/friends/pending"],
    queryFn: getQueryFn({ on401: "returnNull" }),
    enabled: !!user,
    refetchInterval: 10000,
  });

  const { data: suggestedBuddies = [] } = useQuery<User[]>({
    queryKey: ["/api/users/suggested"],
    queryFn: getQueryFn({ on401: "returnNull" }),
    enabled: !!user,
    refetchInterval: 60000, // Refresh every minute
  });

  const { data: conversations = [] } = useQuery<ConversationWithDetails[]>({
    queryKey: ["/api/conversations"],
    queryFn: getQueryFn({ on401: "returnNull" }),
    enabled: !!user,
    refetchInterval: 30000,
  });

  // Filter to only group conversations
  const groupConversations = conversations.filter(c => c.isGroup);

  const addFriendMutation = useMutation({
    mutationFn: async (friendId: string) => {
      return apiRequest("POST", "/api/friends", { friendId });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/friends"] });
      queryClient.invalidateQueries({ queryKey: ["/api/users/suggested"] });
    },
  });

  const acceptFriendMutation = useMutation({
    mutationFn: async (requesterId: string) => {
      return apiRequest("POST", `/api/friends/${requesterId}/accept`);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/friends"] });
      queryClient.invalidateQueries({ queryKey: ["/api/friends/pending"] });
    },
  });

  const rejectFriendMutation = useMutation({
    mutationFn: async (requesterId: string) => {
      return apiRequest("DELETE", `/api/friends/${requesterId}`);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/friends/pending"] });
    },
  });

  const friends = friendsData?.friends || [];
  const categories = friendsData?.categories || [];

  const filteredFriends = friends.filter((f) =>
    f.friend.username?.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const onlineFriends = filteredFriends.filter(
    (f) => f.friend.status === "online" || f.friend.status === "away"
  );
  const offlineFriends = filteredFriends.filter(
    (f) => f.friend.status === "offline" || f.friend.status === "busy"
  );

  const toggleCategory = (categoryId: string) => {
    setExpandedCategories((prev) => {
      const next = new Set(prev);
      if (next.has(categoryId)) {
        next.delete(categoryId);
      } else {
        next.add(categoryId);
      }
      return next;
    });
  };

  const getInitials = (username?: string | null) => {
    if (!username) return "?";
    return username.slice(0, 2).toUpperCase();
  };

  // Create a map of friend ID to unread count from non-group conversations
  const friendUnreadMap = new Map<string, number>();
  conversations.forEach((conv) => {
    if (!conv.isGroup && conv.unreadCount && conv.unreadCount > 0) {
      const otherUser = conv.participants.find(p => p.userId !== user?.id);
      if (otherUser) {
        friendUnreadMap.set(otherUser.userId, conv.unreadCount);
      }
    }
  });

  const renderFriendItem = (friendData: FriendWithUser) => {
    const friend = friendData.friend;
    const isSelected = selectedUserId === friend.id;
    const unreadCount = friendUnreadMap.get(friend.id) || 0;

    return (
      <button
        key={friend.id}
        onClick={() => onSelectUser(friend)}
        className={cn(
          "w-full flex items-center gap-2 md:gap-2 gap-3 px-2 md:px-2 px-3 py-2 md:py-1 text-left transition-none",
          isSelected
            ? isDark
              ? "bg-aim-blue/30"
              : "bg-aim-blue/20"
            : "hover:bg-black/5 dark:hover:bg-white/5"
        )}
        data-testid={`buddy-item-${friend.id}`}
      >
        <div className="relative flex-shrink-0">
          <Avatar 
            className="w-10 h-10 md:w-8 md:h-8 border border-border"
            isNftVerified={!!friend.nftPfpContract}
          >
            <AvatarImage src={friend.profilePicture || undefined} />
            <AvatarFallback className="text-xs md:text-[10px] bg-muted">
              {getInitials(friend.username)}
            </AvatarFallback>
          </Avatar>
          <div className="absolute -bottom-0.5 -right-0.5">
            <StatusIndicator status={friend.status as any || "offline"} size="sm" />
          </div>
        </div>
        <div className="flex-1 min-w-0">
          <div className="text-sm md:text-xs font-medium truncate">{friend.username || "Unknown"}</div>
          {friend.awayMessage && friend.status === "away" && (
            <div className="text-xs md:text-[10px] text-muted-foreground truncate italic font-comic">
              {friend.awayMessage}
            </div>
          )}
        </div>
        {unreadCount > 0 && (
          <div 
            className="min-w-[18px] h-[18px] px-1.5 rounded-full bg-[#1D3FE7] text-white text-[10px] font-bold flex items-center justify-center"
            data-testid={`unread-count-friend-${friend.id}`}
          >
            {unreadCount > 99 ? "99+" : unreadCount}
          </div>
        )}
      </button>
    );
  };

  const renderCategory = (
    title: string,
    categoryId: string,
    friendsList: FriendWithUser[],
    count?: number
  ) => {
    const isExpanded = expandedCategories.has(categoryId);
    const displayCount = count !== undefined ? count : friendsList.length;

    return (
      <div key={categoryId} className="mb-1">
        <button
          onClick={() => toggleCategory(categoryId)}
          className={cn(
            "w-full flex items-center gap-1 px-2 md:px-2 px-3 py-2 md:py-1 text-left font-bold text-sm md:text-xs",
            isDark ? "text-white/80" : "text-black/80"
          )}
          data-testid={`category-toggle-${categoryId}`}
        >
          {isExpanded ? (
            <ChevronDown className="w-4 h-4 md:w-3 md:h-3" />
          ) : (
            <ChevronRight className="w-4 h-4 md:w-3 md:h-3" />
          )}
          <span>{title}</span>
          <span className="text-muted-foreground">({displayCount})</span>
        </button>
        {isExpanded && (
          <div className="ml-2">{friendsList.map(renderFriendItem)}</div>
        )}
      </div>
    );
  };

  const renderPendingRequestItem = (request: PendingFriendRequest) => {
    const requester = request.requester;

    return (
      <div
        key={request.id}
        className={cn(
          "w-full flex items-center gap-2 md:gap-2 gap-3 px-2 md:px-2 px-3 py-2 md:py-1",
          "hover:bg-black/5 dark:hover:bg-white/5"
        )}
        data-testid={`pending-request-${requester.id}`}
      >
        <div className="relative flex-shrink-0">
          <Avatar 
            className="w-10 h-10 md:w-8 md:h-8 border border-border"
            isNftVerified={!!requester.nftPfpContract}
          >
            <AvatarImage src={requester.profilePicture || undefined} />
            <AvatarFallback className="text-xs md:text-[10px] bg-muted">
              {getInitials(requester.username)}
            </AvatarFallback>
          </Avatar>
        </div>
        <div className="flex-1 min-w-0">
          <div className="text-sm md:text-xs font-medium truncate">{requester.username || "Unknown"}</div>
          <div className="text-xs md:text-[10px] text-muted-foreground">wants to be your buddy</div>
        </div>
        <div className="flex items-center gap-2 md:gap-1">
          <RetroButton
            size="sm"
            onClick={() => acceptFriendMutation.mutate(requester.id)}
            disabled={acceptFriendMutation.isPending}
            className="p-1 min-h-[36px] min-w-[36px] md:min-h-0 md:min-w-0 md:h-6 md:w-6"
            data-testid={`button-accept-${requester.id}`}
          >
            <Check className="w-4 h-4 md:w-3 md:h-3 text-green-500" />
          </RetroButton>
          <RetroButton
            size="sm"
            onClick={() => rejectFriendMutation.mutate(requester.id)}
            disabled={rejectFriendMutation.isPending}
            className="p-1 min-h-[36px] min-w-[36px] md:min-h-0 md:min-w-0 md:h-6 md:w-6"
            data-testid={`button-reject-${requester.id}`}
          >
            <X className="w-4 h-4 md:w-3 md:h-3 text-red-500" />
          </RetroButton>
        </div>
      </div>
    );
  };

  const renderPendingRequests = () => {
    if (pendingRequests.length === 0) return null;

    const isExpanded = expandedCategories.has("pending");

    return (
      <div className="mb-1">
        <button
          onClick={() => toggleCategory("pending")}
          className={cn(
            "w-full flex items-center gap-1 px-2 md:px-2 px-3 py-2 md:py-1 text-left font-bold text-sm md:text-xs",
            isDark ? "text-yellow-400" : "text-yellow-600"
          )}
          data-testid="category-toggle-pending"
        >
          {isExpanded ? (
            <ChevronDown className="w-4 h-4 md:w-3 md:h-3" />
          ) : (
            <ChevronRight className="w-4 h-4 md:w-3 md:h-3" />
          )}
          <span>Friend Requests</span>
          <span className="text-muted-foreground">({pendingRequests.length})</span>
        </button>
        {isExpanded && (
          <div className="ml-2">{pendingRequests.map(renderPendingRequestItem)}</div>
        )}
      </div>
    );
  };

  const renderSuggestedBuddyItem = (buddy: User) => {
    return (
      <div
        key={buddy.id}
        className={cn(
          "w-full flex items-center gap-2 md:gap-2 gap-3 px-2 md:px-2 px-3 py-2 md:py-1",
          "hover:bg-black/5 dark:hover:bg-white/5"
        )}
        data-testid={`suggested-buddy-${buddy.id}`}
      >
        <div className="relative flex-shrink-0">
          <Avatar 
            className="w-10 h-10 md:w-8 md:h-8 border border-border"
            isNftVerified={!!buddy.nftPfpContract}
          >
            <AvatarImage src={buddy.profilePicture || undefined} />
            <AvatarFallback className="text-xs md:text-[10px] bg-muted">
              {getInitials(buddy.username)}
            </AvatarFallback>
          </Avatar>
          <div className="absolute -bottom-0.5 -right-0.5">
            <StatusIndicator status={buddy.status as any || "offline"} size="sm" />
          </div>
        </div>
        <div className="flex-1 min-w-0">
          <div className="text-sm md:text-xs font-medium truncate">{buddy.username || "Unknown"}</div>
          {buddy.awayMessage && (
            <div className="text-xs md:text-[10px] text-muted-foreground truncate italic">
              {buddy.awayMessage}
            </div>
          )}
        </div>
        <RetroButton
          size="sm"
          onClick={() => addFriendMutation.mutate(buddy.id)}
          disabled={addFriendMutation.isPending}
          className="p-1 min-h-[36px] min-w-[36px] md:min-h-0 md:min-w-0 md:h-6"
          data-testid={`button-add-buddy-${buddy.id}`}
        >
          <UserPlus className="w-4 h-4 md:w-3 md:h-3" />
        </RetroButton>
      </div>
    );
  };

  const renderGroupChats = () => {
    if (groupConversations.length === 0) return null;

    const isExpanded = expandedCategories.has("groups");

    return (
      <div className="mb-1">
        <button
          onClick={() => toggleCategory("groups")}
          className={cn(
            "w-full flex items-center gap-1 px-2 md:px-2 px-3 py-2 md:py-1 text-left font-bold text-sm md:text-xs",
            isDark ? "text-blue-400" : "text-blue-600"
          )}
          data-testid="category-toggle-groups"
        >
          {isExpanded ? (
            <ChevronDown className="w-4 h-4 md:w-3 md:h-3" />
          ) : (
            <ChevronRight className="w-4 h-4 md:w-3 md:h-3" />
          )}
          <MessageCircle className="w-4 h-4 md:w-3 md:h-3" />
          <span>Group Chats</span>
          <span className="text-muted-foreground">({groupConversations.length})</span>
        </button>
        {isExpanded && (
          <div className="ml-2">
            {groupConversations.map((conv) => {
              const otherParticipants = conv.participants
                .filter(p => p.userId !== user?.id)
                .map(p => p.user);
              const title = conv.name || otherParticipants.map(u => u.username).join(", ");
              const isSelected = selectedConversationId === conv.id;

              return (
                <button
                  key={conv.id}
                  onClick={() => onSelectGroupChat?.(conv)}
                  className={cn(
                    "w-full flex items-center gap-2 px-3 md:px-2 py-3 md:py-1.5 rounded-sm transition-colors",
                    isSelected
                      ? isDark ? "bg-[#3a3a3a]" : "bg-[#d0d0d0]"
                      : isDark ? "hover:bg-[#2a2a2a]" : "hover:bg-[#e8e8e8]"
                  )}
                  data-testid={`button-group-${conv.id}`}
                >
                  <div className="flex -space-x-1">
                    {otherParticipants.slice(0, 2).map((p) => (
                      <Avatar 
                        key={p.id}
                        className="w-6 h-6 border border-background"
                      >
                        <AvatarImage src={p.profilePicture || undefined} />
                        <AvatarFallback className="text-[8px] bg-muted">
                          {getInitials(p.username)}
                        </AvatarFallback>
                      </Avatar>
                    ))}
                    {otherParticipants.length > 2 && (
                      <div className="w-6 h-6 rounded-full bg-muted flex items-center justify-center text-[8px] border border-background">
                        +{otherParticipants.length - 2}
                      </div>
                    )}
                  </div>
                  <div className="flex-1 min-w-0 text-left">
                    <div className="text-sm md:text-xs font-medium truncate">{title}</div>
                    <div className="text-xs md:text-[10px] text-muted-foreground">
                      {otherParticipants.length + 1} members
                    </div>
                  </div>
                  {(conv.unreadCount ?? 0) > 0 && (
                    <div 
                      className="min-w-[18px] h-[18px] px-1.5 rounded-full bg-[#1D3FE7] text-white text-[10px] font-bold flex items-center justify-center"
                      data-testid={`unread-count-${conv.id}`}
                    >
                      {(conv.unreadCount ?? 0) > 99 ? "99+" : conv.unreadCount}
                    </div>
                  )}
                </button>
              );
            })}
          </div>
        )}
      </div>
    );
  };

  const renderSuggestedBuddies = () => {
    if (suggestedBuddies.length === 0) return null;

    const isExpanded = expandedCategories.has("suggested");

    return (
      <div className="mb-1">
        <button
          onClick={() => toggleCategory("suggested")}
          className={cn(
            "w-full flex items-center gap-1 px-2 md:px-2 px-3 py-2 md:py-1 text-left font-bold text-sm md:text-xs",
            isDark ? "text-purple-400" : "text-purple-600"
          )}
          data-testid="category-toggle-suggested"
        >
          {isExpanded ? (
            <ChevronDown className="w-4 h-4 md:w-3 md:h-3" />
          ) : (
            <ChevronRight className="w-4 h-4 md:w-3 md:h-3" />
          )}
          <Sparkles className="w-4 h-4 md:w-3 md:h-3" />
          <span>Suggested Buddies</span>
          <span className="text-muted-foreground">({suggestedBuddies.length})</span>
        </button>
        {isExpanded && (
          <div className="ml-2">{suggestedBuddies.map(renderSuggestedBuddyItem)}</div>
        )}
      </div>
    );
  };

  return (
    <RetroWindow
      title={`Buddy List - ${user?.username || "Guest"}`}
      icon={<ApeIcon size="sm" />}
      showControls={false}
      className="h-full flex flex-col"
    >
      <div className="flex flex-col h-full">
        <div className={cn(
          "p-2 md:p-2 p-3 border-b",
          isDark ? "border-[#404040] bg-[#2a2a2a]" : "border-[#c0c0c0] bg-[#f0f0f0]"
        )}>
          <div className="flex items-center gap-2 mb-2">
            <div className="relative flex-1">
              <Search className="absolute left-2 top-1/2 -translate-y-1/2 w-4 h-4 md:w-3 md:h-3 text-muted-foreground" />
              <RetroInput
                type="search"
                placeholder="Search buddies..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="pl-8 md:pl-7 text-sm md:text-[11px] h-10 md:h-auto"
                data-testid="input-buddy-search"
              />
            </div>
          </div>
          <div className="grid grid-cols-4 gap-1">
            <RetroButton
              size="sm"
              onClick={onOpenUserSearch}
              className="flex flex-col items-center justify-center gap-0.5 px-1 py-1.5 min-w-0"
              data-testid="button-add-buddy"
            >
              <UserPlus className="w-3.5 h-3.5 shrink-0" />
              <span className="text-[9px] leading-tight truncate">Add</span>
            </RetroButton>
            <RetroButton
              size="sm"
              onClick={onOpenGroupChat}
              className="flex flex-col items-center justify-center gap-0.5 px-1 py-1.5 min-w-0"
              data-testid="button-group-chat"
            >
              <Users className="w-3.5 h-3.5 shrink-0" />
              <span className="text-[9px] leading-tight truncate">Group</span>
            </RetroButton>
            <RetroButton
              size="sm"
              onClick={onOpenTokenGated}
              className="flex flex-col items-center justify-center gap-0.5 px-1 py-1.5 min-w-0"
              data-testid="button-token-gated"
            >
              <Shield className="w-3.5 h-3.5 shrink-0" />
              <span className="text-[9px] leading-tight truncate">Gated</span>
            </RetroButton>
            <RetroButton
              size="sm"
              onClick={onOpenDirectory}
              className="flex flex-col items-center justify-center gap-0.5 px-1 py-1.5 min-w-0"
              data-testid="button-user-directory"
            >
              <Users className="w-3.5 h-3.5 shrink-0" />
              <span className="text-[9px] leading-tight truncate">Directory</span>
            </RetroButton>
          </div>
        </div>

        <div className={cn(
          "flex-1 overflow-y-auto retro-scrollbar",
          isDark ? "bg-[#1a1a1a]" : "bg-white"
        )}>
          {renderPendingRequests()}
          {renderGroupChats()}
          {renderCategory("Online", "online", onlineFriends)}
          {renderCategory("Offline", "offline", offlineFriends)}
          {renderSuggestedBuddies()}
        </div>

        <div className={cn(
          "p-2 md:p-2 p-3 border-t flex items-center gap-2 md:gap-2 gap-3",
          isDark ? "border-[#404040] bg-[#2a2a2a]" : "border-[#c0c0c0] bg-[#f0f0f0]"
        )}>
          <div className="relative">
            <Avatar 
              className="w-10 h-10 md:w-8 md:h-8 border border-border"
              isNftVerified={!!user?.nftPfpContract}
            >
              <AvatarImage src={user?.profilePicture || undefined} />
              <AvatarFallback className="text-xs md:text-[10px] bg-muted">
                {getInitials(user?.username)}
              </AvatarFallback>
            </Avatar>
            <div className="absolute -bottom-0.5 -right-0.5">
              <StatusIndicator status={user?.status as any || "online"} size="sm" />
            </div>
          </div>
          <div className="flex-1 min-w-0">
            <div className="text-sm md:text-xs font-bold truncate">{user?.username || "Guest"}</div>
            {user?.awayMessage && (
              <div className="text-xs md:text-[10px] text-muted-foreground truncate italic">
                {user.awayMessage}
              </div>
            )}
          </div>
          <RetroButton
            size="sm"
            onClick={onOpenProfile}
            className="min-h-[36px] min-w-[36px] md:min-h-0 md:min-w-0"
            data-testid="button-open-profile"
            title="Settings"
          >
            <Settings className="w-4 h-4 md:w-3 md:h-3" />
          </RetroButton>
          <RetroButton
            size="sm"
            onClick={logout}
            className="min-h-[36px] min-w-[36px] md:min-h-0 md:min-w-0"
            data-testid="button-logout"
            title="Logout"
          >
            <LogOut className="w-4 h-4 md:w-3 md:h-3" />
          </RetroButton>
        </div>
      </div>
    </RetroWindow>
  );
}
