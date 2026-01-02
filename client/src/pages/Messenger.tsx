import { useState, useEffect, useRef, useCallback } from "react";
import { useLocation } from "wouter";
import { useQuery } from "@tanstack/react-query";
import { apiRequest, queryClient, getQueryFn } from "@/lib/queryClient";
import { BuddyList } from "@/components/BuddyList";
import { ChatWindow } from "@/components/ChatWindow";
import { ProfileModal } from "@/components/ProfileModal";
import { UserSearchModal } from "@/components/UserSearchModal";
import { UserDirectoryModal } from "@/components/UserDirectoryModal";
import { TipModal } from "@/components/TipModal";
import { GroupChatModal } from "@/components/GroupChatModal";
import { TokenGatedChatModal } from "@/components/TokenGatedChatModal";
import { ThemeToggle } from "@/components/ThemeToggle";
import { ApeIcon } from "@/components/retro/AIMIcon";
import { RetroButton } from "@/components/retro/RetroButton";
import { useAuth } from "@/contexts/AuthContext";
import { useTheme } from "@/contexts/ThemeContext";
import { useWebSocket } from "@/hooks/use-websocket";
import { useToast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";
import { initializeAudioOnUserInteraction } from "@/lib/notificationSounds";
import type { User, ConversationWithDetails } from "@shared/schema";
import { Code, HelpCircle, Users, MessageSquare } from "lucide-react";

interface UserPreferences {
  soundEnabled?: boolean;
  notificationSound?: string;
}

export default function Messenger() {
  const [, navigate] = useLocation();
  const { user, isAuthenticated, isLoading, sessionToken, loginPending, isConnected: walletConnected } = useAuth();
  const { theme } = useTheme();
  const { toast } = useToast();
  const isDark = theme === "dark";
  
  // Fetch user preferences for notification sounds
  const { data: userPreferences } = useQuery<UserPreferences>({
    queryKey: ["/api/preferences"],
    queryFn: getQueryFn({ on401: "returnNull" }),
    enabled: !!user,
  });
  
  // Connect to WebSocket for real-time updates with notification config
  const { isConnected: wsConnected, on: onWebSocketEvent } = useWebSocket(sessionToken, {
    soundEnabled: userPreferences?.soundEnabled,
    notificationSound: userPreferences?.notificationSound,
    currentUserId: user?.id,
  });
  
  const [selectedUser, setSelectedUser] = useState<User | null>(null);
  const [selectedConversation, setSelectedConversation] = useState<ConversationWithDetails | null>(null);
  const [showProfileModal, setShowProfileModal] = useState(false);
  const [showUserSearch, setShowUserSearch] = useState(false);
  const [showUserDirectory, setShowUserDirectory] = useState(false);
  const [showTipModal, setShowTipModal] = useState(false);
  const [showGroupChatModal, setShowGroupChatModal] = useState(false);
  const [showTokenGatedModal, setShowTokenGatedModal] = useState(false);
  const [tipRecipientId, setTipRecipientId] = useState<string | null>(null);
  
  // Mobile view state: 'buddies' or 'chat'
  const [mobileView, setMobileView] = useState<'buddies' | 'chat'>('buddies');
  
  // Initialize audio context on user interaction
  useEffect(() => {
    initializeAudioOnUserInteraction();
  }, []);

  // Listen for membership revocation events
  useEffect(() => {
    const unsubscribe = onWebSocketEvent("membership_revoked", (data: { conversationId: string; reason: string; tokenName?: string }) => {
      toast({
        title: "Access Revoked",
        description: data.tokenName 
          ? `You no longer hold ${data.tokenName} and have been removed from the chat`
          : "You have been removed from a token-gated chat",
        variant: "destructive",
      });
      
      // Clear selected conversation if it's the one we lost access to
      if (selectedConversation?.id === data.conversationId) {
        setSelectedConversation(null);
        setMobileView('buddies');
      }
    });
    
    return () => unsubscribe?.();
  }, [onWebSocketEvent, toast, selectedConversation]);
  
  // Track if initial profile check has been done
  const initialCheckDone = useRef(false);

  useEffect(() => {
    // Don't redirect while:
    // - Loading is in progress
    // - Login mutation is pending
    // - Wallet is connected but auth hasn't completed yet (race condition)
    const isAuthenticating = walletConnected && !user && !sessionToken;
    if (!isLoading && !loginPending && !isAuthenticating && !isAuthenticated) {
      navigate("/");
    }
  }, [isAuthenticated, isLoading, loginPending, walletConnected, user, sessionToken, navigate]);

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

  const { data: conversations = [], isLoading: conversationsLoading } = useQuery<ConversationWithDetails[]>({
    queryKey: ["/api/conversations"],
    queryFn: getQueryFn({ on401: "returnNull" }),
    enabled: !!user,
    refetchInterval: wsConnected ? 30000 : 5000, // Longer polling when WebSocket is connected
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

  // Mark conversation as read
  const markConversationAsRead = async (conversationId: string) => {
    try {
      await apiRequest("POST", `/api/conversations/${conversationId}/read`);
      queryClient.invalidateQueries({ queryKey: ["/api/conversations"] });
    } catch (error) {
      console.error("Failed to mark conversation as read:", error);
    }
  };

  const handleSelectUser = (selectedFriend: User) => {
    setSelectedUser(selectedFriend);
    const existingConv = conversations.find(
      (c) =>
        !c.isGroup &&
        c.participants.some((p) => p.userId === selectedFriend.id)
    );
    setSelectedConversation(existingConv || null);
    // Mark as read if conversation exists
    if (existingConv) {
      markConversationAsRead(existingConv.id);
    }
    // Switch to chat view on mobile
    setMobileView('chat');
  };

  const handleOpenTipModal = (recipientId: string) => {
    setTipRecipientId(recipientId);
    setShowTipModal(true);
  };

  const handleCloseChat = () => {
    setSelectedUser(null);
    setSelectedConversation(null);
    // Switch back to buddies view on mobile
    setMobileView('buddies');
  };

  const handleGroupCreated = (conversation: ConversationWithDetails) => {
    setSelectedUser(null);
    setSelectedConversation(conversation);
    // Switch to chat view on mobile
    setMobileView('chat');
  };

  // Show loading only while authentication is actively in progress
  const isAuthenticating = walletConnected && !user && !sessionToken;
  const showLoading = loginPending || isAuthenticating;
  
  if (showLoading) {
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
          ? "bg-[#1a1a1a] border-[#404040] text-white"
          : "bg-[#e0e0e0] border-[#808080] text-black"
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

      {/* Mobile bottom navigation */}
      <div className={cn(
        "md:hidden flex border-t-2",
        isDark ? "border-[#404040] bg-[#1a1a1a]" : "border-[#808080] bg-[#e0e0e0]"
      )}>
        <button
          onClick={() => setMobileView('buddies')}
          className={cn(
            "flex-1 flex flex-col items-center gap-1 py-3 transition-colors",
            mobileView === 'buddies'
              ? isDark ? "bg-aim-blue/20 text-aim-blue" : "bg-aim-blue/10 text-aim-darkBlue"
              : "text-muted-foreground"
          )}
          data-testid="button-mobile-buddies"
        >
          <Users className="w-5 h-5" />
          <span className="text-xs font-medium">Buddies</span>
        </button>
        <button
          onClick={() => setMobileView('chat')}
          className={cn(
            "flex-1 flex flex-col items-center gap-1 py-3 transition-colors",
            mobileView === 'chat'
              ? isDark ? "bg-aim-blue/20 text-aim-blue" : "bg-aim-blue/10 text-aim-darkBlue"
              : "text-muted-foreground"
          )}
          data-testid="button-mobile-chat"
        >
          <MessageSquare className="w-5 h-5" />
          <span className="text-xs font-medium">Chat</span>
        </button>
      </div>

      <div className="flex-1 flex min-h-0">
        {/* Buddy List - hidden on mobile when viewing chat */}
        <div className={cn(
          "md:w-64 md:flex-shrink-0 md:border-r-2 border-inherit md:block",
          mobileView === 'buddies' ? "flex-1" : "hidden"
        )}>
          <BuddyList
            onSelectUser={handleSelectUser}
            onSelectGroupChat={(conversation) => {
              setSelectedUser(null);
              setSelectedConversation(conversation);
              markConversationAsRead(conversation.id);
              setMobileView('chat');
            }}
            onOpenProfile={() => setShowProfileModal(true)}
            onOpenUserSearch={() => setShowUserSearch(true)}
            onOpenGroupChat={() => setShowGroupChatModal(true)}
            onOpenTokenGated={() => setShowTokenGatedModal(true)}
            onOpenDirectory={() => setShowUserDirectory(true)}
            selectedUserId={selectedUser?.id}
            selectedConversationId={selectedConversation?.id}
          />
        </div>

        {/* Chat Window - hidden on mobile when viewing buddies */}
        <div className={cn(
          "md:flex-1 md:flex md:flex-col min-w-0",
          mobileView === 'chat' ? "flex-1 flex flex-col" : "hidden md:flex"
        )}>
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

      <TokenGatedChatModal
        isOpen={showTokenGatedModal}
        onClose={() => setShowTokenGatedModal(false)}
        onCreated={(conversation) => {
          setSelectedConversation(conversation);
          setSelectedUser(null);
          setMobileView('chat');
          setShowTokenGatedModal(false);
        }}
      />

      <UserDirectoryModal
        isOpen={showUserDirectory}
        onClose={() => setShowUserDirectory(false)}
      />
    </div>
  );
}
