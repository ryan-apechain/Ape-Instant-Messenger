import { useState, useRef, useEffect, useCallback, lazy, Suspense } from "react";
import { Send, Bold, Italic, Underline, Smile, Image, Coins, X, Search, Loader2, CheckCheck, Paperclip, Settings, Timer, Clock, BarChart3, Plus, Trash2, Sparkles, CalendarClock, Mic, Play, Pause, Link2, Check, Shield, Pin, MessageCircle, Reply, CornerUpRight, ArrowLeft, Info } from "lucide-react";
import { useQuery, useMutation, useInfiniteQuery } from "@tanstack/react-query";
import { RetroWindow } from "@/components/retro/RetroWindow";
import { RetroButton } from "@/components/retro/RetroButton";
import { RetroTextarea } from "@/components/retro/RetroTextarea";
import { StatusIndicator } from "@/components/retro/StatusIndicator";
import { TypingIndicator } from "@/components/retro/TypingIndicator";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { ThemeSettingsModal, THEME_STYLES } from "@/components/ThemeSettingsModal";
import { useAuth } from "@/contexts/AuthContext";
import { useTheme } from "@/contexts/ThemeContext";
import { useWebSocket } from "@/hooks/use-websocket";
import { useToast } from "@/hooks/use-toast";
import { apiRequest, queryClient, getQueryFn } from "@/lib/queryClient";
import { cn } from "@/lib/utils";
import type { User, MessageWithSender, ConversationWithDetails } from "@shared/schema";
import { format } from "date-fns";
import data from "@emoji-mart/data";
import { FeelsPicker, type Feel } from "@/components/FeelsPicker";
import { VoiceRecorder } from "@/components/VoiceRecorder";
import { PrivateImage, PrivateAudio } from "@/components/PrivateMedia";

// Lazy load emoji picker to avoid "Invalid hook call" issues
const Picker = lazy(() => import("@emoji-mart/react"));

interface UserPreferencesData {
  userId: string;
  theme?: string;
  bubbleColor?: string;
  soundEnabled?: boolean;
  notificationSound?: string;
}

interface ConversationPreferencesData {
  conversationId: string;
  userId: string;
  customTheme?: string | null;
  customBubbleColor?: string | null;
  notificationSound?: string | null;
  muted?: boolean;
}

interface ChatWindowProps {
  recipient: User | null;
  conversation?: ConversationWithDetails | null;
  onClose: () => void;
  onOpenTipModal: (recipientId: string) => void;
  appearance?: "retro" | "apechain";
  onOpenDetails?: () => void;
}

interface FormattingState {
  bold: boolean;
  italic: boolean;
  underline: boolean;
  color: string;
}

interface PollOption {
  id: string;
  label: string;
  votes: number;
  votedByMe: boolean;
}

interface PollData {
  id: string;
  question: string;
  allowMultiple: boolean;
  creatorId: string;
  options: PollOption[];
  totalVotes: number;
}

interface PollMessageProps {
  messageId: string;
  onVote: (optionId: string) => void;
  isVoting: boolean;
  isDark: boolean;
}

interface ThreadRepliesProps {
  parentMessageId: string;
  isDark: boolean;
  themeStyle: { bg: string; msgBg: string; text: string };
  onReply: () => void;
}

function ThreadReplies({ parentMessageId, isDark, themeStyle, onReply }: ThreadRepliesProps) {
  const { data: replies = [], isLoading } = useQuery<MessageWithSender[]>({
    queryKey: ["/api/messages", parentMessageId, "replies"],
    queryFn: getQueryFn({ on401: "returnNull" }),
    enabled: !!parentMessageId,
  });

  if (isLoading) {
    return (
      <div className="flex items-center gap-2 text-[10px] text-muted-foreground ml-4 mt-1">
        <Loader2 className="w-3 h-3 animate-spin" />
        Loading replies...
      </div>
    );
  }

  if (replies.length === 0) {
    return null;
  }

  return (
    <div className={cn(
      "ml-4 mt-2 pl-3 border-l-2 space-y-2",
      isDark ? "border-aim-blue/30" : "border-aim-blue/40"
    )}>
      {replies.map((reply) => (
        <div 
          key={reply.id} 
          className={cn(
            "px-2 py-1.5 rounded-sm text-xs",
            isDark ? "bg-[#2a2a2a]" : "bg-gray-100"
          )}
          style={{ color: themeStyle.text }}
        >
          <div className="flex items-center gap-2 mb-0.5">
            <span className="font-bold text-[10px]">{reply.sender?.username}</span>
            <span className="text-[9px] text-muted-foreground">
              {format(new Date(reply.createdAt), "h:mm a")}
            </span>
          </div>
          <div>{reply.content}</div>
        </div>
      ))}
      <button
        onClick={onReply}
        className="flex items-center gap-1 text-[10px] text-aim-blue mt-1"
        data-testid={`button-reply-in-thread-${parentMessageId}`}
      >
        <CornerUpRight className="w-3 h-3" />
        Reply in thread
      </button>
    </div>
  );
}

function PollMessage({ messageId, onVote, isVoting, isDark }: PollMessageProps) {
  const { data: pollData, isLoading } = useQuery<PollData>({
    queryKey: [`/api/messages/${messageId}/poll`],
    queryFn: getQueryFn({ on401: "returnNull" }),
    enabled: !!messageId,
  });

  if (isLoading) {
    return (
      <div className="flex items-center gap-2 text-sm text-muted-foreground">
        <Loader2 className="w-4 h-4 animate-spin" />
        Loading poll...
      </div>
    );
  }

  if (!pollData) {
    return <div className="text-sm text-muted-foreground">Poll not found</div>;
  }

  const totalVotes = pollData.totalVotes || 0;

  return (
    <div 
      className={cn(
        "space-y-2 w-full max-w-[280px] p-3 rounded-md",
        isDark ? "bg-[#1a1a1a]" : "bg-white"
      )}
    >
      <div className="flex items-center gap-2">
        <BarChart3 className={cn("w-4 h-4", isDark ? "text-aim-blue" : "text-aim-darkBlue")} />
        <span className={cn("font-bold text-sm", isDark ? "text-white" : "text-gray-900")}>
          {pollData.question}
        </span>
      </div>
      <div className="space-y-2">
        {pollData.options.map((option) => {
          const percentage = totalVotes > 0 ? Math.round((option.votes / totalVotes) * 100) : 0;
          const isVoted = option.votedByMe;
          
          return (
            <button
              key={option.id}
              onClick={() => !isVoted && onVote(option.id)}
              disabled={isVoting}
              className={cn(
                "w-full text-left px-3 py-2 rounded-md text-sm relative overflow-hidden border-2 transition-all",
                isDark 
                  ? "bg-[#2a2a2a] border-[#404040] hover:border-aim-blue/50" 
                  : "bg-gray-50 border-gray-200 hover:border-aim-blue/50",
                isVoted && "border-aim-blue bg-aim-blue/10"
              )}
              data-testid={`button-vote-option-${option.id}`}
            >
              <div 
                className={cn(
                  "absolute inset-y-0 left-0 transition-all rounded-l",
                  isVoted ? "bg-aim-blue/30" : isDark ? "bg-aim-blue/20" : "bg-aim-blue/15"
                )}
                style={{ width: `${percentage}%` }}
              />
              <div className="relative flex items-center justify-between gap-2">
                <span className={cn(
                  "font-medium",
                  isDark ? "text-white" : "text-gray-900",
                  isVoted && "text-aim-blue"
                )}>
                  {option.label}
                </span>
                <span className={cn(
                  "text-xs font-semibold",
                  isDark ? "text-gray-400" : "text-gray-600"
                )}>
                  {percentage}%
                </span>
              </div>
            </button>
          );
        })}
      </div>
      <div className={cn(
        "text-xs font-medium pt-1",
        isDark ? "text-gray-400" : "text-gray-500"
      )}>
        {totalVotes} vote{totalVotes !== 1 ? "s" : ""}
      </div>
    </div>
  );
}

export function ChatWindow({
  recipient,
  conversation,
  onClose,
  onOpenTipModal,
  appearance = "retro",
  onOpenDetails,
}: ChatWindowProps) {
  const { user, hasSession } = useAuth();
  const { theme } = useTheme();
  const { toast } = useToast();
  const isDark = theme === "dark";
  const [message, setMessage] = useState("");
  const [inviteLinkCopied, setInviteLinkCopied] = useState(false);
  const [formatting, setFormatting] = useState<FormattingState>({
    bold: false,
    italic: false,
    underline: false,
    color: "#000000",
  });
  const [showEmojiPicker, setShowEmojiPicker] = useState(false);
  const [showGifPicker, setShowGifPicker] = useState(false);
  const [gifSearch, setGifSearch] = useState("");
  const [gifs, setGifs] = useState<Array<{ id: string; url: string; preview: string }>>([]);
  const [isLoadingGifs, setIsLoadingGifs] = useState(false);
  const [attachedImage, setAttachedImage] = useState<{ url: string; file: File } | null>(null);
  const [isUploadingImage, setIsUploadingImage] = useState(false);
  const [reactionPickerMessageId, setReactionPickerMessageId] = useState<string | null>(null);
  const [showThemeSettings, setShowThemeSettings] = useState(false);
  const [ephemeralMode, setEphemeralMode] = useState(false);
  const [ephemeralDuration, setEphemeralDuration] = useState(30000); // Default 30 seconds
  const [typingUsers, setTypingUsers] = useState<Map<string, { username: string; timestamp: number }>>(new Map());
  const typingTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const lastTypingSentRef = useRef<number>(0);
  const [showPollModal, setShowPollModal] = useState(false);
  const [pollQuestion, setPollQuestion] = useState("");
  const [pollOptions, setPollOptions] = useState(["", ""]);
  const [showFeelsPicker, setShowFeelsPicker] = useState(false);
  const [showScheduleModal, setShowScheduleModal] = useState(false);
  const [scheduleDateTime, setScheduleDateTime] = useState("");
  const [showVoiceRecorder, setShowVoiceRecorder] = useState(false);
  const [playingVoiceId, setPlayingVoiceId] = useState<string | null>(null);
  const [replyingTo, setReplyingTo] = useState<MessageWithSender | null>(null);
  const [expandedThreads, setExpandedThreads] = useState<Set<string>>(new Set());

  const EPHEMERAL_DURATIONS = [
    { label: "30s", value: 30000 },
    { label: "1m", value: 60000 },
    { label: "5m", value: 300000 },
    { label: "15m", value: 900000 },
    { label: "1h", value: 3600000 },
  ];
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const gifSearchTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const imageInputRef = useRef<HTMLInputElement>(null);
  const [reactionPickerElement, setReactionPickerElement] = useState<HTMLDivElement | null>(null);

  const { data: userPreferences } = useQuery<UserPreferencesData>({
    queryKey: ["/api/preferences"],
    queryFn: getQueryFn({ on401: "returnNull" }),
    enabled: !!user,
  });

  const { data: convPreferences } = useQuery<ConversationPreferencesData>({
    queryKey: ["/api/conversations", conversation?.id, "preferences"],
    queryFn: getQueryFn({ on401: "returnNull" }),
    enabled: !!conversation?.id,
  });

  const bubbleColor = convPreferences?.customBubbleColor || userPreferences?.bubbleColor || (appearance === "apechain" ? "#0054FA" : "#1D3FE7");
  const chatTheme = convPreferences?.customTheme || userPreferences?.theme || "default";
  // For "default" or "dark" themes, follow system light/dark mode
  // Only specialty themes (classic, matrix, ocean) are fixed regardless of system theme
  const specialtyThemes = ["classic", "matrix", "ocean"];
  const effectiveTheme = specialtyThemes.includes(chatTheme) ? chatTheme : (isDark ? "dark" : "default");
  const themeStyle = appearance === "apechain" && !specialtyThemes.includes(chatTheme)
    ? { bg: "var(--ape-bg)", msgBg: "var(--ape-panel-hi)", text: "var(--ape-ink)", border: "var(--ape-line)" }
    : THEME_STYLES[effectiveTheme] || THEME_STYLES.default;

  // Response type from paginated API
  interface MessagesPage {
    messages: MessageWithSender[];
    nextCursor: string | null;
  }

  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const loadMoreTriggerRef = useRef<HTMLDivElement>(null);
  const [isLoadingMore, setIsLoadingMore] = useState(false);

  const {
    data: messagesData,
    isLoading,
    isError: messagesError,
    refetch: retryMessages,
    fetchNextPage,
    hasNextPage,
    isFetchingNextPage,
  } = useInfiniteQuery<MessagesPage>({
    queryKey: ["/api/conversations", conversation?.id, "messages"],
    queryFn: async ({ pageParam }) => {
      const url = pageParam 
        ? `/api/conversations/${conversation?.id}/messages?cursor=${encodeURIComponent(pageParam as string)}`
        : `/api/conversations/${conversation?.id}/messages`;
      const res = await fetch(url, {
        credentials: "same-origin",
      });
      if (!res.ok) throw new Error("Failed to fetch messages");
      return res.json();
    },
    getNextPageParam: (lastPage) => lastPage.nextCursor,
    initialPageParam: undefined,
    enabled: !!conversation?.id,
    refetchInterval: 5000,
    staleTime: 2000,
  });

  // Flatten all pages into a single messages array
  // Pages are stored [newest, older, oldest...] so we reverse to get chronological order [oldest...newer, newest]
  const messages: MessageWithSender[] = messagesData?.pages
    ? [...messagesData.pages].reverse().flatMap((page) => page.messages)
    : [];

  // Clear reply state when switching conversations
  useEffect(() => {
    setReplyingTo(null);
    setExpandedThreads(new Set());
  }, [conversation?.id]);

  // Load more messages when scrolling to top
  const handleScroll = useCallback(() => {
    const container = scrollContainerRef.current;
    if (!container || !hasNextPage || isFetchingNextPage) return;
    
    // If scrolled near the top (within 100px), load more
    if (container.scrollTop < 100) {
      setIsLoadingMore(true);
      const oldScrollHeight = container.scrollHeight;
      fetchNextPage().then(() => {
        // Preserve scroll position after loading older messages
        requestAnimationFrame(() => {
          const newScrollHeight = container.scrollHeight;
          container.scrollTop = newScrollHeight - oldScrollHeight;
          setIsLoadingMore(false);
        });
      });
    }
  }, [hasNextPage, isFetchingNextPage, fetchNextPage]);

  // Fetch pinned message for the conversation
  const { data: pinnedMessage } = useQuery<MessageWithSender | null>({
    queryKey: ["/api/conversations", conversation?.id, "pinned"],
    queryFn: getQueryFn({ on401: "returnNull" }),
    enabled: !!conversation?.id,
  });

  // WebSocket for typing indicators
  const { sendTyping, on } = useWebSocket(hasSession);

  // Handle incoming typing events
  useEffect(() => {
    const cleanup = on("typing", (data: { userId: string; conversationId: string }) => {
      if (data.conversationId === conversation?.id && data.userId !== user?.id) {
        // Find the username from conversation participants
        const participant = conversation?.participants?.find((p: any) => p.userId === data.userId);
        const username = participant?.user?.username || "Someone";
        
        setTypingUsers((prev) => {
          const next = new Map(prev);
          next.set(data.userId, { username, timestamp: Date.now() });
          return next;
        });
      }
    });
    return cleanup;
  }, [on, conversation?.id, conversation?.participants, user?.id]);

  // Clear expired typing indicators (after 3 seconds of no typing)
  useEffect(() => {
    const interval = setInterval(() => {
      const now = Date.now();
      setTypingUsers((prev) => {
        const next = new Map(prev);
        let changed = false;
        prev.forEach((value, key) => {
          if (now - value.timestamp > 3000) {
            next.delete(key);
            changed = true;
          }
        });
        return changed ? next : prev;
      });
    }, 1000);
    return () => clearInterval(interval);
  }, []);

  // Send typing indicator when user types (throttled)
  const handleTyping = useCallback(() => {
    if (!conversation?.id) return;
    const now = Date.now();
    if (now - lastTypingSentRef.current > 2000) {
      sendTyping(conversation.id);
      lastTypingSentRef.current = now;
    }
  }, [conversation?.id, sendTyping]);

  const sendMessageMutation = useMutation({
    mutationFn: async (params: { content: string; isEphemeral?: boolean; ephemeralDurationMs?: number; parentMessageId?: string }) => {
      const { content, isEphemeral, ephemeralDurationMs, parentMessageId } = params;
      if (!conversation?.id) {
        const createRes = await apiRequest("POST", "/api/conversations", {
          participantIds: [recipient?.id],
          isGroup: false,
        });
        const newConv = await createRes.json();
        const msgRes = await apiRequest("POST", `/api/conversations/${newConv.id}/messages`, {
          content,
          formatting,
          isEphemeral,
          ephemeralDurationMs,
          parentMessageId,
        });
        return { message: await msgRes.json(), conversationId: newConv.id, isNew: true };
      }
      const res = await apiRequest("POST", `/api/conversations/${conversation.id}/messages`, {
        content,
        formatting,
        isEphemeral,
        ephemeralDurationMs,
        parentMessageId,
      });
      return { message: await res.json(), conversationId: conversation.id, isNew: false };
    },
    // Optimistic update: add message to cache immediately so it appears without waiting for server
    onMutate: async (params) => {
      if (!conversation?.id || !user) return;
      
      // Thread replies are stored separately and excluded from main messages list by server
      // Don't add them to main cache - they'll appear in the ThreadReplies component
      if (params.parentMessageId) {
        // Cancel thread replies refetches
        await queryClient.cancelQueries({ queryKey: ["/api/messages", params.parentMessageId, "replies"] });
        
        const previousReplies = queryClient.getQueryData(
          ["/api/messages", params.parentMessageId, "replies"]
        ) as MessageWithSender[] | undefined;
        
        const optimisticReply: MessageWithSender = {
          id: `optimistic-${Date.now()}`,
          conversationId: conversation.id,
          senderId: user.id,
          content: params.content,
          formatting: formatting,
          messageType: "text",
          isEphemeral: params.isEphemeral || false,
          ephemeralExpiresAt: null,
          readAt: null,
          createdAt: new Date(),
          parentMessageId: params.parentMessageId,
          replyCount: 0,
          sender: user as any,
          tips: [],
          reactions: [],
          readReceipts: [],
        };
        
        queryClient.setQueryData(
          ["/api/messages", params.parentMessageId, "replies"],
          [...(previousReplies || []), optimisticReply]
        );
        
        return { previousReplies, parentMessageId: params.parentMessageId, isThreadReply: true };
      }
      
      // Cancel outgoing refetches to avoid overwriting optimistic update
      await queryClient.cancelQueries({ queryKey: ["/api/conversations", conversation.id, "messages"] });
      
      // Get current pages from infinite query cache
      const previousData = queryClient.getQueryData(
        ["/api/conversations", conversation.id, "messages"]
      ) as { pages: { messages: MessageWithSender[]; nextCursor: string | null }[]; pageParams: any[] } | undefined;
      
      // Create optimistic message
      const optimisticMessage: MessageWithSender = {
        id: `optimistic-${Date.now()}`,
        conversationId: conversation.id,
        senderId: user.id,
        content: params.content,
        formatting: formatting,
        messageType: "text",
        isEphemeral: params.isEphemeral || false,
        ephemeralExpiresAt: null,
        readAt: null,
        createdAt: new Date(),
        parentMessageId: null,
        replyCount: 0,
        sender: user as any,
        tips: [],
        reactions: [],
        readReceipts: [],
      };
      
      // Add to the first page (most recent) in infinite query cache
      if (previousData && previousData.pages.length > 0) {
        const newPages = [...previousData.pages];
        newPages[0] = {
          ...newPages[0],
          messages: [...newPages[0].messages, optimisticMessage],
        };
        queryClient.setQueryData(
          ["/api/conversations", conversation.id, "messages"],
          { ...previousData, pages: newPages }
        );
      } else {
        // Seed the cache if no data exists yet
        queryClient.setQueryData(
          ["/api/conversations", conversation.id, "messages"],
          { 
            pages: [{ messages: [optimisticMessage], nextCursor: null }], 
            pageParams: [undefined] 
          }
        );
      }
      
      // Return context for rollback
      return { previousData, isThreadReply: false };
    },
    onError: (_err, _params, context) => {
      // Rollback on error
      if (context?.isThreadReply && context.parentMessageId) {
        queryClient.setQueryData(
          ["/api/messages", context.parentMessageId, "replies"],
          context.previousReplies
        );
      } else if (context?.previousData && conversation?.id) {
        queryClient.setQueryData(
          ["/api/conversations", conversation.id, "messages"],
          context.previousData
        );
      }
    },
    onSuccess: (data) => {
      setMessage("");
      setAttachedImage(null);
      setReplyingTo(null);
      // Invalidate conversations to pick up new conversation
      queryClient.invalidateQueries({ queryKey: ["/api/conversations"] });
      
      // If it's a thread reply, invalidate thread replies cache and update parent's reply count
      if (data.message?.parentMessageId) {
        queryClient.invalidateQueries({ 
          queryKey: ["/api/messages", data.message.parentMessageId, "replies"] 
        });
        // Also invalidate main messages to update reply count on parent
        queryClient.invalidateQueries({ 
          queryKey: ["/api/conversations", data.conversationId, "messages"] 
        });
      } else {
        // Invalidate specific messages query to replace optimistic message with real one
        queryClient.invalidateQueries({ 
          queryKey: ["/api/conversations", data.conversationId, "messages"] 
        });
      }
    },
  });

  const createPollMutation = useMutation({
    mutationFn: async (params: { question: string; options: string[] }) => {
      const res = await apiRequest("POST", "/api/polls", {
        conversationId: conversation?.id,
        question: params.question,
        options: params.options.filter(o => o.trim()),
      });
      return res.json();
    },
    onSuccess: () => {
      setShowPollModal(false);
      setPollQuestion("");
      setPollOptions(["", ""]);
      queryClient.invalidateQueries({ queryKey: ["/api/conversations", conversation?.id, "messages"] });
    },
  });

  const votePollMutation = useMutation({
    mutationFn: async (optionId: string) => {
      const res = await apiRequest("POST", `/api/polls/${optionId}/vote`);
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/conversations", conversation?.id, "messages"] });
      // Invalidate all poll queries to refresh vote counts using predicate
      queryClient.invalidateQueries({
        predicate: (query: { queryKey: readonly unknown[] }) => {
          const key = query.queryKey[0];
          return typeof key === "string" && key.includes("/api/messages/") && key.includes("/poll");
        }
      });
    },
  });

  const sendFeelMutation = useMutation({
    mutationFn: async (feel: Feel) => {
      // Create or get conversation first
      let convId = conversation?.id;
      if (!convId && recipient) {
        const createRes = await apiRequest("POST", "/api/conversations", {
          participantIds: [recipient.id],
          isGroup: false,
        });
        const newConv = await createRes.json();
        convId = newConv.id;
      }
      if (!convId) throw new Error("No conversation");

      // Send feel as a special message with messageType "feel"
      const res = await apiRequest("POST", `/api/conversations/${convId}/messages`, {
        content: `[feel:${feel.tokenId}] ${feel.name}`,
        messageType: "feel",
        formatting: { 
          feelTokenId: feel.tokenId, 
          feelName: feel.name, 
          feelImageUrl: feel.imageUrl 
        },
      });
      return { message: await res.json(), conversationId: convId };
    },
    onSuccess: (data) => {
      setShowFeelsPicker(false);
      queryClient.invalidateQueries({ queryKey: ["/api/conversations"] });
      queryClient.invalidateQueries({ 
        queryKey: ["/api/conversations", data.conversationId, "messages"] 
      });
    },
  });

  const scheduleMessageMutation = useMutation({
    mutationFn: async (params: { content: string; sendAt: string }) => {
      if (!conversation?.id) {
        throw new Error("No conversation selected");
      }
      const res = await apiRequest("POST", "/api/scheduled", {
        conversationId: conversation.id,
        content: params.content,
        formatting,
        sendAt: params.sendAt,
      });
      return res.json();
    },
    onSuccess: () => {
      setShowScheduleModal(false);
      setScheduleDateTime("");
      setMessage("");
      queryClient.invalidateQueries({ queryKey: ["/api/scheduled"] });
    },
  });

  const sendVoiceMessageMutation = useMutation({
    mutationFn: async (params: { audioBlob: Blob; duration: number }) => {
      let convId = conversation?.id;
      if (!convId && recipient) {
        const createRes = await apiRequest("POST", "/api/conversations", {
          participantIds: [recipient.id],
          isGroup: false,
        });
        const newConv = await createRes.json();
        convId = newConv.id;
      }
      if (!convId) throw new Error("No conversation");

      // Step 1: Get presigned upload URL
      const urlRes = await apiRequest("POST", "/api/voice-messages/request-url", {
        conversationId: convId,
        duration: params.duration,
        size: params.audioBlob.size,
        contentType: "audio/webm",
      });
      if (!urlRes.ok) {
        throw new Error("Failed to get upload URL");
      }
      const { uploadURL, objectPath } = await urlRes.json();

      // Step 2: Upload audio to object storage
      const uploadRes = await fetch(uploadURL, {
        method: "PUT",
        credentials: "same-origin",
        headers: {
          "Content-Type": "audio/webm",
        },
        body: params.audioBlob,
      });
      if (!uploadRes.ok) {
        throw new Error("Failed to upload audio");
      }

      // Step 3: Create voice message record
      const res = await apiRequest("POST", "/api/voice-messages", {
        conversationId: convId,
        audioUrl: objectPath,
        duration: params.duration,
      });
      
      if (!res.ok) {
        throw new Error("Failed to send voice message");
      }
      return { message: await res.json(), conversationId: convId };
    },
    onSuccess: (data) => {
      setShowVoiceRecorder(false);
      queryClient.invalidateQueries({ queryKey: ["/api/conversations"] });
      queryClient.invalidateQueries({ 
        queryKey: ["/api/conversations", data.conversationId, "messages"] 
      });
    },
  });

  // Pin/Unpin message mutations
  const pinMessageMutation = useMutation({
    mutationFn: async (messageId: string) => {
      const res = await apiRequest("POST", `/api/conversations/${conversation?.id}/pin`, { messageId });
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/conversations", conversation?.id, "pinned"] });
      toast({ title: "Message pinned", description: "Message has been pinned to the top of the chat" });
    },
  });

  const unpinMessageMutation = useMutation({
    mutationFn: async () => {
      const res = await apiRequest("POST", `/api/conversations/${conversation?.id}/unpin`);
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/conversations", conversation?.id, "pinned"] });
      toast({ title: "Message unpinned", description: "Message has been removed from pinned messages" });
    },
  });

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  // Mark messages as read when viewing the conversation
  useEffect(() => {
    const markAsRead = async () => {
      if (!conversation?.id || !user?.readReceiptsEnabled) return;
      
      // Check if there are unread messages from others
      const hasUnreadFromOthers = messages.some(
        (msg) => msg.senderId !== user?.id && !msg.readAt
      );
      
      if (hasUnreadFromOthers) {
        try {
          const headers: Record<string, string> = { "Content-Type": "application/json" };
          await fetch(`/api/conversations/${conversation.id}/read`, {
            method: "POST",
            headers,
            credentials: "include",
          });
          // Refresh messages to get updated readAt
          queryClient.invalidateQueries({ 
            queryKey: ["/api/conversations", conversation.id, "messages"] 
          });
        } catch (error) {
          console.error("Error marking messages as read:", error);
        }
      }
    };
    
    markAsRead();
  }, [conversation?.id, messages.length, user?.id, user?.readReceiptsEnabled]);

  const handleSend = () => {
    const hasContent = message.trim() || attachedImage;
    if (hasContent && !sendMessageMutation.isPending) {
      // Include image URL in message content if attached
      let content = message.trim();
      if (attachedImage) {
        content = content ? `${content} [img:${attachedImage.url}]` : `[img:${attachedImage.url}]`;
      }
      sendMessageMutation.mutate({
        content,
        isEphemeral: ephemeralMode,
        ephemeralDurationMs: ephemeralMode ? ephemeralDuration : undefined,
        parentMessageId: replyingTo?.id,
      });
      // Note: attachedImage and replyingTo are cleared in onSuccess handler
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  const toggleFormatting = (key: keyof Omit<FormattingState, "color">) => {
    setFormatting((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const getInitials = (username?: string | null) => {
    if (!username) return "?";
    return username.slice(0, 2).toUpperCase();
  };

  const isLightColor = (color: string) => {
    const hex = color.replace("#", "");
    const r = parseInt(hex.substr(0, 2), 16);
    const g = parseInt(hex.substr(2, 2), 16);
    const b = parseInt(hex.substr(4, 2), 16);
    const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
    return luminance > 0.5;
  };

  const formatMessageContent = (content: string, fmt?: any) => {
    let className = "text-xs";
    if (fmt?.bold) className += " font-bold";
    if (fmt?.italic) className += " italic";
    if (fmt?.underline) className += " underline";
    
    const style: React.CSSProperties = {};
    if (fmt?.color && fmt.color !== "#000000") {
      style.color = fmt.color;
    }

    // Parse content for images [img:url], GIFs (giphy URLs), and regular text
    const parts: JSX.Element[] = [];
    const imgRegex = /\[img:(\/objects\/[^\]]+)\]/g;
    const gifRegex = /(https:\/\/media\d?\.giphy\.com\/[^\s]+)/g;
    
    let lastIndex = 0;
    let match;
    
    // First, handle [img:] tags
    const processedContent = content.replace(imgRegex, (match, url) => `__IMG__${url}__ENDIMG__`);
    
    // Split by images and GIFs
    const segments = processedContent.split(/(__IMG__[^_]+__ENDIMG__|https:\/\/media\d?\.giphy\.com\/[^\s]+)/g);
    
    segments.forEach((segment, i) => {
      if (segment.startsWith("__IMG__")) {
        const url = segment.replace("__IMG__", "").replace("__ENDIMG__", "");
        parts.push(
          <PrivateImage
            key={i} 
            src={url} 
            alt="Attached image" 
            className="max-w-full h-auto rounded mt-1 cursor-pointer"
            style={{ maxHeight: "200px" }}
          />
        );
      } else if (segment.match(/^https:\/\/media\d?\.giphy\.com\//)) {
        parts.push(
          <img 
            key={i} 
            src={segment} 
            alt="GIF" 
            className="max-w-full h-auto rounded mt-1"
            style={{ maxHeight: "150px" }}
          />
        );
      } else if (segment.trim()) {
        parts.push(<span key={i} className={className} style={style}>{segment}</span>);
      }
    });

    return <>{parts}</>;
  };

  // GIF search function with debounce
  const searchGifs = async (query: string) => {
    if (!query.trim()) {
      setGifs([]);
      return;
    }
    setIsLoadingGifs(true);
    try {
      const headers: Record<string, string> = {};
      const res = await fetch(`/api/gifs/search?q=${encodeURIComponent(query)}`, {
        credentials: "include",
        headers,
      });
      const data = await res.json();
      setGifs(Array.isArray(data) ? data : []);
    } catch (error) {
      console.error("GIF search error:", error);
      setGifs([]);
    } finally {
      setIsLoadingGifs(false);
    }
  };

  const handleGifSearchChange = (value: string) => {
    setGifSearch(value);
    if (gifSearchTimeoutRef.current) {
      clearTimeout(gifSearchTimeoutRef.current);
    }
    gifSearchTimeoutRef.current = setTimeout(() => {
      searchGifs(value);
    }, 300);
  };

  const handleEmojiSelect = (emoji: any) => {
    setMessage((prev) => prev + emoji.native);
    setShowEmojiPicker(false);
    textareaRef.current?.focus();
  };

  const handleGifSelect = (gif: { id: string; url: string; preview: string }) => {
    setMessage((prev) => prev + ` ${gif.url} `);
    setShowGifPicker(false);
    setGifSearch("");
    setGifs([]);
    textareaRef.current?.focus();
  };

  // Handle image file selection
  const handleImageSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    // Validate file type
    if (!file.type.startsWith("image/")) {
      return;
    }

    // Validate file size (max 10MB)
    if (file.size > 10 * 1024 * 1024) {
      return;
    }

    setIsUploadingImage(true);
    try {
      // Step 1: Request presigned URL from backend
      const headers: Record<string, string> = { "Content-Type": "application/json" };

      const urlRes = await fetch("/api/uploads/request-url", {
        method: "POST",
        headers,
        credentials: "include",
        body: JSON.stringify({
          name: file.name,
          size: file.size,
          contentType: file.type,
        }),
      });

      if (!urlRes.ok) {
        throw new Error("Failed to get upload URL");
      }

      const { uploadURL, objectPath } = await urlRes.json();

      // Step 2: Upload file directly to the presigned URL
      const uploadRes = await fetch(uploadURL, {
        method: "PUT",
        body: file,
        credentials: "same-origin",
        headers: { "Content-Type": file.type },
      });

      if (!uploadRes.ok) {
        throw new Error("Failed to upload image");
      }

      // Set the attached image with the object path
      setAttachedImage({
        url: objectPath,
        file,
      });
    } catch (error) {
      console.error("Image upload error:", error);
    } finally {
      setIsUploadingImage(false);
      // Reset file input
      if (imageInputRef.current) {
        imageInputRef.current.value = "";
      }
    }
  };

  // Remove attached image
  const removeAttachedImage = () => {
    setAttachedImage(null);
  };

  // Handle reaction selection
  const handleReactionSelect = async (emoji: any, messageId: string) => {
    setReactionPickerMessageId(null);
    setReactionPickerElement(null);
    try {
      const headers: Record<string, string> = { "Content-Type": "application/json" };

      await fetch(`/api/messages/${messageId}/reactions`, {
        method: "POST",
        headers,
        credentials: "include",
        body: JSON.stringify({ emoji: emoji.native }),
      });

      // Refresh messages to get updated reactions
      queryClient.invalidateQueries({ 
        queryKey: ["/api/conversations", conversation?.id, "messages"] 
      });
    } catch (error) {
      console.error("Error adding reaction:", error);
    }
  };

  // Remove a reaction
  const handleRemoveReaction = async (messageId: string, emoji: string) => {
    try {
      const headers: Record<string, string> = {};

      await fetch(`/api/messages/${messageId}/reactions/${encodeURIComponent(emoji)}`, {
        method: "DELETE",
        headers,
        credentials: "include",
      });

      // Refresh messages to get updated reactions
      queryClient.invalidateQueries({ 
        queryKey: ["/api/conversations", conversation?.id, "messages"] 
      });
    } catch (error) {
      console.error("Error removing reaction:", error);
    }
  };

  // Load trending GIFs when GIF picker opens
  useEffect(() => {
    if (showGifPicker && gifs.length === 0 && !gifSearch) {
      searchGifs("trending");
    }
  }, [showGifPicker]);

  // Handle click outside reaction picker to close it
  useEffect(() => {
    if (!reactionPickerMessageId || !reactionPickerElement) return;

    const handleClickOutside = (e: MouseEvent) => {
      if (reactionPickerElement && !reactionPickerElement.contains(e.target as Node)) {
        setReactionPickerMessageId(null);
        setReactionPickerElement(null);
      }
    };

    // Delay to avoid immediate closure when opening
    const timer = setTimeout(() => {
      document.addEventListener("click", handleClickOutside);
    }, 100);

    return () => {
      clearTimeout(timer);
      document.removeEventListener("click", handleClickOutside);
    };
  }, [reactionPickerMessageId, reactionPickerElement]);

  // For group chats, get all participants except current user
  const isGroupChat = conversation?.isGroup;
  const groupParticipants = isGroupChat 
    ? conversation?.participants.filter(p => p.userId !== user?.id).map(p => p.user) || []
    : [];
  const groupChatTitle = isGroupChat 
    ? (conversation?.name || groupParticipants.map(u => u.username).join(", "))
    : null;

  if (!recipient && !isGroupChat) {
    return (
      <div className={cn(
        "flex-1 flex items-center justify-center",
        appearance === "apechain" ? "ape-chat__empty-thread" : isDark ? "bg-[#1a1a1a]" : "bg-[#f5f5f5]"
      )}>
        <div className="text-center text-muted-foreground">
          {appearance === "apechain" && <MessageCircle className="w-12 h-12 mx-auto mb-5" />}
          <h2 className={appearance === "apechain" ? "ape-chat__welcome-title" : "text-sm"}>{appearance === "apechain" ? "Your people. Your conversations." : "Select a buddy to start chatting"}</h2>
          <p className="text-sm mt-3">{appearance === "apechain" ? "Choose a conversation or explore the directory to connect." : "or add new buddies to your list"}</p>
        </div>
      </div>
    );
  }

  return (
    <RetroWindow
      title={isGroupChat ? `${groupChatTitle} - Group Chat` : `${recipient?.username || "Unknown"} - Instant Message`}
      onClose={onClose}
      className={cn("flex-1 flex flex-col min-h-0", appearance === "apechain" && "chat-window--branded")}
      hideTitleBar={appearance === "apechain"}
    >
      <div className="flex flex-col h-full">
        <div className={cn(
          "chat-thread-header flex items-center gap-2 px-3 py-2 border-b",
          isDark ? "border-[#404040] bg-[#2a2a2a]" : "border-[#c0c0c0] bg-[#f0f0f0]"
        )}>
          {appearance === "apechain" && <button className="ape-chat__mobile-back" aria-label="Back to inbox" onClick={onClose}><ArrowLeft size={20} /></button>}
          {isGroupChat ? (
            <>
              <div className="flex -space-x-2">
                {groupParticipants.slice(0, 3).map((p, i) => (
                  <Avatar 
                    key={p.id} 
                    className="w-8 h-8 border-2 border-background"
                    isNftVerified={!!p.nftPfpContract}
                  >
                    <AvatarImage src={p.profilePicture || undefined} />
                    <AvatarFallback className="text-[8px] bg-muted">
                      {getInitials(p.username)}
                    </AvatarFallback>
                  </Avatar>
                ))}
                {groupParticipants.length > 3 && (
                  <div className="w-8 h-8 rounded-full bg-muted flex items-center justify-center text-xs border-2 border-background">
                    +{groupParticipants.length - 3}
                  </div>
                )}
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-1">
                  <div className="text-sm font-bold truncate">{groupChatTitle}</div>
                  {conversation?.inviteCode && (
                    <span title="Token-gated chat">
                      <Shield className="w-3 h-3 text-aim-blue flex-shrink-0" />
                    </span>
                  )}
                </div>
                <div className="text-[11px] text-muted-foreground">
                  {groupParticipants.length + 1} members
                </div>
              </div>
              {conversation?.inviteCode && (
                <RetroButton
                  size="sm"
                  onClick={async () => {
                    const inviteLink = `${window.location.origin}/invite/${conversation.inviteCode}`;
                    await navigator.clipboard.writeText(inviteLink);
                    setInviteLinkCopied(true);
                    setTimeout(() => setInviteLinkCopied(false), 2000);
                    toast({
                      title: "Invite link copied!",
                      description: "Share it with token holders to join",
                    });
                  }}
                  title="Copy invite link"
                  data-testid="button-copy-invite-link"
                >
                  {inviteLinkCopied ? <Check className="w-3 h-3" /> : <Link2 className="w-3 h-3" />}
                </RetroButton>
              )}
              <RetroButton
                size="sm"
                onClick={() => setShowThemeSettings(true)}
                title="Chat theme settings"
                data-testid="button-group-chat-settings"
              >
                <Settings className="w-3 h-3" />
              </RetroButton>
            </>
          ) : (
            <>
              <div className="relative">
                <Avatar 
                  className={cn("w-10 h-10 border border-border", appearance === "apechain" && "ape-chat__avatar")}
                  isNftVerified={!!recipient?.nftPfpContract}
                >
                  <AvatarImage src={recipient?.profilePicture || undefined} />
                  <AvatarFallback className="text-sm bg-muted">
                    {getInitials(recipient?.username)}
                  </AvatarFallback>
                </Avatar>
                <div className="absolute -bottom-0.5 -right-0.5">
                  <StatusIndicator status={recipient?.status as any || "offline"} />
                </div>
              </div>
              <div className="flex-1">
                <div className="text-sm font-bold">{recipient?.username}</div>
                {recipient?.awayMessage && recipient?.status === "away" && (
                  <div className="text-[11px] text-muted-foreground italic font-comic">
                    {recipient.awayMessage}
                  </div>
                )}
              </div>
              <RetroButton
                size="sm"
                onClick={() => recipient && onOpenTipModal(recipient.id)}
                title="Send crypto tip"
                data-testid="button-open-tip"
              >
                <Coins className="w-3 h-3 text-aim-yellow" />
                Tip
              </RetroButton>
              <RetroButton
                size="sm"
                onClick={() => setShowThemeSettings(true)}
                title="Chat theme settings"
                data-testid="button-chat-settings"
              >
                <Settings className="w-3 h-3" />
              </RetroButton>
            </>
          )}
          {appearance === "apechain" && <button className="ape-chat__icon-button" aria-label="Conversation details" onClick={onOpenDetails} data-testid="button-conversation-details"><Info size={18} /></button>}
        </div>

        {/* Pinned message banner */}
        {pinnedMessage && (
          <div 
            className={cn(
              "flex items-center gap-2 px-3 py-2 border-b cursor-pointer",
              isDark ? "bg-aim-blue/20 border-aim-blue/30" : "bg-aim-lightBlue border-aim-blue/30"
            )}
            onClick={() => {
              // Scroll to the pinned message
              const element = document.getElementById(`message-${pinnedMessage.id}`);
              if (element) {
                element.scrollIntoView({ behavior: "smooth", block: "center" });
                element.classList.add("animate-pulse");
                setTimeout(() => element.classList.remove("animate-pulse"), 2000);
              }
            }}
            data-testid="pinned-message-banner"
          >
            <Pin className="w-4 h-4 text-aim-blue flex-shrink-0" />
            <div className="flex-1 min-w-0">
              <div className="text-[10px] font-bold text-aim-blue">Pinned Message</div>
              <div className="text-xs truncate">{pinnedMessage.content}</div>
            </div>
            <button
              onClick={(e) => {
                e.stopPropagation();
                unpinMessageMutation.mutate();
              }}
              className={cn(
                "p-1 rounded",
                isDark ? "hover:bg-white/10" : "hover:bg-black/10"
              )}
              title="Unpin message"
              data-testid="button-unpin-message"
            >
              <X className="w-3 h-3" />
            </button>
          </div>
        )}

        <div 
          ref={scrollContainerRef}
          onScroll={handleScroll}
          className="chat-messages flex-1 overflow-y-auto p-3 space-y-2 retro-scrollbar"
          style={{ backgroundColor: themeStyle.bg }}
        >
          {/* Load more indicator at top */}
          {hasNextPage && (
            <div className="flex justify-center py-2">
              {isFetchingNextPage ? (
                <Loader2 className="w-4 h-4 animate-spin text-muted-foreground" />
              ) : (
                <button 
                  onClick={() => fetchNextPage()}
                  className="text-xs text-muted-foreground hover:text-foreground"
                  data-testid="button-load-more-messages"
                >
                  Load older messages
                </button>
              )}
            </div>
          )}
          {isLoading ? (
            <div className="flex items-center justify-center h-full">
              <TypingIndicator />
            </div>
          ) : messagesError ? (
            <div className="ape-chat__empty" role="alert">Could not load messages. <button onClick={() => retryMessages()}>Try again</button></div>
          ) : messages.length === 0 ? (
            <div className="flex items-center justify-center h-full text-muted-foreground text-xs">
              No messages yet. Say hello!
            </div>
          ) : (
            messages.map((msg) => {
              const isOwn = msg.senderId === user?.id;
              // Group reactions by emoji
              const reactionGroups = (msg.reactions || []).reduce((acc, r) => {
                if (!acc[r.emoji]) {
                  acc[r.emoji] = { count: 0, users: [], hasCurrentUser: false };
                }
                acc[r.emoji].count++;
                acc[r.emoji].users.push(r.user?.username || "Unknown");
                if (r.userId === user?.id) {
                  acc[r.emoji].hasCurrentUser = true;
                }
                return acc;
              }, {} as Record<string, { count: number; users: string[]; hasCurrentUser: boolean }>);

              const isPinned = pinnedMessage?.id === msg.id;
              const hasReplies = (msg.replyCount || 0) > 0;

              return (
                <div
                  key={msg.id}
                  id={`message-${msg.id}`}
                  className={cn(
                    "chat-message-row flex gap-2 group w-full transition-colors",
                    isOwn ? "justify-end" : "justify-start",
                    isPinned && (isDark ? "bg-aim-blue/10" : "bg-aim-lightBlue/30")
                  )}
                >
                  {!isOwn && (
                    <Avatar 
                      className="w-6 h-6 flex-shrink-0 border border-border"
                      isNftVerified={!!msg.sender?.nftPfpContract}
                    >
                      <AvatarImage src={msg.sender?.profilePicture || undefined} />
                      <AvatarFallback className="text-[8px] bg-muted">
                        {getInitials(msg.sender?.username)}
                      </AvatarFallback>
                    </Avatar>
                  )}
                  <div className={cn("chat-message-content flex flex-col max-w-[70%]", isOwn && "items-end")}>
                    <div
                      className={cn("chat-message-bubble min-w-[160px] px-3 py-2 rounded-sm relative", isOwn && "chat-message-bubble--mine")}
                      style={isOwn ? { 
                        backgroundColor: bubbleColor,
                        color: isLightColor(bubbleColor) ? "#000000" : "#ffffff"
                      } : {
                        backgroundColor: themeStyle.msgBg,
                        color: themeStyle.text
                      }}
                    >
                      <div className="flex items-center gap-2 mb-0.5">
                        <span className="text-[10px] font-bold">
                          {msg.sender?.username}
                        </span>
                        <span className="text-[9px] text-muted-foreground">
                          {format(new Date(msg.createdAt), "h:mm a")}
                        </span>
                        {msg.isEphemeral && (
                          <span 
                            className="flex items-center gap-0.5 text-[9px] text-amber-500" 
                            title={msg.ephemeralExpiresAt ? `Expires at ${format(new Date(msg.ephemeralExpiresAt), "h:mm:ss a")}` : "Ephemeral message"}
                          >
                            <Timer className="w-2.5 h-2.5" />
                          </span>
                        )}
                      </div>
                      {msg.messageType === "poll" || msg.content?.startsWith("[poll]") ? (
                        <PollMessage
                          messageId={msg.id}
                          onVote={(optionId) => votePollMutation.mutate(optionId)}
                          isVoting={votePollMutation.isPending}
                          isDark={isDark}
                        />
                      ) : msg.messageType === "feel" && (msg.formatting as any)?.feelImageUrl ? (
                        <div className="flex flex-col items-center gap-1">
                          <img 
                            src={((msg.formatting as any).feelImageUrl as string).replace(/ipfs\.io\/ipfs|dweb\.link\/ipfs/, "nftstorage.link/ipfs")} 
                            alt={(msg.formatting as any).feelName || "Feels sticker"} 
                            className="w-24 h-24 object-contain"
                            loading="lazy"
                            onError={(e) => {
                              // Fallback if IPFS fails
                              e.currentTarget.style.display = "none";
                            }}
                          />
                          <span className="text-[10px] text-muted-foreground">
                            {(msg.formatting as any).feelName}
                          </span>
                        </div>
                      ) : msg.messageType === "voice" && msg.voiceMessage ? (
                        <div className="flex items-center gap-2">
                          <RetroButton
                            size="sm"
                            variant="ghost"
                            onClick={() => {
                              const audio = document.getElementById(`audio-${msg.id}`) as HTMLAudioElement;
                              if (audio) {
                                if (playingVoiceId === msg.id) {
                                  audio.pause();
                                  setPlayingVoiceId(null);
                                } else {
                                  void audio.play().then(() => setPlayingVoiceId(msg.id)).catch(() => {
                                    toast({ title: "Audio unavailable", description: "The recording could not be loaded.", variant: "destructive" });
                                  });
                                }
                              }
                            }}
                            data-testid={`button-play-voice-${msg.id}`}
                          >
                            {playingVoiceId === msg.id ? (
                              <Pause className="w-4 h-4" />
                            ) : (
                              <Play className="w-4 h-4" />
                            )}
                          </RetroButton>
                          <div className="flex flex-col">
                            <span className="text-xs">Voice Message</span>
                            <span className="text-[10px] text-muted-foreground">
                              {Math.floor((msg.voiceMessage.durationMs || 0) / 60000)}:{(Math.floor((msg.voiceMessage.durationMs || 0) / 1000) % 60).toString().padStart(2, '0')}
                            </span>
                          </div>
                          <PrivateAudio
                            id={`audio-${msg.id}`}
                            src={msg.voiceMessage.audioUrl}
                            onEnded={() => setPlayingVoiceId(null)}
                            className="hidden"
                            data-testid={`audio-voice-${msg.id}`}
                          />
                        </div>
                      ) : (
                        formatMessageContent(msg.content, msg.formatting)
                      )}
                      {msg.tips && msg.tips.length > 0 && (
                        <div className="mt-1 flex items-center gap-1 text-[10px] text-aim-yellow">
                          <Coins className="w-3 h-3" />
                          {msg.tips[0].txHash ? (
                            <a 
                              href={`https://apescan.io/tx/${msg.tips[0].txHash}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="underline hover:text-yellow-300"
                              data-testid={`link-tip-tx-${msg.id}`}
                            >
                              Tip attached
                            </a>
                          ) : (
                            <span>Tip attached</span>
                          )}
                        </div>
                      )}
                      {/* Read receipt indicator for own messages */}
                      {isOwn && (
                        <div 
                          className="flex justify-end mt-0.5 items-center gap-1"
                          title={msg.readAt ? "Read" : "Delivered"}
                        >
                          <CheckCheck 
                            className={cn(
                              "w-3 h-3",
                              msg.readAt 
                                ? "text-aim-blue" 
                                : "text-muted-foreground"
                            )} 
                          />
                          {/* Group chat "seen by" indicator */}
                          {conversation?.isGroup && msg.readAt && msg.readReceipts && msg.readReceipts.length > 0 && (
                            <span className="text-[9px] text-muted-foreground">
                              Seen by {msg.readReceipts.slice(0, 3).map((r: any) => r.user?.username || "Unknown").join(", ")}
                              {msg.readReceipts.length > 3 && ` +${msg.readReceipts.length - 3}`}
                            </span>
                          )}
                        </div>
                      )}
                      {/* Action buttons - appears on hover */}
                      <div 
                        className={cn(
                          "absolute -bottom-3 flex items-center gap-0.5 rounded border",
                          isDark 
                            ? "bg-[#3a3a3a] border-[#505050]" 
                            : "bg-white border-[#c0c0c0]",
                          isOwn ? "-left-2" : "-right-2",
                          "opacity-0 group-hover:opacity-100 transition-opacity"
                        )}
                      >
                        <button
                          onClick={() => setReactionPickerMessageId(reactionPickerMessageId === msg.id ? null : msg.id)}
                          className={cn(
                            "px-1.5 py-1 text-[10px]",
                            isDark 
                              ? "text-gray-200 hover:bg-[#4a4a4a] hover:text-white" 
                              : "text-gray-600 hover:bg-gray-100 hover:text-gray-900"
                          )}
                          data-testid={`button-add-reaction-${msg.id}`}
                          title="Add reaction"
                        >
                          <Smile className="w-3.5 h-3.5" />
                        </button>
                        <button
                          onClick={() => setReplyingTo(msg)}
                          className={cn(
                            "px-1.5 py-1 text-[10px]",
                            isDark 
                              ? "text-gray-200 hover:bg-[#4a4a4a] hover:text-white" 
                              : "text-gray-600 hover:bg-gray-100 hover:text-gray-900"
                          )}
                          data-testid={`button-reply-${msg.id}`}
                          title="Reply"
                        >
                          <CornerUpRight className="w-3.5 h-3.5" />
                        </button>
                        <button
                          onClick={() => pinMessageMutation.mutate(msg.id)}
                          className={cn(
                            "px-1.5 py-1 text-[10px]",
                            isDark 
                              ? "text-gray-200 hover:bg-[#4a4a4a] hover:text-white" 
                              : "text-gray-600 hover:bg-gray-100 hover:text-gray-900",
                            isPinned && "text-aim-blue"
                          )}
                          data-testid={`button-pin-${msg.id}`}
                          title={isPinned ? "Already pinned" : "Pin message"}
                          disabled={isPinned}
                        >
                          <Pin className="w-3.5 h-3.5" />
                        </button>
                      </div>
                      {/* Reaction picker */}
                      {reactionPickerMessageId === msg.id && (
                        <div 
                          ref={(el) => setReactionPickerElement(el)}
                          className={cn(
                            "absolute z-50",
                            isOwn ? "right-0" : "left-0",
                            "top-full mt-1"
                          )}
                          onClick={(e) => e.stopPropagation()}
                        >
                          <Suspense fallback={<div className="p-4"><Loader2 className="animate-spin" /></div>}>
                            <Picker
                              data={data}
                              onEmojiSelect={(emoji: any) => handleReactionSelect(emoji, msg.id)}
                              theme={isDark ? "dark" : "light"}
                              previewPosition="none"
                              skinTonePosition="search"
                              set="native"
                              perLine={8}
                              maxFrequentRows={2}
                            />
                          </Suspense>
                        </div>
                      )}
                    </div>
                    {/* Display reactions */}
                    {Object.keys(reactionGroups).length > 0 && (
                      <div className={cn("flex flex-wrap gap-1 mt-1", isOwn && "justify-end")}>
                        {Object.entries(reactionGroups).map(([emoji, data]) => (
                          <button
                            key={emoji}
                            onClick={() => {
                              if (data.hasCurrentUser) {
                                handleRemoveReaction(msg.id, emoji);
                              } else {
                                handleReactionSelect({ native: emoji }, msg.id);
                              }
                            }}
                            className={cn(
                              "flex items-center gap-0.5 px-1.5 py-0.5 rounded-full text-[11px] border",
                              data.hasCurrentUser
                                ? isDark 
                                  ? "bg-aim-blue/30 border-aim-blue" 
                                  : "bg-aim-lightBlue border-aim-blue"
                                : isDark
                                  ? "bg-[#2a2a2a] border-[#404040] hover:bg-[#3a3a3a]"
                                  : "bg-white border-[#c0c0c0] hover:bg-gray-100"
                            )}
                            title={data.users.join(", ")}
                            data-testid={`reaction-${msg.id}-${emoji}`}
                          >
                            <span>{emoji}</span>
                            {data.count > 1 && <span className="text-[9px]">{data.count}</span>}
                          </button>
                        ))}
                      </div>
                    )}
                    {/* Reply count indicator */}
                    {hasReplies && (
                      <button
                        className={cn(
                          "flex items-center gap-1 mt-1 text-[10px] text-aim-blue",
                          isOwn && "justify-end"
                        )}
                        onClick={() => {
                          setExpandedThreads((prev) => {
                            const next = new Set(prev);
                            if (next.has(msg.id)) {
                              next.delete(msg.id);
                            } else {
                              next.add(msg.id);
                            }
                            return next;
                          });
                        }}
                        data-testid={`button-view-replies-${msg.id}`}
                      >
                        <MessageCircle className="w-3 h-3" />
                        <span>
                          {expandedThreads.has(msg.id) ? "Hide" : "View"} {msg.replyCount} {msg.replyCount === 1 ? "reply" : "replies"}
                        </span>
                      </button>
                    )}
                    {/* Thread replies */}
                    {expandedThreads.has(msg.id) && (
                      <ThreadReplies 
                        parentMessageId={msg.id} 
                        isDark={isDark} 
                        themeStyle={themeStyle}
                        onReply={() => setReplyingTo(msg)}
                      />
                    )}
                  </div>
                  {isOwn && (
                    <Avatar 
                      className="w-6 h-6 flex-shrink-0 border border-border"
                      isNftVerified={!!msg.sender?.nftPfpContract}
                    >
                      <AvatarImage src={msg.sender?.profilePicture || undefined} />
                      <AvatarFallback className="text-[8px] bg-muted">
                        {getInitials(msg.sender?.username)}
                      </AvatarFallback>
                    </Avatar>
                  )}
                </div>
              );
            })
          )}
          <div ref={messagesEndRef} />
          {/* Typing indicator */}
          {typingUsers.size > 0 && (
            <div className="flex items-center gap-2 px-2 py-1 text-[11px] text-muted-foreground">
              <TypingIndicator />
              <span>
                {Array.from(typingUsers.values()).map((u) => u.username).join(", ")} {typingUsers.size === 1 ? "is" : "are"} typing...
              </span>
            </div>
          )}
        </div>

        <div className={cn(
          "chat-composer border-t",
          isDark ? "border-[#404040]" : "border-[#c0c0c0]"
        )}>
          {/* Replying to indicator */}
          {replyingTo && (
            <div 
              className={cn(
                "flex items-center gap-2 px-3 py-2 border-b",
                isDark ? "bg-[#2a2a2a] border-[#404040]" : "bg-[#e8e8e8] border-[#c0c0c0]"
              )}
            >
              <CornerUpRight className="w-4 h-4 text-aim-blue flex-shrink-0" />
              <div className="flex-1 min-w-0">
                <div className="text-[10px] font-bold text-aim-blue">
                  Replying to {replyingTo.sender?.username}
                </div>
                <div className="text-xs truncate text-muted-foreground">
                  {replyingTo.content}
                </div>
              </div>
              <button
                onClick={() => setReplyingTo(null)}
                className={cn(
                  "p-1 rounded",
                  isDark ? "hover:bg-white/10" : "hover:bg-black/10"
                )}
                title="Cancel reply"
                data-testid="button-cancel-reply"
              >
                <X className="w-3 h-3" />
              </button>
            </div>
          )}
          <div className={cn(
            "chat-toolbar flex flex-wrap items-center gap-1.5 px-2 py-1.5 border-b",
            isDark ? "border-[#404040] bg-[#2a2a2a]" : "border-[#c0c0c0] bg-[#e8e8e8]"
          )}>
            <RetroButton
              variant={formatting.bold ? "primary" : "default"}
              onClick={() => toggleFormatting("bold")}
              data-testid="button-format-bold"
            >
              <Bold className="w-4 h-4" />
            </RetroButton>
            <RetroButton
              variant={formatting.italic ? "primary" : "default"}
              onClick={() => toggleFormatting("italic")}
              data-testid="button-format-italic"
            >
              <Italic className="w-4 h-4" />
            </RetroButton>
            <RetroButton
              variant={formatting.underline ? "primary" : "default"}
              onClick={() => toggleFormatting("underline")}
              data-testid="button-format-underline"
            >
              <Underline className="w-4 h-4" />
            </RetroButton>
            <div className="w-px h-6 bg-border mx-0.5" />
            <div className="w-8 h-8 flex items-center justify-center">
              <input
                type="color"
                value={formatting.color}
                onChange={(e) => setFormatting((prev) => ({ ...prev, color: e.target.value }))}
                className="w-6 h-6 border-none cursor-pointer"
                title="Text color"
                data-testid="input-text-color"
              />
            </div>
            <div className="w-px h-6 bg-border mx-0.5" />
            <div className="relative flex items-center gap-1">
              <RetroButton
                variant={ephemeralMode ? "primary" : "default"}
                onClick={() => setEphemeralMode(!ephemeralMode)}
                title={ephemeralMode ? "Ephemeral mode ON - messages will auto-delete" : "Enable ephemeral messages"}
                data-testid="button-ephemeral-toggle"
              >
                <Timer className="w-4 h-4" />
              </RetroButton>
              {ephemeralMode && (
                <select
                  value={ephemeralDuration}
                  onChange={(e) => setEphemeralDuration(Number(e.target.value))}
                  className={cn(
                    "text-[10px] px-1 py-0.5 rounded border cursor-pointer",
                    isDark 
                      ? "bg-[#2a2a2a] border-[#404040] text-foreground" 
                      : "bg-white border-[#c0c0c0] text-foreground"
                  )}
                  title="Message expiry time"
                  data-testid="select-ephemeral-duration"
                >
                  {EPHEMERAL_DURATIONS.map((d) => (
                    <option key={d.value} value={d.value}>{d.label}</option>
                  ))}
                </select>
              )}
            </div>
            <div className="w-px h-6 bg-border mx-0.5" />
            <div className="relative">
              <RetroButton
                onClick={() => {
                  setShowEmojiPicker(!showEmojiPicker);
                  setShowGifPicker(false);
                }}
                data-testid="button-emoji-picker"
              >
                <Smile className="w-4 h-4" />
              </RetroButton>
              {showEmojiPicker && (
                <div className="fixed md:absolute inset-x-0 md:inset-x-auto bottom-32 md:bottom-full left-1/2 md:left-0 -translate-x-1/2 md:translate-x-0 md:right-auto mb-1 z-50 flex justify-center md:block">
                  <Suspense fallback={<div className="p-4 bg-card rounded"><Loader2 className="animate-spin" /></div>}>
                    <Picker
                      data={data}
                      onEmojiSelect={handleEmojiSelect}
                      theme={isDark ? "dark" : "light"}
                      previewPosition="none"
                      skinTonePosition="search"
                      set="native"
                      perLine={8}
                      maxFrequentRows={2}
                    />
                  </Suspense>
                </div>
              )}
            </div>
            <div className="relative">
              <RetroButton
                onClick={() => {
                  setShowGifPicker(!showGifPicker);
                  setShowEmojiPicker(false);
                }}
                data-testid="button-gif-picker"
              >
                <Image className="w-4 h-4" />
              </RetroButton>
              {showGifPicker && (
                <div className={cn(
                  "fixed md:absolute inset-x-0 md:inset-x-auto bottom-32 md:bottom-full left-1/2 md:left-0 -translate-x-1/2 md:translate-x-0 md:right-auto mb-1 z-50 rounded w-[280px] md:w-[320px] mx-auto md:mx-0",
                  isDark ? "bg-[#2a2a2a] border-[#404040]" : "bg-white border-[#c0c0c0]",
                  "border-2 shadow-lg"
                )}>
                  <div className="p-2 border-b border-border flex items-center gap-2">
                    <Search className="w-4 h-4 text-muted-foreground" />
                    <input
                      type="text"
                      value={gifSearch}
                      onChange={(e) => handleGifSearchChange(e.target.value)}
                      placeholder="Search GIFs..."
                      className="flex-1 bg-transparent text-sm outline-none"
                      data-testid="input-gif-search"
                    />
                    <button
                      onClick={() => {
                        setShowGifPicker(false);
                        setGifSearch("");
                        setGifs([]);
                      }}
                      className="p-1 hover:bg-black/10 dark:hover:bg-white/10 rounded"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </div>
                  <div className="h-[300px] overflow-y-auto p-2 flex flex-col gap-2">
                    {isLoadingGifs ? (
                      <div className="flex items-center justify-center h-full">
                        <Loader2 className="w-6 h-6 animate-spin text-muted-foreground" />
                      </div>
                    ) : gifs.length > 0 ? (
                      gifs.map((gif) => (
                        <button
                          key={gif.id}
                          onClick={() => handleGifSelect(gif)}
                          className="rounded overflow-hidden hover:ring-2 hover:ring-primary flex-shrink-0"
                          data-testid={`button-gif-${gif.id}`}
                        >
                          <img
                            src={gif.preview}
                            alt="GIF"
                            className="w-full h-auto max-h-[120px] object-contain"
                            loading="lazy"
                          />
                        </button>
                      ))
                    ) : (
                      <div className="flex items-center justify-center h-full text-muted-foreground text-xs">
                        {gifSearch ? "No GIFs found" : "Type to search for GIFs"}
                      </div>
                    )}
                  </div>
                  <div className="p-1 text-center text-[9px] text-muted-foreground border-t border-border">
                    Powered by GIPHY
                  </div>
                </div>
              )}
            </div>
            <RetroButton
              onClick={() => imageInputRef.current?.click()}
              disabled={isUploadingImage}
              data-testid="button-attach-image"
              title="Attach image"
            >
              {isUploadingImage ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Paperclip className="w-4 h-4" />
              )}
            </RetroButton>
            <input
              ref={imageInputRef}
              type="file"
              accept="image/*"
              onChange={handleImageSelect}
              className="hidden"
              data-testid="input-image-file"
            />
            <RetroButton
              onClick={() => setShowPollModal(true)}
              data-testid="button-create-poll"
              title="Create a poll"
            >
              <BarChart3 className="w-4 h-4" />
            </RetroButton>
            <div className="relative">
              <RetroButton
                onClick={() => {
                  setShowFeelsPicker(!showFeelsPicker);
                  setShowEmojiPicker(false);
                  setShowGifPicker(false);
                }}
                data-testid="button-feels-picker"
                title="Send Feels stickers"
              >
                <Sparkles className="w-4 h-4" />
              </RetroButton>
              <FeelsPicker
                isOpen={showFeelsPicker}
                onClose={() => setShowFeelsPicker(false)}
                onSelectFeel={(feel) => sendFeelMutation.mutate(feel)}
              />
            </div>
            <RetroButton
              onClick={() => setShowScheduleModal(true)}
              disabled={!message.trim()}
              data-testid="button-schedule-message"
              title="Schedule message"
            >
              <CalendarClock className="w-4 h-4" />
            </RetroButton>
            <RetroButton
              onClick={() => setShowVoiceRecorder(true)}
              data-testid="button-voice-recorder"
              title="Record voice message"
            >
              <Mic className="w-4 h-4" />
            </RetroButton>
          </div>

          {/* Voice Recorder */}
          <div className="relative">
            <VoiceRecorder
              isOpen={showVoiceRecorder}
              onClose={() => setShowVoiceRecorder(false)}
              onSend={(audioBlob, duration) => sendVoiceMessageMutation.mutate({ audioBlob, duration })}
              isSending={sendVoiceMessageMutation.isPending}
            />
          </div>

          {/* Image preview */}
          {attachedImage && (
            <div className={cn(
              "px-2 py-1 border-b flex items-center gap-2",
              isDark ? "border-[#404040] bg-[#2a2a2a]" : "border-[#c0c0c0] bg-[#e8e8e8]"
            )}>
              <div className="relative">
                <img 
                  src={URL.createObjectURL(attachedImage.file)} 
                  alt="Preview" 
                  className="h-12 w-auto rounded border border-border"
                />
                <button
                  onClick={removeAttachedImage}
                  className="absolute -top-1 -right-1 bg-destructive text-destructive-foreground rounded-full w-4 h-4 flex items-center justify-center"
                  data-testid="button-remove-image"
                >
                  <X className="w-3 h-3" />
                </button>
              </div>
              <span className="text-xs text-muted-foreground truncate max-w-[150px]">
                {attachedImage.file.name}
              </span>
            </div>
          )}

          <div className="chat-compose-input p-2 md:p-2 p-3 flex gap-2">
            <RetroTextarea
              ref={textareaRef}
              value={message}
              onChange={(e) => {
                setMessage(e.target.value);
                handleTyping();
              }}
              onKeyDown={handleKeyDown}
              placeholder="Type your message..."
              aria-label="Message"
              rows={2}
              className={cn(
                "text-base md:text-sm",
                formatting.bold && "font-bold",
                formatting.italic && "italic",
                formatting.underline && "underline"
              )}
              style={{ color: formatting.color !== "#000000" ? formatting.color : undefined }}
              data-testid="input-message"
            />
            <div className="flex flex-col gap-1">
              <RetroButton
                variant="primary"
                onClick={handleSend}
                disabled={(!message.trim() && !attachedImage) || sendMessageMutation.isPending}
                className="flex-1 min-w-[44px] min-h-[44px] md:min-w-0 md:min-h-0"
                data-testid="button-send-message"
                aria-label="Send message"
              >
                <Send className="w-5 h-5 md:w-4 md:h-4" />
              </RetroButton>
            </div>
          </div>
        </div>
      </div>

      <ThemeSettingsModal
        open={showThemeSettings}
        onClose={() => setShowThemeSettings(false)}
        conversationId={conversation?.id}
      />

      {/* Poll Creation Modal */}
      {showPollModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50">
          <div className={cn(
            "w-[400px] max-w-[90vw] rounded-md border-2 shadow-lg",
            isDark 
              ? "bg-[#1a1a1a] border-[#404040]" 
              : "bg-[#ececec] border-[#c0c0c0]"
          )}>
            <div className={cn(
              "flex items-center justify-between px-3 py-2 border-b",
              isDark ? "border-[#404040] bg-[#2a2a2a]" : "border-[#c0c0c0] bg-[#f0f0f0]"
            )}>
              <div className="flex items-center gap-2">
                <BarChart3 className="w-4 h-4" />
                <span className="text-sm font-bold">Create Poll</span>
              </div>
              <RetroButton
                size="icon"
                variant="ghost"
                onClick={() => setShowPollModal(false)}
                data-testid="button-close-poll-modal"
              >
                <X className="w-4 h-4" />
              </RetroButton>
            </div>
            <div className="p-4 space-y-4">
              <div>
                <label className="text-sm font-medium mb-1 block">Question</label>
                <input
                  type="text"
                  value={pollQuestion}
                  onChange={(e) => setPollQuestion(e.target.value)}
                  placeholder="What do you want to ask?"
                  className={cn(
                    "w-full px-3 py-2 text-sm rounded border",
                    isDark 
                      ? "bg-[#2a2a2a] border-[#404040] text-white placeholder:text-gray-400" 
                      : "bg-white border-[#c0c0c0] text-black placeholder:text-gray-500"
                  )}
                  data-testid="input-poll-question"
                />
              </div>
              <div>
                <label className="text-sm font-medium mb-2 block">Options</label>
                <div className="space-y-2">
                  {pollOptions.map((option, index) => (
                    <div key={index} className="flex items-center gap-2">
                      <input
                        type="text"
                        value={option}
                        onChange={(e) => {
                          const newOptions = [...pollOptions];
                          newOptions[index] = e.target.value;
                          setPollOptions(newOptions);
                        }}
                        placeholder={`Option ${index + 1}`}
                        className={cn(
                          "flex-1 px-3 py-2 text-sm rounded border",
                          isDark 
                            ? "bg-[#2a2a2a] border-[#404040] text-white placeholder:text-gray-400" 
                            : "bg-white border-[#c0c0c0] text-black placeholder:text-gray-500"
                        )}
                        data-testid={`input-poll-option-${index}`}
                      />
                      {pollOptions.length > 2 && (
                        <RetroButton
                          size="icon"
                          variant="ghost"
                          onClick={() => {
                            const newOptions = pollOptions.filter((_, i) => i !== index);
                            setPollOptions(newOptions);
                          }}
                          data-testid={`button-remove-option-${index}`}
                        >
                          <Trash2 className="w-4 h-4" />
                        </RetroButton>
                      )}
                    </div>
                  ))}
                </div>
                {pollOptions.length < 5 && (
                  <RetroButton
                    size="sm"
                    variant="ghost"
                    onClick={() => setPollOptions([...pollOptions, ""])}
                    className="mt-2"
                    data-testid="button-add-poll-option"
                  >
                    <Plus className="w-3 h-3 mr-1" />
                    Add Option
                  </RetroButton>
                )}
              </div>
              <div className="flex justify-end gap-2 pt-2 border-t border-border">
                <RetroButton
                  variant="ghost"
                  onClick={() => setShowPollModal(false)}
                  data-testid="button-cancel-poll"
                >
                  Cancel
                </RetroButton>
                <RetroButton
                  variant="primary"
                  onClick={() => {
                    const validOptions = pollOptions.filter(o => o.trim());
                    if (pollQuestion.trim() && validOptions.length >= 2) {
                      createPollMutation.mutate({ question: pollQuestion, options: pollOptions });
                    }
                  }}
                  disabled={!pollQuestion.trim() || pollOptions.filter(o => o.trim()).length < 2 || createPollMutation.isPending}
                  data-testid="button-submit-poll"
                >
                  {createPollMutation.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : "Create Poll"}
                </RetroButton>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Schedule Message Modal */}
      {showScheduleModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50">
          <div className={cn(
            "w-[350px] max-w-[90vw] rounded-md border-2 shadow-lg",
            isDark 
              ? "bg-[#1a1a1a] border-[#404040]" 
              : "bg-[#ececec] border-[#c0c0c0]"
          )}>
            <div className={cn(
              "flex items-center justify-between px-3 py-2 border-b",
              isDark ? "border-[#404040] bg-[#2a2a2a]" : "border-[#c0c0c0] bg-[#f0f0f0]"
            )}>
              <div className="flex items-center gap-2">
                <CalendarClock className="w-4 h-4" />
                <span className="text-sm font-bold">Schedule Message</span>
              </div>
              <RetroButton
                size="icon"
                variant="ghost"
                onClick={() => setShowScheduleModal(false)}
                data-testid="button-close-schedule-modal"
              >
                <X className="w-4 h-4" />
              </RetroButton>
            </div>
            <div className="p-4 space-y-4">
              <div>
                <label className="text-sm font-medium mb-1 block">Message Preview</label>
                <div className={cn(
                  "px-3 py-2 text-sm rounded border",
                  isDark 
                    ? "bg-[#2a2a2a] border-[#404040] text-white" 
                    : "bg-white border-[#c0c0c0] text-black"
                )}>
                  {message || "(empty)"}
                </div>
              </div>
              <div>
                <label className="text-sm font-medium mb-1 block">Send At</label>
                <input
                  type="datetime-local"
                  value={scheduleDateTime}
                  onChange={(e) => setScheduleDateTime(e.target.value)}
                  min={new Date(Date.now() + 60000).toISOString().slice(0, 16)}
                  className={cn(
                    "w-full px-3 py-2 text-sm rounded border",
                    isDark 
                      ? "bg-[#2a2a2a] border-[#404040] text-white" 
                      : "bg-white border-[#c0c0c0] text-black"
                  )}
                  data-testid="input-schedule-datetime"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2 border-t border-border">
                <RetroButton
                  variant="ghost"
                  onClick={() => setShowScheduleModal(false)}
                  data-testid="button-cancel-schedule"
                >
                  Cancel
                </RetroButton>
                <RetroButton
                  variant="primary"
                  onClick={() => {
                    if (message.trim() && scheduleDateTime) {
                      scheduleMessageMutation.mutate({ 
                        content: message, 
                        sendAt: new Date(scheduleDateTime).toISOString() 
                      });
                    }
                  }}
                  disabled={!message.trim() || !scheduleDateTime || scheduleMessageMutation.isPending}
                  data-testid="button-submit-schedule"
                >
                  {scheduleMessageMutation.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : "Schedule"}
                </RetroButton>
              </div>
            </div>
          </div>
        </div>
      )}
    </RetroWindow>
  );
}
