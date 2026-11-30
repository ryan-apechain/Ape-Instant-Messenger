import { useState, useEffect, useRef } from "react";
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
import { ChatBrand } from "@/components/chat/ChatBrand";
import { MemberAvatar } from "@/components/chat/MemberAvatar";
import { ConversationContext } from "@/components/chat/ConversationContext";
import { displayName } from "@/lib/chatPresentation";
import "@/styles/apechain-chat.css";
import { ApeIcon } from "@/components/retro/AIMIcon";
import { RetroButton } from "@/components/retro/RetroButton";
import { useAuth } from "@/contexts/AuthContext";
import { useTheme } from "@/contexts/ThemeContext";
import { useWebSocket } from "@/hooks/use-websocket";
import { useToast } from "@/hooks/use-toast";
import { initializeAudioOnUserInteraction } from "@/lib/notificationSounds";
import type { User, ConversationWithDetails } from "@shared/schema";
import { Code, HelpCircle, Users, MessageSquare } from "lucide-react";

interface UserPreferences {
  soundEnabled?: boolean;
  notificationSound?: string;
}

export default function Messenger() {
  const [, navigate] = useLocation();
  const { user, isAuthenticated, isLoading, hasSession, loginPending, isConnected: walletConnected } = useAuth();
  const { theme } = useTheme();
  const { toast } = useToast();
  
  // Fetch user preferences for notification sounds
  const { data: userPreferences } = useQuery<UserPreferences>({
    queryKey: ["/api/preferences"],
    queryFn: getQueryFn({ on401: "returnNull" }),
    enabled: !!user,
  });
  
  // Connect to WebSocket for real-time updates with notification config
  const { isConnected: wsConnected, on: onWebSocketEvent } = useWebSocket(hasSession, {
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
  const [showContext, setShowContext] = useState(false);
  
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
    const isAuthenticating = walletConnected && !user && !hasSession;
    if (!isLoading && !loginPending && !isAuthenticating && !isAuthenticated) {
      navigate("/");
    }
  }, [isAuthenticated, isLoading, loginPending, walletConnected, user, hasSession, navigate]);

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
    queryFn: getQueryFn({ on401: "throw" }),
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
    setShowContext(false);
  };

  const handleGroupCreated = (conversation: ConversationWithDetails) => {
    setSelectedUser(null);
    setSelectedConversation(conversation);
    // Switch to chat view on mobile
    setMobileView('chat');
  };

  const handleSelectConversation = (conversation: ConversationWithDetails) => {
    if (!conversation.isGroup) {
      const other = conversation.participants.find(p => p.userId !== user?.id)?.user;
      if (other) handleSelectUser(other);
      return;
    }
    setSelectedUser(null);
    setSelectedConversation(conversation);
    markConversationAsRead(conversation.id);
    setMobileView('chat');
  };

  // Show loading only while authentication is actively in progress
  const isAuthenticating = walletConnected && !user && !hasSession;
  const showLoading = loginPending || isAuthenticating;
  
  if (showLoading || isLoading || !user) {
    return (
      <div className="ape-chat h-screen flex items-center justify-center">
        <div className="text-center">
          <ApeIcon size="xl" className="mx-auto mb-4 animate-pulse" />
          <p className="text-sm text-muted-foreground" role="status">Opening your conversations…</p>
        </div>
      </div>
    );
  }

  const tipRecipient = selectedUser?.id === tipRecipientId
    ? selectedUser
    : conversations
        .flatMap((c) => c.participants.map((p) => p.user))
        .find((u) => u.id === tipRecipientId) || null;
  const activeConversation = conversations.find(c => c.id === selectedConversation?.id) || selectedConversation;
  const activeRecipient = activeConversation?.participants.find(p => p.userId === selectedUser?.id)?.user || selectedUser;

  return (
    <div className={`ape-chat ${mobileView === "chat" ? "is-thread-open" : ""}`} data-theme={theme}>
      <div className="ape-chat__shell">
      <header className="ape-chat__topbar">
        <ChatBrand />
        <div className="ape-chat__top-middle">
          <span className="ape-chat__chain-pill"><i className={`ape-chat__network-dot ${wsConnected ? "" : "is-reconnecting"}`} />{wsConnected ? "Connected" : "Reconnecting…"}</span>
        </div>
        <div className="ape-chat__top-actions">
          <RetroButton
            variant="ghost"
            size="sm"
            onClick={() => navigate("/docs")}
            title="API Documentation"
            aria-label="API documentation"
            data-testid="link-docs-header"
          >
            <Code className="w-3 h-3" />
          </RetroButton>
          <RetroButton
            variant="ghost"
            size="sm"
            onClick={() => window.open("https://docs.useglyph.io", "_blank", "noopener,noreferrer")}
            title="Help"
            aria-label="Wallet help"
            data-testid="button-help"
          >
            <HelpCircle className="w-3 h-3" />
          </RetroButton>
          <ThemeToggle />
          <button className="ape-chat__self" onClick={() => setShowProfileModal(true)} aria-label="Edit your profile">
            <MemberAvatar user={user} className="ape-chat__avatar--small" />
            <span className="ape-chat__self-copy"><strong>{displayName(user)}</strong><span>{user.status}</span></span>
          </button>
        </div>
      </header>
      <div className="ape-chat__workspace">
          <BuddyList
            onSelectUser={handleSelectUser}
            onSelectGroupChat={handleSelectConversation}
            onOpenProfile={() => setShowProfileModal(true)}
            onOpenUserSearch={() => setShowUserSearch(true)}
            onOpenGroupChat={() => setShowGroupChatModal(true)}
            onOpenTokenGated={() => setShowTokenGatedModal(true)}
            onOpenDirectory={() => setShowUserDirectory(true)}
            selectedUserId={selectedUser?.id}
            selectedConversationId={selectedConversation?.id}
          />
        <section className="ape-chat__thread" aria-label="Active conversation">
          <ChatWindow
            key={selectedUser?.id || activeConversation?.id || "empty"}
            recipient={activeRecipient}
            conversation={activeConversation}
            onClose={handleCloseChat}
            onOpenTipModal={handleOpenTipModal}
            appearance="apechain"
            onOpenDetails={() => setShowContext(true)}
          />
        </section>
        <ConversationContext currentUser={user} recipient={activeRecipient} conversation={activeConversation}
          conversations={conversations} onSelectConversation={handleSelectConversation} onSelectUser={handleSelectUser}
          isOpen={showContext} onClose={() => setShowContext(false)} />
      </div>
      <nav className="ape-chat__mobile-bottom" aria-label="Messenger navigation">
        <button className={mobileView === "buddies" ? "is-active" : ""} onClick={() => setMobileView("buddies")} data-testid="button-mobile-buddies"><MessageSquare size={18} />Inbox</button>
        <button onClick={() => setShowGroupChatModal(true)}><Users size={18} />New group</button>
        <button onClick={() => setShowUserDirectory(true)}><Users size={18} />Explore</button>
      </nav>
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
