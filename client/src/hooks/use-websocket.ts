import { useEffect, useRef, useCallback, useState } from "react";
import { queryClient } from "@/lib/queryClient";

type WebSocketMessage = {
  type: string;
  data?: any;
  error?: string;
};

type MessageHandler = (data: any) => void;

export function useWebSocket(sessionToken: string | null) {
  const wsRef = useRef<WebSocket | null>(null);
  const reconnectTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const [isConnected, setIsConnected] = useState(false);
  const handlersRef = useRef<Map<string, Set<MessageHandler>>>(new Map());

  const connect = useCallback(() => {
    if (!sessionToken || wsRef.current?.readyState === WebSocket.OPEN) {
      return;
    }

    const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
    const ws = new WebSocket(`${protocol}//${window.location.host}/ws`);

    ws.onopen = () => {
      console.log("[WebSocket] Connected, authenticating...");
      ws.send(JSON.stringify({ type: "auth", sessionToken }));
    };

    ws.onmessage = (event) => {
      try {
        const message: WebSocketMessage = JSON.parse(event.data);
        console.log("[WebSocket] Received:", message.type);

        if (message.type === "auth_success") {
          setIsConnected(true);
          console.log("[WebSocket] Authenticated");
        } else if (message.type === "auth_error") {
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

      // Reconnect after 3 seconds
      if (sessionToken) {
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
  }, [sessionToken]);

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
      connect();
    }
    return () => {
      disconnect();
    };
  }, [sessionToken, connect, disconnect]);

  return {
    isConnected,
    send,
    sendTyping,
    on,
    connect,
    disconnect,
  };
}
