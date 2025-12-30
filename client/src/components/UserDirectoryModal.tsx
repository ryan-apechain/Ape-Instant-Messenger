import { useState, useEffect, useRef } from "react";
import { Search, UserPlus, Check, Users } from "lucide-react";
import { useInfiniteQuery, useMutation } from "@tanstack/react-query";
import { RetroWindow } from "@/components/retro/RetroWindow";
import { RetroButton } from "@/components/retro/RetroButton";
import { RetroInput } from "@/components/retro/RetroInput";
import { StatusIndicator } from "@/components/retro/StatusIndicator";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { useAuth } from "@/contexts/AuthContext";
import { useTheme } from "@/contexts/ThemeContext";
import { useToast } from "@/hooks/use-toast";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { cn } from "@/lib/utils";
import type { User } from "@shared/schema";

interface UserDirectoryModalProps {
  isOpen: boolean;
  onClose: () => void;
}

interface DirectoryResponse {
  users: User[];
  nextCursor?: string;
}

export function UserDirectoryModal({ isOpen, onClose }: UserDirectoryModalProps) {
  const { user } = useAuth();
  const { theme } = useTheme();
  const { toast } = useToast();
  const isDark = theme === "dark";
  const [searchQuery, setSearchQuery] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchQuery);
    }, 300);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  const {
    data,
    fetchNextPage,
    hasNextPage,
    isFetchingNextPage,
    isLoading,
  } = useInfiniteQuery<DirectoryResponse>({
    queryKey: ["/api/users/directory", debouncedSearch],
    queryFn: async ({ pageParam }) => {
      const sessionToken = localStorage.getItem("ape_im_session_token");
      const params = new URLSearchParams();
      if (debouncedSearch) params.set("q", debouncedSearch);
      if (pageParam) params.set("cursor", pageParam as string);
      params.set("limit", "50");
      
      const res = await fetch(`/api/users/directory?${params.toString()}`, {
        headers: sessionToken ? { "x-session-token": sessionToken } : {},
        credentials: "include",
      });
      if (!res.ok) throw new Error("Failed to fetch directory");
      return res.json();
    },
    getNextPageParam: (lastPage) => lastPage.nextCursor,
    initialPageParam: undefined as string | undefined,
    enabled: isOpen,
  });

  const allUsers = data?.pages.flatMap((page) => page.users) || [];

  const addFriendMutation = useMutation({
    mutationFn: async (friendId: string) => {
      const res = await apiRequest("POST", "/api/friends", { friendId });
      return res.json();
    },
    onSuccess: () => {
      toast({
        title: "Friend request sent",
        description: "They will appear in your buddy list once they accept.",
      });
      queryClient.invalidateQueries({ queryKey: ["/api/friends"] });
    },
    onError: (error: any) => {
      toast({
        title: "Error",
        description: error.message || "Failed to send friend request",
        variant: "destructive",
      });
    },
  });

  const handleScroll = () => {
    if (!scrollRef.current || !hasNextPage || isFetchingNextPage) return;
    const { scrollTop, scrollHeight, clientHeight } = scrollRef.current;
    if (scrollHeight - scrollTop <= clientHeight * 1.5) {
      fetchNextPage();
    }
  };

  const getInitials = (username?: string | null) => {
    if (!username) return "?";
    return username.slice(0, 2).toUpperCase();
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50">
      <RetroWindow
        title="User Directory"
        onClose={onClose}
        className="w-full max-w-md animate-pop-in"
      >
        <div className={cn(
          "p-4 space-y-4",
          isDark ? "bg-[#2a2a2a]" : "bg-[#f5f5f5]"
        )}>
          <div className="relative">
            <Search className="absolute left-2 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
            <RetroInput
              type="search"
              placeholder="Filter users..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="pl-8"
              autoFocus
              data-testid="input-directory-search"
            />
          </div>

          <div
            ref={scrollRef}
            onScroll={handleScroll}
            className={cn(
              "min-h-[300px] max-h-[400px] overflow-y-auto border-2 retro-scrollbar",
              isDark
                ? "bg-[#1a1a1a] border-t-[#1a1a1a] border-l-[#1a1a1a] border-b-[#404040] border-r-[#404040]"
                : "bg-white border-t-[#808080] border-l-[#808080] border-b-white border-r-white"
            )}
          >
            {isLoading ? (
              <div className="flex items-center justify-center h-[300px] text-xs text-muted-foreground">
                Loading users...
              </div>
            ) : allUsers.length === 0 ? (
              <div className="flex flex-col items-center justify-center h-[300px] text-xs text-muted-foreground gap-2">
                <Users className="w-8 h-8 opacity-50" />
                <span>No users found</span>
              </div>
            ) : (
              <div className="divide-y divide-border">
                {allUsers.map((foundUser) => (
                  <div
                    key={foundUser.id}
                    className={cn(
                      "flex items-center gap-3 p-3 transition-none",
                      "hover:bg-black/5 dark:hover:bg-white/5"
                    )}
                    data-testid={`directory-user-${foundUser.id}`}
                  >
                    <div className="relative">
                      <Avatar
                        className="w-10 h-10 border border-border"
                        isNftVerified={!!foundUser.nftPfpContract}
                      >
                        <AvatarImage src={foundUser.profilePicture || undefined} />
                        <AvatarFallback className="text-xs bg-muted">
                          {getInitials(foundUser.username)}
                        </AvatarFallback>
                      </Avatar>
                      <div className="absolute -bottom-0.5 -right-0.5">
                        <StatusIndicator status={foundUser.status as any || "offline"} size="sm" />
                      </div>
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="text-sm font-bold truncate">{foundUser.username}</div>
                      {foundUser.awayMessage && (
                        <div className="text-xs text-muted-foreground truncate italic">
                          {foundUser.awayMessage}
                        </div>
                      )}
                    </div>
                    <RetroButton
                      size="sm"
                      onClick={() => addFriendMutation.mutate(foundUser.id)}
                      disabled={addFriendMutation.isPending}
                      data-testid={`button-add-friend-${foundUser.id}`}
                    >
                      <UserPlus className="w-3 h-3" />
                    </RetroButton>
                  </div>
                ))}
                {isFetchingNextPage && (
                  <div className="p-3 text-center text-xs text-muted-foreground">
                    Loading more...
                  </div>
                )}
              </div>
            )}
          </div>

          <div className="text-xs text-muted-foreground text-center">
            {allUsers.length} user{allUsers.length !== 1 ? "s" : ""} shown
            {hasNextPage && " (scroll for more)"}
          </div>
        </div>
      </RetroWindow>
    </div>
  );
}
