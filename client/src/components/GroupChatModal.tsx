import { useState } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { Users, Check } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { RetroWindow } from "@/components/retro/RetroWindow";
import { RetroButton } from "@/components/retro/RetroButton";
import { RetroInput } from "@/components/retro/RetroInput";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { StatusIndicator } from "@/components/retro/StatusIndicator";
import { useAuth } from "@/contexts/AuthContext";
import { useTheme } from "@/contexts/ThemeContext";
import { cn } from "@/lib/utils";
import { apiRequest, queryClient, getQueryFn } from "@/lib/queryClient";
import type { FriendWithUser, ConversationWithDetails } from "@shared/schema";

interface GroupChatModalProps {
  isOpen: boolean;
  onClose: () => void;
  onGroupCreated: (conversation: ConversationWithDetails) => void;
}

export function GroupChatModal({ isOpen, onClose, onGroupCreated }: GroupChatModalProps) {
  const { user } = useAuth();
  const { theme } = useTheme();
  const { toast } = useToast();
  const isDark = theme === "dark";
  const [groupName, setGroupName] = useState("");
  const [selectedBuddies, setSelectedBuddies] = useState<Set<string>>(new Set());
  const [searchQuery, setSearchQuery] = useState("");

  const { data: friendsData } = useQuery<{ friends: FriendWithUser[] }>({
    queryKey: ["/api/friends"],
    queryFn: getQueryFn({ on401: "returnNull" }),
    enabled: !!user && isOpen,
  });

  const createGroupMutation = useMutation({
    mutationFn: async () => {
      const participantIds = Array.from(selectedBuddies);
      // Include current user in participants to ensure proper group creation
      const allParticipantIds = user ? [user.id, ...participantIds] : participantIds;
      const response = await apiRequest("POST", "/api/conversations", {
        participantIds: allParticipantIds,
        isGroup: true,
        name: groupName.trim() || undefined,
      });
      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || "Failed to create group chat");
      }
      return response.json();
    },
    onSuccess: (conversation) => {
      queryClient.invalidateQueries({ queryKey: ["/api/conversations"] });
      setGroupName("");
      setSelectedBuddies(new Set());
      setSearchQuery("");
      onGroupCreated(conversation);
      onClose();
    },
    onError: (error: Error) => {
      toast({
        title: "Failed to create group chat",
        description: error.message,
        variant: "destructive",
      });
    },
  });

  const friends = friendsData?.friends || [];

  const filteredFriends = friends.filter((f) =>
    f.friend.username?.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const toggleBuddy = (buddyId: string) => {
    setSelectedBuddies((prev) => {
      const next = new Set(prev);
      if (next.has(buddyId)) {
        next.delete(buddyId);
      } else {
        next.add(buddyId);
      }
      return next;
    });
  };

  const getInitials = (username?: string | null) => {
    if (!username) return "?";
    return username.slice(0, 2).toUpperCase();
  };

  const handleClose = () => {
    setGroupName("");
    setSelectedBuddies(new Set());
    setSearchQuery("");
    onClose();
  };

  const canCreate = selectedBuddies.size >= 2;

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50">
      <RetroWindow
        title="Start Group Chat"
        icon={<Users className="w-4 h-4" />}
        className="w-[400px] max-h-[500px]"
        onClose={handleClose}
      >
        <div className="flex flex-col gap-3 p-3">
          <div>
            <label className="text-xs font-medium mb-1 block">Group Name (optional)</label>
            <RetroInput
              placeholder="Enter group name..."
              value={groupName}
              onChange={(e) => setGroupName(e.target.value)}
              className="w-full"
              data-testid="input-group-name"
            />
          </div>

          <div>
            <label className="text-xs font-medium mb-1 block">
              Select Buddies ({selectedBuddies.size} selected, need 2+)
            </label>
            <RetroInput
              placeholder="Search buddies..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full mb-2"
              data-testid="input-search-buddies"
            />
          </div>

          <div
            className={cn(
              "max-h-[200px] overflow-y-auto border-2",
              isDark ? "border-[#404040] bg-[#1a1a1a]" : "border-[#808080] bg-white"
            )}
          >
            {filteredFriends.length === 0 ? (
              <div className="p-4 text-center text-xs text-muted-foreground">
                {friends.length === 0 ? "No buddies yet" : "No matching buddies"}
              </div>
            ) : (
              filteredFriends.map((friendData) => {
                const friend = friendData.friend;
                const isSelected = selectedBuddies.has(friend.id);

                return (
                  <button
                    key={friend.id}
                    onClick={() => toggleBuddy(friend.id)}
                    className={cn(
                      "w-full flex items-center gap-2 px-2 py-2 text-left transition-none",
                      isSelected
                        ? isDark
                          ? "bg-aim-blue/30"
                          : "bg-aim-blue/20"
                        : "hover:bg-black/5 dark:hover:bg-white/5"
                    )}
                    data-testid={`group-buddy-${friend.id}`}
                  >
                    <div
                      className={cn(
                        "w-5 h-5 flex items-center justify-center border-2 rounded",
                        isSelected
                          ? "bg-aim-blue border-aim-blue text-white"
                          : isDark
                          ? "border-[#606060]"
                          : "border-[#808080]"
                      )}
                    >
                      {isSelected && <Check className="w-3 h-3" />}
                    </div>
                    <div className="relative flex-shrink-0">
                      <Avatar 
                        className="w-8 h-8 border border-border"
                        isNftVerified={!!friend.nftPfpContract}
                      >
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
                      <div className="text-xs font-medium truncate">
                        {friend.username || "Unknown"}
                      </div>
                    </div>
                  </button>
                );
              })
            )}
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <RetroButton variant="ghost" onClick={handleClose} data-testid="button-cancel-group">
              Cancel
            </RetroButton>
            <RetroButton
              onClick={() => createGroupMutation.mutate()}
              disabled={!canCreate || createGroupMutation.isPending}
              data-testid="button-create-group"
            >
              {createGroupMutation.isPending ? "Creating..." : "Start Group Chat"}
            </RetroButton>
          </div>
        </div>
      </RetroWindow>
    </div>
  );
}
