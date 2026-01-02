import { useEffect, useRef, useCallback, useState } from "react";
import { queryClient } from "@/lib/queryClient";
import { playNotificationSound } from "@/lib/notificationSounds";

type WebSocketMessage = {
  type: string;
  data?: any;
  error?: string;
};

type MessageHandler = (data: any) => void;

interface NotificationConfig {
  soundEnabled?: boolean;
  notificationSound?: string;
  currentUserId?: string;
}

export function useWebSocket(sessionToken: string | null, notificationConfig?: NotificationConfig) {
  const wsRef = useRef<WebSocket | null>(null);
  const reconnectTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const sessionTokenRef = useRef<string | null>(sessionToken);
  const notificationConfigRef = useRef<NotificationConfig | undefined>(notificationConfig);
  const [isConnected, setIsConnected] = useState(false);
  const handlersRef = useRef<Map<string, Set<MessageHandler>>>(new Map());
  const isConnectingRef = useRef(false);

  // Keep config in sync
  useEffect(() => {
    notificationConfigRef.current = notificationConfig;
  }, [notificationConfig]);

  // Keep token ref in sync
  useEffect(() => {
    sessionTokenRef.current = sessionToken;
  }, [sessionToken]);

  const connect = useCallback(() => {
    const token = sessionTokenRef.current;
    if (!token || wsRef.current?.readyState === WebSocket.OPEN || isConnectingRef.current) {
      return;
    }
    isConnectingRef.current = true;

    const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
    const ws = new WebSocket(`${protocol}//${window.location.host}/ws`);

    ws.onopen = () => {
      console.log("[WebSocket] Connected, authenticating...");
      ws.send(JSON.stringify({ type: "auth", sessionToken: sessionTokenRef.current }));
    };

    ws.onmessage = (event) => {
      try {
        const message: WebSocketMessage = JSON.parse(event.data);
        console.log("[WebSocket] Received:", message.type);

        if (message.type === "auth_success") {
          setIsConnected(true);
          isConnectingRef.current = false;
          console.log("[WebSocket] Authenticated");
        } else if (message.type === "auth_error") {
          isConnectingRef.current = false;
          console.error("[WebSocket] Auth error:", message.error);
          ws.close();
        } else {
          // Handle different event types with React Query cache invalidation
          switch (message.type) {
            case "message":
              // Invalidate messages for the conversation
              if (message.data?.conversationId) {
                queryClient.invalidateQueries({ 
                  queryKey: ["/api/conversations", message.data.conversationId, "messages"] 
                });
                // Also invalidate conversations list to update last message
                queryClient.invalidateQueries({ queryKey: ["/api/conversations"] });
                
                // Play notification sound if enabled and message is from someone else
                const config = notificationConfigRef.current;
                if (config?.soundEnabled !== false && 
                    message.data?.senderId !== config?.currentUserId) {
                  const sound = config?.notificationSound || "aim-classic";
                  playNotificationSound(sound);
                }
              }
              break;
            case "friend_request":
              // New friend request received
              queryClient.invalidateQueries({ queryKey: ["/api/friends/pending"] });
              break;
            case "friend_accepted":
              // Friend request was accepted
              queryClient.invalidateQueries({ queryKey: ["/api/friends"] });
              queryClient.invalidateQueries({ queryKey: ["/api/friends/pending"] });
              break;
            case "friend_removed":
              // Friend was removed
              queryClient.invalidateQueries({ queryKey: ["/api/friends"] });
              break;
            case "typing":
              // Typing indicators - just broadcast to handlers
              break;
            case "read_receipt":
              // Read receipt - invalidate messages
              if (message.data?.conversationId) {
                queryClient.invalidateQueries({ 
                  queryKey: ["/api/conversations", message.data.conversationId, "messages"] 
                });
              }
              break;
            case "reaction":
              // Reaction added - invalidate messages
              if (message.data?.conversationId) {
                queryClient.invalidateQueries({ 
                  queryKey: ["/api/conversations", message.data.conversationId, "messages"] 
                });
              }
              break;
            case "user_status":
              // User went online/offline
              queryClient.invalidateQueries({ queryKey: ["/api/friends"] });
              break;
            case "ephemeral_cleanup":
              // Ephemeral messages were deleted - refresh all conversation messages and list
              queryClient.invalidateQueries({ 
                predicate: (query: { queryKey: unknown }) => {
                  const key = query.queryKey as string[];
                  return key[0] === "/api/conversations" && key[2] === "messages";
                }
              });
              // Also invalidate conversations list to update last message previews
              queryClient.invalidateQueries({ queryKey: ["/api/conversations"] });
              break;
            case "membership_revoked":
              // User lost access to a token-gated chat - refresh conversations
              queryClient.invalidateQueries({ queryKey: ["/api/conversations"] });
              break;
          }

          // Call registered handlers for this event type
          const handlers = handlersRef.current.get(message.type);
          if (handlers) {
            handlers.forEach((handler) => handler(message.data));
          }
        }
      } catch (error) {
        console.error("[WebSocket] Message parse error:", error);
      }
    };

    ws.onclose = () => {
      console.log("[WebSocket] Disconnected");
      setIsConnected(false);
      wsRef.current = null;
      isConnectingRef.current = false;

      // Reconnect after 3 seconds if we still have a valid token
      if (sessionTokenRef.current) {
        reconnectTimeoutRef.current = setTimeout(() => {
          console.log("[WebSocket] Reconnecting...");
          connect();
        }, 3000);
      }
    };

    ws.onerror = (error) => {
      console.error("[WebSocket] Error:", error);
    };

    wsRef.current = ws;
  }, []); // No dependencies - uses refs for stable reference

  const disconnect = useCallback(() => {
    if (reconnectTimeoutRef.current) {
      clearTimeout(reconnectTimeoutRef.current);
      reconnectTimeoutRef.current = null;
    }
    if (wsRef.current) {
      wsRef.current.close();
      wsRef.current = null;
    }
    setIsConnected(false);
  }, []);

  const send = useCallback((type: string, data: any) => {
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({ type, ...data }));
    }
  }, []);

  const sendTyping = useCallback((conversationId: string) => {
    send("typing", { conversationId });
  }, [send]);

  const on = useCallback((eventType: string, handler: MessageHandler) => {
    if (!handlersRef.current.has(eventType)) {
      handlersRef.current.set(eventType, new Set());
    }
    handlersRef.current.get(eventType)!.add(handler);

    // Return cleanup function
    return () => {
      handlersRef.current.get(eventType)?.delete(handler);
    };
  }, []);

  // Connect when we have a session token
  useEffect(() => {
    if (sessionToken) {
      // Use a small delay to ensure token ref is updated
      const timer = setTimeout(() => {
        connect();
      }, 100);
      return () => clearTimeout(timer);
    } else {
      // No token - disconnect
      disconnect();
    }
  }, [sessionToken]); // eslint-disable-line react-hooks/exhaustive-deps

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      disconnect();
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  return {
    isConnected,
    send,
    sendTyping,
    on,
    connect,
    disconnect,
  };
}
