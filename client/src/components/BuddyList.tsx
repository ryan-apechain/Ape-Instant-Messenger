import { useState } from "react";
import { ChevronDown, ChevronRight, UserPlus, Search, Settings, LogOut } from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { RetroWindow } from "@/components/retro/RetroWindow";
import { RetroButton } from "@/components/retro/RetroButton";
import { RetroInput } from "@/components/retro/RetroInput";
import { StatusIndicator } from "@/components/retro/StatusIndicator";
import { ApeIcon } from "@/components/retro/AIMIcon";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { useAuth } from "@/contexts/AuthContext";
import { useTheme } from "@/contexts/ThemeContext";
import { cn } from "@/lib/utils";
import type { FriendWithUser, FriendCategory, User } from "@shared/schema";

interface BuddyListProps {
  onSelectUser: (user: User) => void;
  onOpenProfile: () => void;
  onOpenUserSearch: () => void;
  selectedUserId?: string;
}

interface CategoryGroup {
  category: FriendCategory | null;
  friends: FriendWithUser[];
  isExpanded: boolean;
}

export function BuddyList({
  onSelectUser,
  onOpenProfile,
  onOpenUserSearch,
  selectedUserId,
}: BuddyListProps) {
  const { user, logout } = useAuth();
  const { theme } = useTheme();
  const isDark = theme === "dark";
  const [searchQuery, setSearchQuery] = useState("");
  const [expandedCategories, setExpandedCategories] = useState<Set<string>>(
    new Set(["online", "offline", "uncategorized"])
  );

  const { data: friendsData } = useQuery<{ friends: FriendWithUser[]; categories: FriendCategory[] }>({
    queryKey: ["/api/friends"],
    enabled: !!user,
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

  const renderFriendItem = (friendData: FriendWithUser) => {
    const friend = friendData.friend;
    const isSelected = selectedUserId === friend.id;

    return (
      <button
        key={friend.id}
        onClick={() => onSelectUser(friend)}
        className={cn(
          "w-full flex items-center gap-2 px-2 py-1 text-left transition-none",
          isSelected
            ? isDark
              ? "bg-aim-blue/30"
              : "bg-aim-blue/20"
            : "hover:bg-black/5 dark:hover:bg-white/5"
        )}
        data-testid={`buddy-item-${friend.id}`}
      >
        <div className="relative flex-shrink-0">
          <Avatar className="w-8 h-8 border border-border">
            <AvatarImage src={friend.profilePicture || undefined} />
            <AvatarFallback className="text-[10px] bg-muted">
              {getInitials(friend.username)}
            </AvatarFallback>
          </Avatar>
          <div className="absolute -bottom-0.5 -right-0.5">
            <StatusIndicator status={friend.status as any || "offline"} size="sm" />
          </div>
        </div>
        <div className="flex-1 min-w-0">
          <div className="text-xs font-medium truncate">{friend.username || "Unknown"}</div>
          {friend.awayMessage && friend.status === "away" && (
            <div className="text-[10px] text-muted-foreground truncate italic font-comic">
              {friend.awayMessage}
            </div>
          )}
        </div>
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
            "w-full flex items-center gap-1 px-2 py-1 text-left font-bold text-xs",
            isDark ? "text-white/80" : "text-black/80"
          )}
          data-testid={`category-toggle-${categoryId}`}
        >
          {isExpanded ? (
            <ChevronDown className="w-3 h-3" />
          ) : (
            <ChevronRight className="w-3 h-3" />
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

  return (
    <RetroWindow
      title={`Buddy List - ${user?.username || "Guest"}`}
      icon={<ApeIcon size="sm" />}
      showControls={false}
      className="h-full flex flex-col"
    >
      <div className="flex flex-col h-full">
        <div className={cn(
          "p-2 border-b",
          isDark ? "border-[#404040] bg-[#2a2a2a]" : "border-[#c0c0c0] bg-[#f0f0f0]"
        )}>
          <div className="flex items-center gap-2 mb-2">
            <div className="relative flex-1">
              <Search className="absolute left-2 top-1/2 -translate-y-1/2 w-3 h-3 text-muted-foreground" />
              <RetroInput
                type="search"
                placeholder="Search buddies..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="pl-7 text-[11px]"
                data-testid="input-buddy-search"
              />
            </div>
          </div>
          <div className="flex items-center gap-1">
            <RetroButton
              size="sm"
              onClick={onOpenUserSearch}
              className="flex-1"
              data-testid="button-add-buddy"
            >
              <UserPlus className="w-3 h-3" />
              Add Buddy
            </RetroButton>
            <RetroButton
              size="sm"
              onClick={onOpenProfile}
              data-testid="button-open-profile"
            >
              <Settings className="w-3 h-3" />
            </RetroButton>
            <RetroButton
              size="sm"
              onClick={logout}
              data-testid="button-logout"
            >
              <LogOut className="w-3 h-3" />
            </RetroButton>
          </div>
        </div>

        <div className={cn(
          "flex-1 overflow-y-auto retro-scrollbar",
          isDark ? "bg-[#1a1a1a]" : "bg-white"
        )}>
          {renderCategory("Online", "online", onlineFriends)}
          {renderCategory("Offline", "offline", offlineFriends)}
        </div>

        <div className={cn(
          "p-2 border-t flex items-center gap-2",
          isDark ? "border-[#404040] bg-[#2a2a2a]" : "border-[#c0c0c0] bg-[#f0f0f0]"
        )}>
          <div className="relative">
            <Avatar className="w-8 h-8 border border-border">
              <AvatarImage src={user?.profilePicture || undefined} />
              <AvatarFallback className="text-[10px] bg-muted">
                {getInitials(user?.username)}
              </AvatarFallback>
            </Avatar>
            <div className="absolute -bottom-0.5 -right-0.5">
              <StatusIndicator status={user?.status as any || "online"} size="sm" />
            </div>
          </div>
          <div className="flex-1 min-w-0">
            <div className="text-xs font-bold truncate">{user?.username || "Guest"}</div>
            {user?.awayMessage && (
              <div className="text-[10px] text-muted-foreground truncate italic">
                {user.awayMessage}
              </div>
            )}
          </div>
        </div>
      </div>
    </RetroWindow>
  );
}
