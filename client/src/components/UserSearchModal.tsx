import { useState } from "react";
import { Search, UserPlus, Check, X } from "lucide-react";
import { useQuery, useMutation } from "@tanstack/react-query";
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

interface UserSearchModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export function UserSearchModal({ isOpen, onClose }: UserSearchModalProps) {
  const { user } = useAuth();
  const { theme } = useTheme();
  const { toast } = useToast();
  const isDark = theme === "dark";
  const [searchQuery, setSearchQuery] = useState("");

  const { data: searchResults = [], isLoading } = useQuery<User[]>({
    queryKey: ["/api/users/search", searchQuery],
    queryFn: async () => {
      const sessionToken = localStorage.getItem("ape_im_session_token");
      const res = await fetch(`/api/users/search?q=${encodeURIComponent(searchQuery)}`, {
        headers: sessionToken ? { "x-session-token": sessionToken } : {},
        credentials: "include",
      });
      if (!res.ok) throw new Error("Search failed");
      return res.json();
    },
    enabled: searchQuery.length >= 2,
  });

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

  const getInitials = (username?: string | null) => {
    if (!username) return "?";
    return username.slice(0, 2).toUpperCase();
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50">
      <RetroWindow
        title="Find Buddies"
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
              placeholder="Search by username..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="pl-8"
              autoFocus
              data-testid="input-user-search"
            />
          </div>

          <div className={cn(
            "min-h-[200px] max-h-[300px] overflow-y-auto border-2 retro-scrollbar",
            isDark
              ? "bg-[#1a1a1a] border-t-[#1a1a1a] border-l-[#1a1a1a] border-b-[#404040] border-r-[#404040]"
              : "bg-white border-t-[#808080] border-l-[#808080] border-b-white border-r-white"
          )}>
            {searchQuery.length < 2 ? (
              <div className="flex items-center justify-center h-[200px] text-xs text-muted-foreground">
                Enter at least 2 characters to search
              </div>
            ) : isLoading ? (
              <div className="flex items-center justify-center h-[200px] text-xs text-muted-foreground">
                Searching...
              </div>
            ) : searchResults.length === 0 ? (
              <div className="flex items-center justify-center h-[200px] text-xs text-muted-foreground">
                No users found matching "{searchQuery}"
              </div>
            ) : (
              <div className="divide-y divide-border">
                {searchResults
                  .filter((u) => u.id !== user?.id)
                  .map((foundUser) => (
                    <div
                      key={foundUser.id}
                      className={cn(
                        "flex items-center gap-3 p-3 transition-none",
                        "hover:bg-black/5 dark:hover:bg-white/5"
                      )}
                    >
                      <div className="relative">
                        <Avatar 
                          className="w-10 h-10 border border-border"
                          isNftVerified={!!foundUser.nftPfpContract}
                        >
                          <AvatarImage src={foundUser.profilePicture || undefined} />
                          <AvatarFallback className="text-sm bg-muted">
                            {getInitials(foundUser.username)}
                          </AvatarFallback>
                        </Avatar>
                        <div className="absolute -bottom-0.5 -right-0.5">
                          <StatusIndicator
                            status={foundUser.status as any || "offline"}
                            size="sm"
                          />
                        </div>
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="text-sm font-bold truncate">
                          {foundUser.username || "Unknown"}
                        </div>
                        {foundUser.awayMessage && (
                          <div className="text-[10px] text-muted-foreground truncate italic">
                            {foundUser.awayMessage}
                          </div>
                        )}
                      </div>
                      <RetroButton
                        size="sm"
                        variant="primary"
                        onClick={() => addFriendMutation.mutate(foundUser.id)}
                        disabled={addFriendMutation.isPending}
                        data-testid={`button-add-friend-${foundUser.id}`}
                      >
                        <UserPlus className="w-3 h-3" />
                        Add
                      </RetroButton>
                    </div>
                  ))}
              </div>
            )}
          </div>

          <div className="flex justify-end">
            <RetroButton variant="default" onClick={onClose} data-testid="button-close-search">
              Close
            </RetroButton>
          </div>
        </div>
      </RetroWindow>
    </div>
  );
}
