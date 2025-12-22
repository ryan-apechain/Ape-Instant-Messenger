import { useState, useEffect, useRef } from "react";
import { useLocation } from "wouter";
import { useQuery } from "@tanstack/react-query";
import { BuddyList } from "@/components/BuddyList";
import { ChatWindow } from "@/components/ChatWindow";
import { ProfileModal } from "@/components/ProfileModal";
import { UserSearchModal } from "@/components/UserSearchModal";
import { TipModal } from "@/components/TipModal";
import { GroupChatModal } from "@/components/GroupChatModal";
import { ThemeToggle } from "@/components/ThemeToggle";
import { ApeIcon } from "@/components/retro/AIMIcon";
import { RetroButton } from "@/components/retro/RetroButton";
import { useAuth } from "@/contexts/AuthContext";
import { useTheme } from "@/contexts/ThemeContext";
import { cn } from "@/lib/utils";
import type { User, ConversationWithDetails } from "@shared/schema";
import { Code, HelpCircle } from "lucide-react";

export default function Messenger() {
  const [, navigate] = useLocation();
  const { user, isAuthenticated, isLoading } = useAuth();
  const { theme } = useTheme();
  const isDark = theme === "dark";

  const [selectedUser, setSelectedUser] = useState<User | null>(null);
  const [selectedConversation, setSelectedConversation] = useState<ConversationWithDetails | null>(null);
  const [showProfileModal, setShowProfileModal] = useState(false);
  const [showUserSearch, setShowUserSearch] = useState(false);
  const [showTipModal, setShowTipModal] = useState(false);
  const [showGroupChatModal, setShowGroupChatModal] = useState(false);
  const [tipRecipientId, setTipRecipientId] = useState<string | null>(null);
  
  // Track if initial profile check has been done
  const initialCheckDone = useRef(false);

  useEffect(() => {
    if (!isLoading && !isAuthenticated) {
      navigate("/");
    }
  }, [isAuthenticated, isLoading, navigate]);

  // Only show profile modal if profile is incomplete AND this isn't the first mount
  // (Landing page handles initial profile setup)
  useEffect(() => {
    if (user) {
      // Skip the first check - Landing page handles initial setup
      if (!initialCheckDone.current) {
        initialCheckDone.current = true;
        return;
      }
      // Only show if profile becomes incomplete after initial load
      if (!user.isProfileComplete) {
        setShowProfileModal(true);
      }
    }
  }, [user]);

  const { data: conversations = [] } = useQuery<ConversationWithDetails[]>({
    queryKey: ["/api/conversations"],
    enabled: !!user,
    refetchInterval: 5000,
  });

  // Sync selectedConversation when conversations update (e.g., after creating a new one)
  useEffect(() => {
    if (selectedUser && !selectedConversation) {
      const existingConv = conversations.find(
        (c) =>
          !c.isGroup &&
          c.participants.some((p) => p.userId === selectedUser.id)
      );
      if (existingConv) {
        setSelectedConversation(existingConv);
      }
    }
  }, [conversations, selectedUser, selectedConversation]);

  const handleSelectUser = (selectedFriend: User) => {
    setSelectedUser(selectedFriend);
    const existingConv = conversations.find(
      (c) =>
        !c.isGroup &&
        c.participants.some((p) => p.userId === selectedFriend.id)
    );
    setSelectedConversation(existingConv || null);
  };

  const handleOpenTipModal = (recipientId: string) => {
    setTipRecipientId(recipientId);
    setShowTipModal(true);
  };

  const handleCloseChat = () => {
    setSelectedUser(null);
    setSelectedConversation(null);
  };

  const handleGroupCreated = (conversation: ConversationWithDetails) => {
    setSelectedUser(null);
    setSelectedConversation(conversation);
  };

  if (isLoading) {
    return (
      <div className={cn(
        "h-screen flex items-center justify-center",
        isDark ? "bg-[#1a1a1a]" : "bg-[#c0c0c0]"
      )}>
        <div className="text-center">
          <ApeIcon size="xl" className="mx-auto mb-4 animate-pulse" />
          <p className="text-sm text-muted-foreground">Loading...</p>
        </div>
      </div>
    );
  }

  const tipRecipient = selectedUser?.id === tipRecipientId
    ? selectedUser
    : conversations
        .flatMap((c) => c.participants.map((p) => p.user))
        .find((u) => u.id === tipRecipientId) || null;

  return (
    <div className={cn(
      "h-screen flex flex-col",
      isDark ? "bg-[#2a2a2a]" : "bg-[#c0c0c0]"
    )}>
      <header className={cn(
        "flex items-center justify-between gap-2 px-3 py-2 border-b-2",
        isDark
          ? "bg-[#1a1a1a] border-[#404040]"
          : "bg-[#e0e0e0] border-[#808080]"
      )}>
        <div className="flex items-center gap-2">
          <ApeIcon size="sm" />
          <span className="text-sm font-bold">Ape Instant Messenger</span>
        </div>
        <div className="flex items-center gap-2">
          <RetroButton
            variant="ghost"
            size="sm"
            onClick={() => navigate("/docs")}
            title="API Documentation"
            data-testid="link-docs-header"
          >
            <Code className="w-3 h-3" />
          </RetroButton>
          <RetroButton
            variant="ghost"
            size="sm"
            onClick={() => window.open("https://docs.useglyph.io", "_blank")}
            title="Help"
            data-testid="button-help"
          >
            <HelpCircle className="w-3 h-3" />
          </RetroButton>
          <ThemeToggle />
        </div>
      </header>

      <div className="flex-1 flex min-h-0">
        <div className="w-64 flex-shrink-0 border-r-2 border-inherit">
          <BuddyList
            onSelectUser={handleSelectUser}
            onOpenProfile={() => setShowProfileModal(true)}
            onOpenUserSearch={() => setShowUserSearch(true)}
            onOpenGroupChat={() => setShowGroupChatModal(true)}
            selectedUserId={selectedUser?.id}
          />
        </div>

        <div className="flex-1 flex flex-col min-w-0">
          <ChatWindow
            recipient={selectedUser}
            conversation={selectedConversation}
            onClose={handleCloseChat}
            onOpenTipModal={handleOpenTipModal}
          />
        </div>
      </div>

      <ProfileModal
        isOpen={showProfileModal}
        onClose={() => setShowProfileModal(false)}
        isInitialSetup={user ? !user.isProfileComplete : undefined}
      />

      <UserSearchModal
        isOpen={showUserSearch}
        onClose={() => setShowUserSearch(false)}
      />

      <TipModal
        isOpen={showTipModal}
        onClose={() => {
          setShowTipModal(false);
          setTipRecipientId(null);
        }}
        recipient={tipRecipient}
        conversationId={selectedConversation?.id}
      />

      <GroupChatModal
        isOpen={showGroupChatModal}
        onClose={() => setShowGroupChatModal(false)}
        onGroupCreated={handleGroupCreated}
      />
    </div>
  );
}
