import type { Express } from "express";
import { createServer, type Server } from "http";
import { WebSocketServer, WebSocket } from "ws";
import { storage } from "./storage";
import { insertUserSchema, insertMessageSchema, insertFriendSchema, insertConversationSchema, insertTipSchema } from "@shared/schema";
import { z } from "zod";

// Store connected clients for real-time messaging
const clients = new Map<string, WebSocket>();

export async function registerRoutes(httpServer: Server, app: Express): Promise<Server> {
  // WebSocket setup for real-time messaging
  const wss = new WebSocketServer({ server: httpServer, path: "/ws" });

  wss.on("connection", (ws, req) => {
    let userId: string | null = null;

    ws.on("message", async (data) => {
      try {
        const message = JSON.parse(data.toString());

        if (message.type === "auth") {
          userId = message.userId;
          if (userId) {
            clients.set(userId, ws);
            // Update user status to online
            await storage.updateUser(userId, { status: "online" });
          }
        }

        if (message.type === "message" && userId) {
          const msg = await storage.createMessage({
            conversationId: message.conversationId,
            senderId: userId,
            content: message.content,
            formatting: message.formatting,
          });

          // Broadcast to all participants
          const conv = await storage.getConversationWithDetails(message.conversationId);
          if (conv) {
            const sender = await storage.getUser(userId);
            conv.participants.forEach((p: any) => {
              const client = clients.get(p.userId);
              if (client && client.readyState === WebSocket.OPEN) {
                client.send(JSON.stringify({
                  type: "message",
                  data: { ...msg, sender },
                }));
              }
            });
          }
        }

        if (message.type === "typing" && userId) {
          const conv = await storage.getConversationWithDetails(message.conversationId);
          if (conv) {
            conv.participants.forEach((p: any) => {
              if (p.userId !== userId) {
                const client = clients.get(p.userId);
                if (client && client.readyState === WebSocket.OPEN) {
                  client.send(JSON.stringify({
                    type: "typing",
                    data: { userId, conversationId: message.conversationId },
                  }));
                }
              }
            });
          }
        }
      } catch (error) {
        console.error("WebSocket message error:", error);
      }
    });

    ws.on("close", async () => {
      if (userId) {
        clients.delete(userId);
        await storage.updateUser(userId, { status: "offline" });
      }
    });
  });

  // Auth routes
  app.post("/api/auth/login", async (req, res) => {
    try {
      const { walletAddress } = req.body;
      if (!walletAddress) {
        return res.status(400).json({ error: "Wallet address required" });
      }

      let user = await storage.getUserByWallet(walletAddress);
      if (!user) {
        user = await storage.createUser({
          walletAddress,
          status: "online",
          isProfileComplete: false,
        });
      } else {
        user = await storage.updateUser(user.id, { status: "online" }) || user;
      }

      return res.json(user);
    } catch (error: any) {
      console.error("Login error:", error);
      return res.status(500).json({ error: error.message });
    }
  });

  // User routes
  app.get("/api/users/me", async (req, res) => {
    // In a real app, get user from session/JWT
    // For now, we'll check a header
    const walletAddress = req.headers["x-wallet-address"] as string;
    if (!walletAddress) {
      return res.status(401).json({ error: "Not authenticated" });
    }

    const user = await storage.getUserByWallet(walletAddress);
    if (!user) {
      return res.status(401).json({ error: "User not found" });
    }

    return res.json(user);
  });

  app.get("/api/users/search", async (req, res) => {
    try {
      const query = req.query.q as string || "";
      const users = await storage.searchUsers(query);
      return res.json(users);
    } catch (error: any) {
      return res.status(500).json({ error: error.message });
    }
  });

  app.get("/api/users/:id", async (req, res) => {
    try {
      const user = await storage.getUser(req.params.id);
      if (!user) {
        return res.status(404).json({ error: "User not found" });
      }
      return res.json(user);
    } catch (error: any) {
      return res.status(500).json({ error: error.message });
    }
  });

  app.patch("/api/users/:id", async (req, res) => {
    try {
      const updates = req.body;
      const user = await storage.updateUser(req.params.id, updates);
      if (!user) {
        return res.status(404).json({ error: "User not found" });
      }
      return res.json(user);
    } catch (error: any) {
      return res.status(500).json({ error: error.message });
    }
  });

  // Friends routes
  app.get("/api/friends", async (req, res) => {
    try {
      const walletAddress = req.headers["x-wallet-address"] as string;
      if (!walletAddress) {
        return res.status(401).json({ error: "Not authenticated" });
      }

      const user = await storage.getUserByWallet(walletAddress);
      if (!user) {
        return res.status(401).json({ error: "User not found" });
      }

      const friends = await storage.getFriends(user.id);
      return res.json(friends);
    } catch (error: any) {
      return res.status(500).json({ error: error.message });
    }
  });

  app.post("/api/friends", async (req, res) => {
    try {
      const walletAddress = req.headers["x-wallet-address"] as string;
      if (!walletAddress) {
        return res.status(401).json({ error: "Not authenticated" });
      }

      const user = await storage.getUserByWallet(walletAddress);
      if (!user) {
        return res.status(401).json({ error: "User not found" });
      }

      const { friendId } = req.body;
      if (!friendId) {
        return res.status(400).json({ error: "Friend ID required" });
      }

      const friend = await storage.addFriend(user.id, friendId);
      return res.json(friend);
    } catch (error: any) {
      return res.status(400).json({ error: error.message });
    }
  });

  app.post("/api/friends/:id/accept", async (req, res) => {
    try {
      const walletAddress = req.headers["x-wallet-address"] as string;
      if (!walletAddress) {
        return res.status(401).json({ error: "Not authenticated" });
      }

      const user = await storage.getUserByWallet(walletAddress);
      if (!user) {
        return res.status(401).json({ error: "User not found" });
      }

      const friend = await storage.acceptFriend(user.id, req.params.id);
      return res.json(friend);
    } catch (error: any) {
      return res.status(500).json({ error: error.message });
    }
  });

  app.delete("/api/friends/:id", async (req, res) => {
    try {
      const walletAddress = req.headers["x-wallet-address"] as string;
      if (!walletAddress) {
        return res.status(401).json({ error: "Not authenticated" });
      }

      const user = await storage.getUserByWallet(walletAddress);
      if (!user) {
        return res.status(401).json({ error: "User not found" });
      }

      await storage.removeFriend(user.id, req.params.id);
      return res.json({ success: true });
    } catch (error: any) {
      return res.status(500).json({ error: error.message });
    }
  });

  // Conversation routes
  app.get("/api/conversations", async (req, res) => {
    try {
      const walletAddress = req.headers["x-wallet-address"] as string;
      if (!walletAddress) {
        return res.status(401).json({ error: "Not authenticated" });
      }

      const user = await storage.getUserByWallet(walletAddress);
      if (!user) {
        return res.status(401).json({ error: "User not found" });
      }

      const conversations = await storage.getConversations(user.id);
      // Get details for each conversation
      const withDetails = await Promise.all(
        conversations.map((c) => storage.getConversationWithDetails(c.id))
      );
      return res.json(withDetails);
    } catch (error: any) {
      return res.status(500).json({ error: error.message });
    }
  });

  app.post("/api/conversations", async (req, res) => {
    try {
      const walletAddress = req.headers["x-wallet-address"] as string;
      if (!walletAddress) {
        return res.status(401).json({ error: "Not authenticated" });
      }

      const user = await storage.getUserByWallet(walletAddress);
      if (!user) {
        return res.status(401).json({ error: "User not found" });
      }

      const { participantIds, isGroup, name } = req.body;

      if (!participantIds || participantIds.length === 0) {
        return res.status(400).json({ error: "Participants required" });
      }

      // For 1-on-1 conversations, check if one already exists
      if (!isGroup && participantIds.length === 1) {
        const existing = await storage.findDirectConversation(user.id, participantIds[0]);
        if (existing) {
          const withDetails = await storage.getConversationWithDetails(existing.id);
          return res.json(withDetails);
        }
      }

      const conversation = await storage.createConversation(
        { createdBy: user.id, isGroup: isGroup || false, name },
        participantIds
      );

      const withDetails = await storage.getConversationWithDetails(conversation.id);
      return res.json(withDetails);
    } catch (error: any) {
      return res.status(500).json({ error: error.message });
    }
  });

  app.get("/api/conversations/:id", async (req, res) => {
    try {
      const conversation = await storage.getConversationWithDetails(req.params.id);
      if (!conversation) {
        return res.status(404).json({ error: "Conversation not found" });
      }
      return res.json(conversation);
    } catch (error: any) {
      return res.status(500).json({ error: error.message });
    }
  });

  app.get("/api/conversations/:id/messages", async (req, res) => {
    try {
      const limit = parseInt(req.query.limit as string) || 50;
      const messages = await storage.getMessages(req.params.id, limit);
      return res.json(messages);
    } catch (error: any) {
      return res.status(500).json({ error: error.message });
    }
  });

  app.post("/api/conversations/:id/messages", async (req, res) => {
    try {
      const walletAddress = req.headers["x-wallet-address"] as string;
      if (!walletAddress) {
        return res.status(401).json({ error: "Not authenticated" });
      }

      const user = await storage.getUserByWallet(walletAddress);
      if (!user) {
        return res.status(401).json({ error: "User not found" });
      }

      const { content, formatting } = req.body;
      if (!content) {
        return res.status(400).json({ error: "Content required" });
      }

      const message = await storage.createMessage({
        conversationId: req.params.id,
        senderId: user.id,
        content,
        formatting,
      });

      // Notify WebSocket clients
      const conv = await storage.getConversationWithDetails(req.params.id);
      if (conv) {
        conv.participants.forEach((p: any) => {
          const client = clients.get(p.userId);
          if (client && client.readyState === WebSocket.OPEN) {
            client.send(JSON.stringify({
              type: "message",
              data: { ...message, sender: user },
            }));
          }
        });
      }

      return res.json({ ...message, sender: user });
    } catch (error: any) {
      return res.status(500).json({ error: error.message });
    }
  });

  // Tips routes
  app.get("/api/tips", async (req, res) => {
    try {
      const walletAddress = req.headers["x-wallet-address"] as string;
      if (!walletAddress) {
        return res.status(401).json({ error: "Not authenticated" });
      }

      const user = await storage.getUserByWallet(walletAddress);
      if (!user) {
        return res.status(401).json({ error: "User not found" });
      }

      const tips = await storage.getTips(user.id);
      return res.json(tips);
    } catch (error: any) {
      return res.status(500).json({ error: error.message });
    }
  });

  app.post("/api/tips", async (req, res) => {
    try {
      const walletAddress = req.headers["x-wallet-address"] as string;
      if (!walletAddress) {
        return res.status(401).json({ error: "Not authenticated" });
      }

      const user = await storage.getUserByWallet(walletAddress);
      if (!user) {
        return res.status(401).json({ error: "User not found" });
      }

      const { recipientId, tokenType, tokenAddress, tokenId, amount, txHash, conversationId } = req.body;

      if (!recipientId || !tokenType) {
        return res.status(400).json({ error: "Recipient and token type required" });
      }

      // Create message for the tip if in a conversation
      let messageId: string | undefined;
      if (conversationId) {
        const recipient = await storage.getUser(recipientId);
        const message = await storage.createMessage({
          conversationId,
          senderId: user.id,
          content: `Sent ${amount} ${tokenType === "native" ? "APE" : "tokens"} to ${recipient?.username || "user"}`,
          formatting: null,
        });
        messageId = message.id;
      }

      const tip = await storage.createTip({
        senderId: user.id,
        recipientId,
        tokenType,
        tokenAddress,
        tokenId,
        amount,
        txHash,
        status: txHash ? "completed" : "pending",
        messageId,
      });

      return res.json(tip);
    } catch (error: any) {
      return res.status(500).json({ error: error.message });
    }
  });

  return httpServer;
}
