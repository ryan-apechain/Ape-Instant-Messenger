import type { Express, Request, Response, NextFunction } from "express";
import { createServer, type Server } from "http";
import { WebSocketServer, WebSocket } from "ws";
import crypto from "crypto";
import fs from "fs";
import path from "path";
import { storage } from "./storage";
import { 
  generateAuthChallenge,
  verifyAuthSignature,
  createSession,
  getSession,
  invalidateSession,
  type AuthSession,
} from "./auth";
import { registerObjectStorageRoutes, ObjectStorageService } from "./replit_integrations/object_storage";
import { getUserFeels, getAllAvailableFeels, FEELS_CONTRACT_ADDRESS } from "./feels";
import { verifyTokenAccess, getTokenInfo, generateInviteCode, type TokenStandard } from "./tokenGating";
import { insertUserSchema, insertMessageSchema, insertFriendSchema, insertConversationSchema, insertTipSchema } from "@shared/schema";
import { z } from "zod";
import { cookieSessionToken, requestSessionToken, setSessionCookie, clearSessionCookie, isSameOrigin, protectCookieRequests } from "./sessionTransport";
import { tipRequestSchema, verifyNativeTip, TipVerificationError } from "./tipVerification";
import type { Address } from "viem";

import { updateProfileSchema, toPublicUser } from "@shared/userProfile";
import { validUploadMetadata } from "./replit_integrations/object_storage/uploadPolicy";
import { AttachmentAccessError } from "./replit_integrations/object_storage/messageAttachments";
import { AUTH_CHAIN_ID } from "./walletVerification";
import { consumeRate, findPartnerOrigin, partnerCors, partnerSessionAllowed, partnerRateLimit } from "./partnerPolicy";
import { registerPartnerManagement } from "./partnerManagement";
import { PartnerRealtime, publicGraph } from "./partnerRealtime";
import { registerPartnerWorkflows } from "./partnerWorkflows";
import { storageEvents } from "./storageEvents";
import { db } from "./db";
import { conversationParticipants } from "../shared/schema";
import { and, eq } from "drizzle-orm";
import { registerApiContract } from "./apiContract";

// Store connected clients for real-time messaging
const clients = new PartnerRealtime();

// Helper to check if a user is a participant in a conversation
async function isConversationMember(userId: string, conversationId: string): Promise<boolean> {
  const conversation = await storage.getConversationWithDetails(conversationId);
  if (!conversation) return false;
  return conversation.participants.some((p: any) => p.userId === userId);
}

// Extend Express Request to include session
declare global {
  namespace Express {
    interface Request {
      authSession?: AuthSession;
    }
  }
}

// Authentication middleware
async function authMiddleware(req: Request, res: Response, next: NextFunction) {
  const sessionToken = requestSessionToken(req);
  
  if (!sessionToken) {
    return res.status(401).json({ error: "Authentication required" });
  }
  
  const session = getSession(sessionToken);
  if (!session) {
    return res.status(401).json({ error: "Invalid or expired session" });
  }
  try {
    if (!await partnerSessionAllowed(session, req)) return res.status(403).json({ error: "Partner messaging access disabled" });
    if (session.partnerId && (!consumeRate(`partner:${session.partnerId}`, await partnerRateLimit(session.partnerId)) ||
        !consumeRate(`${session.partnerId}:${session.userId}`, await partnerRateLimit(session.partnerId)))) {
      res.set("Retry-After", "60");
      return res.status(429).json({ error: "Partner request limit exceeded" });
    }
  } catch { return res.status(503).json({ error: "Partner policy unavailable" }); }
  
  req.authSession = session;
  next();
}

export async function registerRoutes(httpServer: Server, app: Express): Promise<Server> {
  registerApiContract(app);
  app.use(partnerCors());
  app.use("/api", protectCookieRequests);
  app.use("/api", (req, res, next) => {
    res.set("Cache-Control", "no-store");
    const routePath = req.path;
    const json = res.json.bind(res);
    res.json = ((body: unknown) => {
      const accountResponse = routePath === "/users/me" || routePath === "/auth/verify" ||
        (req.method === "PATCH" && routePath === `/users/${req.authSession?.userId}`);
      return json(accountResponse ? body : publicGraph(body));
    }) as typeof res.json;
    next();
  });
  registerPartnerManagement(app, authMiddleware, id => clients.revokePartner(id));
  registerPartnerWorkflows(app, authMiddleware, clients);

  const publishConversation = async (id: string, type = "conversation_updated") => {
    const conversation = await storage.getConversationWithDetails(id);
    if (!conversation) return;
    if (conversation.lastMessage) {
      conversation.lastMessage.sender = await storage.getUser(conversation.lastMessage.senderId);
    }
    for (const participant of conversation.participants) {
      if (participant.hiddenAt) continue;
      const counts = await storage.getUnreadCounts(participant.userId);
      const unreadCount = counts.find(c => c.conversationId === id)?.unreadCount || 0;
      clients.send(participant.userId, type, { conversation: { ...conversation, unreadCount } });
      clients.send(participant.userId, "unread_updated", { conversationId: id, unreadCount });
    }
  };
  const onConversation = (id: string) => { void publishConversation(id).catch(() => console.error("Conversation event delivery failed")); };
  storageEvents.on("conversation", onConversation);
  httpServer.on("close", () => storageEvents.off("conversation", onConversation));

  const publishFriends = async (userId: string) => {
    clients.send(userId, "friends_updated", {
      ...await storage.getFriends(userId), pending: await storage.getPendingFriendRequests(userId),
    });
  };
  const publishPresence = async (userId: string) => {
    const user = await storage.getUser(userId);
    if (!user) return;
    const { friends } = await storage.getFriends(userId);
    for (const friend of friends) clients.send(friend.friendId, "presence_updated", { user: toPublicUser(user) });
  };
  // New events are additive; keep the legacy event names for older clients.
  app.use("/api", (req, res, next) => {
    const routePath = req.path;
    res.on("finish", () => {
      if (res.statusCode >= 400 || !req.authSession) return;
      const publish = async () => {
        const path = routePath;
        if (req.method === "POST" && path.startsWith("/friends")) {
          await publishFriends(req.authSession!.userId);
          const otherId = path.match(/^\/friends\/([^/]+)\/accept$/)?.[1] || req.body?.friendId;
          if (typeof otherId === "string") await publishFriends(otherId);
        } else if (req.method === "DELETE" && /^\/friends\/[^/]+$/.test(path)) {
          await publishFriends(req.authSession!.userId);
          await publishFriends(decodeURIComponent(path.split("/")[2]));
        } else if (req.method === "PATCH" && path.startsWith("/users/")) {
          await publishPresence(req.authSession!.userId);
        }
        const poll = path.match(/^\/polls\/([^/]+)\/vote$/);
        if (poll && ["POST", "DELETE"].includes(req.method)) {
          const message = await storage.getPollMessageByOption(poll[1]);
          if (!message) return;
          const conversation = await storage.getConversationWithDetails(message.conversationId);
          for (const participant of conversation?.participants || []) {
            clients.send(participant.userId, "poll_updated", {
              conversationId: message.conversationId, messageId: message.id,
              poll: await storage.getPollWithDetails(message.id, participant.userId),
            });
          }
        }
      };
      void publish().catch(() => console.error("Partner event delivery failed"));
    });
    next();
  });
  // WebSocket setup for real-time messaging
  // Only claim chat upgrades. A path-bound WebSocketServer attached directly
  // to HTTP also rejects Vite's /vite-hmr upgrades before Vite can handle them.
  const wss = new WebSocketServer({ noServer: true, maxPayload: 65536 });
  const upgradeChat: Parameters<Server["on"]>[1] = (request: any, socket: any, head: any) => {
    let pathname: string;
    try { pathname = new URL(request.url || "/", "http://chat.internal").pathname; } catch { socket.destroy(); return; }
    if (pathname !== "/ws") return;
    wss.handleUpgrade(request, socket, head, connection => wss.emit("connection", connection, request));
  };
  httpServer.on("upgrade", upgradeChat);
  const sessionCheck = setInterval(() => clients.recheck(), 15000);
  sessionCheck.unref();
  httpServer.on("close", () => {
    clearInterval(sessionCheck);
    httpServer.off("upgrade", upgradeChat);
    wss.close();
  });

  wss.on("connection", (ws, req) => {
    let authenticatedSession: AuthSession | null = null;
    let authenticatedToken: string | undefined;
    let authenticating = false;
    const authTimeout = setTimeout(() => { if (!authenticatedSession) ws.close(1008, "Authentication required"); }, 10000);
    authTimeout.unref();

    ws.on("message", async (data) => {
      try {
        const message = JSON.parse(data.toString());

        if (message.type === "auth") {
          if (authenticatedSession || authenticating) { ws.close(1008, "Already authenticated"); return; }
          authenticating = true;
          // Authenticate WebSocket connection with session token
          const cookieToken = cookieSessionToken(req);
          const token = cookieToken ? (isSameOrigin(req) ? cookieToken : undefined) : message.sessionToken;
          const session = typeof token === "string" ? getSession(token) : undefined;
          const originId = req.headers.origin && !isSameOrigin(req) ? await findPartnerOrigin(req, message.partnerId) : undefined;
          const originAllowed = !req.headers.origin || isSameOrigin(req) || !!originId;
          if (session && originAllowed && (!originId || originId === session.partnerId) && await partnerSessionAllowed(session)) {
            authenticatedSession = session;
            authenticatedToken = token;
            if (!clients.add(ws, session, token!)) return;
            clearTimeout(authTimeout);
            // Update user status to online
            await storage.updateUser(session.userId, { status: "online" });
            ws.send(JSON.stringify({ type: "auth_success", userId: session.userId }));
            void publishPresence(session.userId).catch(() => {});
          } else {
            ws.send(JSON.stringify({ type: "auth_error", error: "Invalid session" }));
            ws.close();
          }
          return;
        }

        // Reject messages if not authenticated
        if (!authenticatedSession || !authenticatedToken || getSession(authenticatedToken) !== authenticatedSession) {
          ws.send(JSON.stringify({ type: "error", error: "Not authenticated" }));
          ws.close(1008, "Session expired");
          return;
        }
        if (!await partnerSessionAllowed(authenticatedSession) || !consumeRate(`ws:${authenticatedSession.partnerId || "app"}:${authenticatedSession.userId}`,
          authenticatedSession.partnerId ? await partnerRateLimit(authenticatedSession.partnerId) : 120) ||
          (authenticatedSession.partnerId && !consumeRate(`partner:${authenticatedSession.partnerId}`, await partnerRateLimit(authenticatedSession.partnerId)))) {
          ws.close(1008, "Access denied"); return;
        }

        if (message.type === "message") {
          if (!z.object({
            conversationId: z.string().min(1).max(255),
            content: z.string().min(1).max(10000),
            formatting: z.object({ bold: z.boolean().optional(), italic: z.boolean().optional(), underline: z.boolean().optional(), color: z.string().max(20).optional() }).strict().optional(),
          }).safeParse(message).success) {
            ws.send(JSON.stringify({ type: "error", error: "Invalid message" })); return;
          }
          // Verify user is a member of the conversation
          const isMember = await isConversationMember(authenticatedSession.userId, message.conversationId);
          if (!isMember) {
            ws.send(JSON.stringify({ type: "error", error: "Not a member of this conversation" }));
            return;
          }

          const msg = await storage.createMessage({
            conversationId: message.conversationId,
            senderId: authenticatedSession.userId,
            content: message.content,
            formatting: message.formatting,
          });

          // Broadcast to all participants
          const conv = await storage.getConversationWithDetails(message.conversationId);
          if (conv) {
            const sender = await storage.getUser(authenticatedSession.userId);
            conv.participants.forEach((p: any) => {
              const client = clients.get(p.userId);
              if (client && client.ws.readyState === WebSocket.OPEN) {
                client.ws.send(JSON.stringify({
                  type: "message",
                  data: { ...msg, sender },
                }));
              }
            });
          }
        }

        if (message.type === "typing") {
          if (typeof message.conversationId !== "string" || message.conversationId.length > 255) return;
          // Verify user is a member of the conversation
          const isMember = await isConversationMember(authenticatedSession.userId, message.conversationId);
          if (!isMember) {
            return; // Silently ignore typing for non-member conversations
          }

          const conv = await storage.getConversationWithDetails(message.conversationId);
          if (conv) {
            const typingUser = await storage.getUser(authenticatedSession.userId);
            conv.participants.forEach((p: any) => {
              if (p.userId !== authenticatedSession!.userId) {
                const client = clients.get(p.userId);
                if (client && client.ws.readyState === WebSocket.OPEN) {
                  client.ws.send(JSON.stringify({
                    type: "typing",
                    data: { userId: authenticatedSession!.userId, user: typingUser ? toPublicUser(typingUser) : undefined, conversationId: message.conversationId },
                  }));
                }
              }
            });
          }
        }
      } catch (error) {
        if (error instanceof AttachmentAccessError) {
          ws.send(JSON.stringify({ type: "error", error: error.message }));
          return;
        }
        console.error("WebSocket message error");
      }
    });

    ws.on("close", async () => {
      clearTimeout(authTimeout);
      clients.remove(ws);
      if (authenticatedSession) {
        if (!clients.has(authenticatedSession.userId)) {
          await storage.updateUser(authenticatedSession.userId, { status: "offline" });
          void publishPresence(authenticatedSession.userId).catch(() => {});
        }
      }
    });
  });

  // Register object storage routes for file uploads
  registerObjectStorageRoutes(app, authMiddleware);

  // Legacy login endpoint - redirects to secure flow
  // This endpoint is deprecated; use /api/auth/challenge + /api/auth/verify
  app.post("/api/auth/login", async (req, res) => {
    return res.status(400).json({ 
      error: "This endpoint is deprecated. Use /api/auth/challenge and /api/auth/verify for secure authentication.",
      hint: "Request a challenge, sign it with your wallet, then verify the signature."
    });
  });

  // Auth routes - Challenge/Response flow (legacy)
  app.post("/api/auth/challenge", async (req, res) => {
    try {
      if (!consumeRate(`auth:${req.socket.remoteAddress}`, 30)) return res.sendStatus(429);
      const { walletAddress } = req.body;
      if (!z.string().regex(/^0x[a-fA-F0-9]{40}$/).safeParse(walletAddress).success) {
        return res.status(400).json({ error: "Wallet address required" });
      }

      const challenge = generateAuthChallenge(walletAddress, req.partnerOriginId);
      return res.json({ challenge, chainId: AUTH_CHAIN_ID });
    } catch (error: any) {
      console.error("Challenge generation error");
      return res.status(500).json({ error: error.message });
    }
  });

  app.post("/api/auth/verify", async (req, res) => {
    try {
      const { walletAddress, signature } = req.body;
      if (!z.string().regex(/^0x[a-fA-F0-9]{40}$/).safeParse(walletAddress).success
        || !z.string().regex(/^0x[0-9a-fA-F]+$/).max(32770).safeParse(signature).success
        || (req.body.chainId !== undefined && req.body.chainId !== AUTH_CHAIN_ID)) {
        return res.status(400).json({ error: "Wallet address and signature required" });
      }

      const result = await verifyAuthSignature(walletAddress, signature, req.partnerOriginId);
      if (!result.valid) {
        return res.status(401).json({ error: result.error });
      }

      // Get or create user
      let user = await storage.getUserByWallet(walletAddress);
      if (!user) {
        user = await storage.createUser({
          walletAddress: walletAddress.toLowerCase(),
          status: "online",
          isProfileComplete: false,
        });
      } else {
        user = await storage.updateUser(user.id, { status: "online" }) || user;
      }

      // Create session
      const session = createSession(result.sessionToken!, user.id, walletAddress, req.partnerOriginId);
      if (!await partnerSessionAllowed(session, req)) {
        invalidateSession(result.sessionToken!);
        return res.status(403).json({ error: "Partner messaging access disabled" });
      }

      if (req.headers["x-session-mode"] === "cookie") {
        setSessionCookie(res, result.sessionToken!, session.expiresAt);
        res.setHeader("Cache-Control", "no-store");
        return res.json({ user, expiresAt: session.expiresAt });
      }

      res.setHeader("Cache-Control", "no-store");
      return res.json({
        user,
        sessionToken: result.sessionToken,
        expiresAt: session.expiresAt,
      });
    } catch (error: any) {
      console.error("Verification error");
      return res.status(500).json({ error: error.message });
    }
  });

  // Static file download for user stories CSV
  app.get("/api/download/user-stories", (req, res) => {
    const filePath = path.join(process.cwd(), "client/public/user_stories_export.csv");
    
    if (fs.existsSync(filePath)) {
      res.setHeader("Content-Type", "text/csv");
      res.setHeader("Content-Disposition", "attachment; filename=user_stories_export.csv");
      fs.createReadStream(filePath).pipe(res);
    } else {
      res.status(404).json({ error: "File not found" });
    }
  });

  app.post("/api/auth/logout", authMiddleware, async (req, res) => {
    try {
      const sessionToken = requestSessionToken(req)!;
      invalidateSession(sessionToken);
      clearSessionCookie(res);
      
      if (req.authSession) {
        await storage.updateUser(req.authSession.userId, { status: "offline" });
      }
      
      return res.json({ success: true });
    } catch (error: any) {
      return res.status(500).json({ error: error.message });
    }
  });

  // Client-reported SDK wallets are not proof of ownership. Until there is a
  // server-verified linking flow, do not accept new linked-wallet claims.
  app.post("/api/auth/sync-linked-wallets", authMiddleware, async (req, res) => {
    try {
      const parsed = z.object({
        linkedWallets: z.array(z.string().regex(/^0x[a-fA-F0-9]{40}$/)).max(100),
      }).strict().safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ error: "Invalid linked wallets" });
      }
      if (parsed.data.linkedWallets.length > 0) {
        return res.status(403).json({
          error: "Linked wallets require server-verified proof of ownership and are not supported",
        });
      }

      // Still allow users to clear old, unverified claims.
      const user = await storage.updateUser(req.authSession!.userId, {
        linkedWallets: null,
      });
      if (!user) return res.status(404).json({ error: "User not found" });
      
      return res.json({ 
        success: true, 
        linkedWallets: user?.linkedWallets || [],
      });
    } catch (error: any) {
      console.error("Error syncing linked wallets");
      return res.status(500).json({ error: error.message });
    }
  });

  // User routes
  app.get("/api/users/me", authMiddleware, async (req, res) => {
    const user = await storage.getUser(req.authSession!.userId);
    if (!user) {
      return res.status(404).json({ error: "User not found" });
    }
    return res.json(user);
  });

  app.get("/api/users/search", authMiddleware, async (req, res) => {
    try {
      const query = typeof req.query.q === "string" ? req.query.q : "";
      const users = await storage.searchUsers(query);
      return res.json(users.map(toPublicUser));
    } catch (error: any) {
      return res.status(500).json({ error: error.message });
    }
  });

  // Suggested Buddies route - MUST be before /api/users/:id to avoid matching "suggested" as an ID
  app.get("/api/users/suggested", authMiddleware, async (req, res) => {
    try {
      const limit = parseInt(req.query.limit as string) || 10;
      const suggested = await storage.getSuggestedBuddies(req.authSession!.userId, limit);
      return res.json(suggested);
    } catch (error: any) {
      return res.status(500).json({ error: error.message });
    }
  });

  // User Directory - list all users alphabetically with pagination
  app.get("/api/users/directory", authMiddleware, async (req, res) => {
    try {
      const search = req.query.q as string | undefined;
      const limit = Math.min(parseInt(req.query.limit as string) || 50, 100);
      const cursor = req.query.cursor as string | undefined;
      
      const result = await storage.listAllUsers({
        search,
        limit,
        cursor,
        excludeUserId: req.authSession!.userId,
      });
      
      return res.json(result);
    } catch (error: any) {
      return res.status(500).json({ error: error.message });
    }
  });

  app.get("/api/users/:id", authMiddleware, async (req, res) => {
    try {
      const user = await storage.getPublicUser(req.params.id);
      if (!user) {
        return res.status(404).json({ error: "User not found" });
      }
      return res.json(toPublicUser(user));
    } catch (error: any) {
      return res.status(500).json({ error: error.message });
    }
  });

  app.patch("/api/users/:id", authMiddleware, async (req, res) => {
    try {
      // Only allow users to update their own profile
      if (req.authSession!.userId !== req.params.id) {
        return res.status(403).json({ error: "Not authorized to update this user" });
      }

      const updates = updateProfileSchema.safeParse(req.body);
      if (!updates.success) {
        return res.status(400).json({ error: "Invalid profile update" });
      }
      const profilePicture = updates.data.profilePicture;
      if (typeof profilePicture === "string" && profilePicture.startsWith("/objects/")) {
        const currentUser = await storage.getUser(req.authSession!.userId);
        if (profilePicture !== currentUser?.profilePicture &&
          !await new ObjectStorageService().publishProfileImage(profilePicture, req.authSession!.userId)) {
          return res.status(403).json({ error: "Profile image access denied" });
        }
      }
      const user = await storage.updateUserProfile(req.params.id, updates.data);
      if (!user) {
        return res.status(404).json({ error: "User not found" });
      }
      return res.json(user);
    } catch (error: any) {
      return res.status(500).json({ error: "Unable to update profile" });
    }
  });

  // Feels (Otherside stickers) routes
  app.get("/api/feels", authMiddleware, async (req, res) => {
    try {
      const user = await storage.getUser(req.authSession!.userId);
      if (!user?.walletAddress) {
        return res.json({ owned: [], available: [], contractAddress: FEELS_CONTRACT_ADDRESS });
      }

      const owned = await getUserFeels(user.walletAddress);
      const available = await getAllAvailableFeels();
      
      return res.json({ 
        owned, 
        available,
        contractAddress: FEELS_CONTRACT_ADDRESS 
      });
    } catch (error: any) {
      console.error("Feels fetch error");
      return res.json({ owned: [], available: [], contractAddress: FEELS_CONTRACT_ADDRESS });
    }
  });

  // NFT routes - Fetch NFTs from wallet using ApeChain
  app.get("/api/users/me/nfts", authMiddleware, (req, _res, next) => {
    req.url = `/api/nfts/${encodeURIComponent(req.authSession!.walletAddress)}`;
    next();
  });
  app.get("/api/nfts/:walletAddress", authMiddleware, async (req, res) => {
    try {
      const { walletAddress } = req.params;
      
      // Using Alchemy NFT API for ApeChain
      const alchemyApiKey = process.env.ALCHEMY_API_KEY;
      
      if (!alchemyApiKey) {
        // Return empty array if no API key configured
        return res.json([]);
      }
      
      // ApeChain mainnet endpoint
      const url = `https://apechain-mainnet.g.alchemy.com/nft/v3/${alchemyApiKey}/getNFTsForOwner?owner=${walletAddress}&withMetadata=true&pageSize=50`;
      
      const response = await fetch(url, {
        headers: { "accept": "application/json" }
      });
      
      if (!response.ok) {
        console.error("Alchemy API error");
        return res.json([]);
      }
      
      const data = await response.json();
      
      // Transform to our NFT format
      const nfts = (data.ownedNfts || []).map((nft: any) => ({
        contractAddress: nft.contract?.address || "",
        tokenId: nft.tokenId || "",
        name: nft.name || nft.title || `Token #${nft.tokenId}`,
        image: nft.image?.cachedUrl || nft.image?.thumbnailUrl || nft.image?.originalUrl || nft.raw?.metadata?.image || "",
        collection: nft.contract?.name || "Unknown Collection",
      })).filter((nft: any) => nft.image); // Only return NFTs with images
      
      return res.json(nfts);
    } catch (error: any) {
      console.error("NFT fetch error");
      return res.json([]);
    }
  });

  // NFT routes - Fetch NFTs from multiple wallet addresses (for Glyph linked wallets)
  app.post("/api/nfts/multi", authMiddleware, async (req, res) => {
    try {
      const { walletAddresses } = req.body;
      
      if (!Array.isArray(walletAddresses) || walletAddresses.length === 0) {
        return res.json([]);
      }

      // Using Alchemy NFT API for ApeChain
      const alchemyApiKey = process.env.ALCHEMY_API_KEY;
      
      if (!alchemyApiKey) {
        return res.json([]);
      }
      
      // Fetch NFTs from all wallet addresses in parallel
      const allNfts: any[] = [];
      const seenKeys = new Set<string>();
      
      await Promise.all(walletAddresses.map(async (walletAddress: string) => {
        try {
          const url = `https://apechain-mainnet.g.alchemy.com/nft/v3/${alchemyApiKey}/getNFTsForOwner?owner=${walletAddress}&withMetadata=true&pageSize=50`;
          
          const response = await fetch(url, {
            headers: { "accept": "application/json" }
          });
          
          if (!response.ok) {
            console.error("Alchemy API error");
            return;
          }
          
          const data = await response.json();
          
          // Transform and add NFTs, including which wallet owns them
          (data.ownedNfts || []).forEach((nft: any) => {
            const key = `${nft.contract?.address}-${nft.tokenId}`;
            if (seenKeys.has(key)) return; // Dedupe
            seenKeys.add(key);
            
            const image = nft.image?.cachedUrl || nft.image?.thumbnailUrl || nft.image?.originalUrl || nft.raw?.metadata?.image || "";
            if (!image) return; // Skip NFTs without images
            
            allNfts.push({
              contractAddress: nft.contract?.address || "",
              tokenId: nft.tokenId || "",
              name: nft.name || nft.title || `Token #${nft.tokenId}`,
              image,
              collection: nft.contract?.name || "Unknown Collection",
              ownerWallet: walletAddress,
            });
          });
        } catch (err) {
          console.error("Error fetching NFTs");
        }
      }));
      
      return res.json(allNfts);
    } catch (error: any) {
      console.error("Multi-wallet NFT fetch error");
      return res.json([]);
    }
  });

  // NFT metadata endpoint - Fetch metadata for a specific NFT by contract and tokenId
  app.get("/api/nfts/metadata/:contractAddress/:tokenId", authMiddleware, async (req, res) => {
    try {
      const { contractAddress, tokenId } = req.params;
      
      const alchemyApiKey = process.env.ALCHEMY_API_KEY;
      
      if (!alchemyApiKey) {
        return res.status(404).json({ error: "NFT not found" });
      }
      
      // Use Alchemy getNFTMetadata endpoint
      const url = `https://apechain-mainnet.g.alchemy.com/nft/v3/${alchemyApiKey}/getNFTMetadata?contractAddress=${contractAddress}&tokenId=${tokenId}&refreshCache=false`;
      
      const response = await fetch(url, {
        headers: { "accept": "application/json" }
      });
      
      if (!response.ok) {
        console.error("Alchemy NFT metadata error");
        return res.status(404).json({ error: "NFT not found" });
      }
      
      const nft = await response.json();
      
      // Transform to our format
      return res.json({
        contractAddress: nft.contract?.address || contractAddress,
        tokenId: nft.tokenId || tokenId,
        name: nft.name || nft.title || `Token #${tokenId}`,
        image: nft.image?.cachedUrl || nft.image?.thumbnailUrl || nft.image?.originalUrl || nft.raw?.metadata?.image || "",
        collection: nft.contract?.name || "Unknown Collection",
      });
    } catch (error: any) {
      console.error("NFT metadata fetch error");
      return res.status(404).json({ error: "NFT not found" });
    }
  });

  // GIF search routes - Using GIPHY API
  app.get("/api/gifs/search", authMiddleware, async (req, res) => {
    try {
      const query = req.query.q as string;
      if (!query) {
        return res.json([]);
      }

      const giphyApiKey = process.env.GIPHY_API_KEY;
      if (!giphyApiKey) {
        // Return empty array if no API key configured
        return res.json([]);
      }

      // Use trending endpoint for "trending" query, otherwise search
      const isTrending = query.toLowerCase() === "trending";
      const endpoint = isTrending
        ? `https://api.giphy.com/v1/gifs/trending?api_key=${giphyApiKey}&limit=20&rating=pg-13`
        : `https://api.giphy.com/v1/gifs/search?api_key=${giphyApiKey}&q=${encodeURIComponent(query)}&limit=20&rating=pg-13`;

      const response = await fetch(endpoint);
      
      if (!response.ok) {
        console.error("GIPHY API error");
        return res.json([]);
      }

      const data = await response.json();
      
      // Transform to simpler format
      const gifs = (data.data || []).map((gif: any) => ({
        id: gif.id,
        url: gif.images?.original?.url || gif.images?.downsized?.url || "",
        preview: gif.images?.fixed_width_small?.url || gif.images?.fixed_width?.url || "",
      })).filter((gif: any) => gif.url && gif.preview);

      return res.json(gifs);
    } catch (error: any) {
      console.error("GIF search error");
      return res.json([]);
    }
  });

  // Friends routes
  app.get("/api/friends", authMiddleware, async (req, res) => {
    try {
      const friends = await storage.getFriends(req.authSession!.userId);
      return res.json(friends);
    } catch (error: any) {
      return res.status(500).json({ error: error.message });
    }
  });

  app.get("/api/friends/pending", authMiddleware, async (req, res) => {
    try {
      const pendingRequests = await storage.getPendingFriendRequests(req.authSession!.userId);
      return res.json(pendingRequests);
    } catch (error: any) {
      return res.status(500).json({ error: error.message });
    }
  });

  app.post("/api/friends", authMiddleware, async (req, res) => {
    try {
      const { friendId } = req.body;
      if (!friendId) {
        return res.status(400).json({ error: "Friend ID required" });
      }

      const friend = await storage.addFriend(req.authSession!.userId, friendId);
      
      // Notify the recipient of the friend request via WebSocket
      const recipientClient = clients.get(friendId);
      if (recipientClient && recipientClient.ws.readyState === WebSocket.OPEN) {
        const sender = await storage.getUser(req.authSession!.userId);
        recipientClient.ws.send(JSON.stringify({
          type: "friend_request",
          data: { from: sender, friendshipId: friend.id },
        }));
      }
      
      return res.json(friend);
    } catch (error: any) {
      return res.status(400).json({ error: error.message });
    }
  });

  app.post("/api/friends/:id/accept", authMiddleware, async (req, res) => {
    try {
      const friend = await storage.acceptFriend(req.authSession!.userId, req.params.id);
      
      if (friend) {
        // Notify the original requester that their request was accepted
        const requesterClient = clients.get(req.params.id);
        if (requesterClient && requesterClient.ws.readyState === WebSocket.OPEN) {
          const accepter = await storage.getUser(req.authSession!.userId);
          requesterClient.ws.send(JSON.stringify({
            type: "friend_accepted",
            data: { by: accepter, friendshipId: friend.id },
          }));
        }
      }
      
      return res.json(friend);
    } catch (error: any) {
      return res.status(500).json({ error: error.message });
    }
  });

  app.delete("/api/friends/:id", authMiddleware, async (req, res) => {
    try {
      await storage.removeFriend(req.authSession!.userId, req.params.id);
      
      // Notify the friend that they were removed
      const friendClient = clients.get(req.params.id);
      if (friendClient && friendClient.ws.readyState === WebSocket.OPEN) {
        friendClient.ws.send(JSON.stringify({
          type: "friend_removed",
          data: { by: req.authSession!.userId },
        }));
      }
      
      return res.json({ success: true });
    } catch (error: any) {
      return res.status(500).json({ error: error.message });
    }
  });

  // Conversation routes
  app.get("/api/conversations", authMiddleware, async (req, res) => {
    try {
      const currentUserId = req.authSession!.userId;
      const conversations = await storage.getConversations(currentUserId);
      // Get details for each conversation
      const withDetails = await Promise.all(
        conversations.map((c) => storage.getConversationWithDetails(c.id))
      );
      // Get unread counts
      const unreadCounts = await storage.getUnreadCounts(currentUserId);
      const unreadMap = new Map(unreadCounts.map((u) => [u.conversationId, u.unreadCount]));
      
      // Attach unread count and convenient display fields for the other participant(s)
      const withUnread = withDetails.map((conv) => {
        // Find the other participant(s) - everyone except current user
        const otherParticipants = conv.participants
          ?.filter((p: any) => p.userId !== currentUserId)
          .map((p: any) => p.user) || [];
        
        // For 1-on-1 chats, provide direct access to the other user's info
        const otherUser = otherParticipants.length === 1 ? otherParticipants[0] : null;
        
        return {
          ...conv,
          unreadCount: unreadMap.get(conv.id) || 0,
          // Convenient fields for displaying conversation icon/name
          otherParticipants,
          displayPicture: otherUser?.profilePicture || null,
          displayName: conv.name || otherUser?.username || 'Group Chat',
        };
      });
      return res.json(withUnread);
    } catch (error: any) {
      return res.status(500).json({ error: error.message });
    }
  });

  // Mark conversation as read
  app.post("/api/conversations/:id/read", authMiddleware, async (req, res) => {
    try {
      if (!await isConversationMember(req.authSession!.userId, req.params.id)) return res.sendStatus(403);
      const marked = await storage.markMessagesAsRead(req.params.id, req.authSession!.userId);
      const user = await storage.getUser(req.authSession!.userId);
      if (user?.readReceiptsEnabled) {
        const page = await storage.getMessages(req.params.id, 50);
        for (const message of page.messages.filter(m => m.senderId !== user.id)) {
          await storage.addMessageReadReceipt(message.id, user.id);
        }
        const conversation = await storage.getConversationWithDetails(req.params.id);
        for (const p of conversation.participants) {
          if (p.userId !== user.id) clients.send(p.userId, "read_receipt", {
            conversationId: req.params.id, readBy: user.id, readAt: new Date().toISOString(),
          });
        }
      }
      await publishConversation(req.params.id);
      clients.send(req.authSession!.userId, "conversation_read", { conversationId: req.params.id, unreadCount: 0 });
      return res.json({ marked, markedRead: marked, readReceiptsEnabled: !!user?.readReceiptsEnabled });
    } catch (error: any) {
      return res.status(500).json({ error: error.message });
    }
  });

  app.post("/api/conversations", authMiddleware, async (req, res) => {
    try {
      
      const parsed = z.object({
        participantIds: z.array(z.string().min(1).max(255)).min(1).max(100),
        isGroup: z.boolean().default(false),
        name: z.string().trim().min(1).max(100).optional(),
      }).strict().safeParse(req.body);
      if (!parsed.success) return res.status(400).json({ error: "Invalid conversation" });
      const { participantIds, isGroup, name } = parsed.data;

      const userId = req.authSession!.userId;
      if (new Set(participantIds).size !== participantIds.length || participantIds.includes(userId)
        || (!isGroup && participantIds.length !== 1)) {
        return res.status(400).json({ error: "Distinct other participants required" });
      }
      if ((await Promise.all(participantIds.map(id => storage.getUser(id)))).some(user => !user)) {
        return res.status(400).json({ error: "Unknown participant" });
      }

      // For 1-on-1 conversations, check if one already exists
      if (!isGroup && participantIds.length === 1) {
        const existing = await storage.findDirectConversation(userId, participantIds[0]);
        if (existing) {
          await db.update(conversationParticipants).set({ hiddenAt: null }).where(and(
            eq(conversationParticipants.conversationId, existing.id), eq(conversationParticipants.userId, userId)));
          const withDetails = await storage.getConversationWithDetails(existing.id);
          await publishConversation(existing.id, "conversation_created");
          return res.json(withDetails);
        }
      }

      const conversation = await storage.createConversation(
        { createdBy: userId, isGroup: isGroup || false, name },
        participantIds
      );

      const withDetails = await storage.getConversationWithDetails(conversation.id);
      await publishConversation(conversation.id, "conversation_created");
      return res.json(withDetails);
    } catch (error: any) {
      return res.status(500).json({ error: error.message });
    }
  });

  app.get("/api/conversations/:id", authMiddleware, async (req, res) => {
    try {
      // Verify user is a member of the conversation
      const isMember = await isConversationMember(req.authSession!.userId, req.params.id);
      if (!isMember) {
        return res.status(403).json({ error: "Not a member of this conversation" });
      }

      const conversation = await storage.getConversationWithDetails(req.params.id);
      if (!conversation) {
        return res.status(404).json({ error: "Conversation not found" });
      }
      return res.json(conversation);
    } catch (error: any) {
      return res.status(500).json({ error: error.message });
    }
  });

  app.get("/api/conversations/:id/messages", authMiddleware, async (req, res) => {
    try {
      // Verify user is a member of the conversation
      const isMember = await isConversationMember(req.authSession!.userId, req.params.id);
      if (!isMember) {
        return res.status(403).json({ error: "Not a member of this conversation" });
      }

      const limit = req.query.limit === undefined ? 50 : Number(req.query.limit);
      const cursor = req.query.cursor as string | undefined;
      if (!Number.isInteger(limit) || limit < 1 || limit > 100 || (cursor && !Number.isFinite(Date.parse(cursor)))) {
        return res.status(400).json({ error: "Invalid message pagination" });
      }
      const result = await storage.getMessages(req.params.id, limit, cursor);
      return res.json(result);
    } catch (error: any) {
      return res.status(500).json({ error: error.message });
    }
  });

  app.post("/api/conversations/:id/messages", authMiddleware, async (req, res) => {
    try {
      
      // Verify user is a member of the conversation
      const isMember = await isConversationMember(req.authSession!.userId, req.params.id);
      if (!isMember) {
        return res.status(403).json({ error: "Not a member of this conversation" });
      }

      const { content, formatting, isEphemeral, ephemeralDurationMs, messageType, parentMessageId } = req.body;
      if (!content) {
        return res.status(400).json({ error: "Content required" });
      }

      const user = await storage.getUser(req.authSession!.userId);
      if (!user) {
        return res.status(401).json({ error: "User not found" });
      }

      const ephemeralExpiresAt = isEphemeral && ephemeralDurationMs 
        ? new Date(Date.now() + ephemeralDurationMs)
        : null;

      const message = await storage.createMessage({
        conversationId: req.params.id,
        senderId: user.id,
        content,
        formatting,
        messageType: messageType || "text",
        isEphemeral: !!isEphemeral,
        ephemeralExpiresAt,
        parentMessageId: parentMessageId || null,
      });

      // If this is a reply, increment the parent's reply count
      if (parentMessageId) {
        await storage.incrementReplyCount(parentMessageId);
      }

      // Notify WebSocket clients
      const conv = await storage.getConversationWithDetails(req.params.id);
      if (conv) {
        conv.participants.forEach((p: any) => {
          const client = clients.get(p.userId);
          if (client && client.ws.readyState === WebSocket.OPEN) {
            client.ws.send(JSON.stringify({
              type: "message",
              data: { ...message, sender: user },
            }));
          }
        });
      }

      return res.json({ ...message, sender: user });
    } catch (error: any) {
      if (error instanceof AttachmentAccessError) {
        return res.status(403).json({ error: error.message });
      }
      return res.status(500).json({ error: error.message });
    }
  });

  // Get read receipts for a specific message (for group chat "seen by")
  app.get("/api/messages/:messageId/read-receipts", authMiddleware, async (req, res) => {
    try {
      const userId = req.authSession!.userId;
      
      // Get the message to find its conversation
      const message = await storage.getMessage(req.params.messageId);
      if (!message) {
        return res.status(404).json({ error: "Message not found" });
      }

      // Verify user is a member of the conversation
      const isMember = await isConversationMember(userId, message.conversationId);
      if (!isMember) {
        return res.status(403).json({ error: "Not a member of this conversation" });
      }

      const receipts = await storage.getMessageReadReceipts(req.params.messageId);
      return res.json(receipts);
    } catch (error: any) {
      return res.status(500).json({ error: error.message });
    }
  });

  // Pin a message to a conversation
  app.post("/api/conversations/:id/pin", authMiddleware, async (req, res) => {
    try {
      const userId = req.authSession!.userId;
      const { messageId } = req.body;

      if (!messageId) {
        return res.status(400).json({ error: "messageId required" });
      }

      // Verify user is a member of the conversation
      const isMember = await isConversationMember(userId, req.params.id);
      if (!isMember) {
        return res.status(403).json({ error: "Not a member of this conversation" });
      }

      // Verify message belongs to this conversation
      const message = await storage.getMessage(messageId);
      if (!message || message.conversationId !== req.params.id) {
        return res.status(400).json({ error: "Message not found in this conversation" });
      }

      const conversation = await storage.pinMessage(req.params.id, messageId);

      // Notify WebSocket clients
      const conv = await storage.getConversationWithDetails(req.params.id);
      if (conv) {
        const pinnedMessage = await storage.getPinnedMessage(req.params.id);
        conv.participants.forEach((p: any) => {
          const client = clients.get(p.visitorId);
          if (client && client.ws.readyState === WebSocket.OPEN) {
            client.ws.send(JSON.stringify({
              type: "message_pinned",
              data: { conversationId: req.params.id, pinnedMessage },
            }));
          }
        });
      }

      return res.json(conversation);
    } catch (error: any) {
      return res.status(500).json({ error: error.message });
    }
  });

  // Unpin a message from a conversation
  app.post("/api/conversations/:id/unpin", authMiddleware, async (req, res) => {
    try {
      const userId = req.authSession!.userId;

      // Verify user is a member of the conversation
      const isMember = await isConversationMember(userId, req.params.id);
      if (!isMember) {
        return res.status(403).json({ error: "Not a member of this conversation" });
      }

      const conversation = await storage.unpinMessage(req.params.id);

      // Notify WebSocket clients
      const conv = await storage.getConversationWithDetails(req.params.id);
      if (conv) {
        conv.participants.forEach((p: any) => {
          const client = clients.get(p.userId);
          if (client && client.ws.readyState === WebSocket.OPEN) {
            client.ws.send(JSON.stringify({
              type: "message_unpinned",
              data: { conversationId: req.params.id },
            }));
          }
        });
      }

      return res.json(conversation);
    } catch (error: any) {
      return res.status(500).json({ error: error.message });
    }
  });

  // Get pinned message for a conversation
  app.get("/api/conversations/:id/pinned", authMiddleware, async (req, res) => {
    try {
      const userId = req.authSession!.userId;

      // Verify user is a member of the conversation
      const isMember = await isConversationMember(userId, req.params.id);
      if (!isMember) {
        return res.status(403).json({ error: "Not a member of this conversation" });
      }

      const pinnedMessage = await storage.getPinnedMessage(req.params.id);
      return res.json(pinnedMessage || null);
    } catch (error: any) {
      return res.status(500).json({ error: error.message });
    }
  });

  // Get thread replies for a message
  app.get("/api/messages/:messageId/replies", authMiddleware, async (req, res) => {
    try {
      const userId = req.authSession!.userId;

      // Get the parent message to verify conversation membership
      const message = await storage.getMessage(req.params.messageId);
      if (!message) {
        return res.status(404).json({ error: "Message not found" });
      }

      // Verify user is a member of the conversation
      const isMember = await isConversationMember(userId, message.conversationId);
      if (!isMember) {
        return res.status(403).json({ error: "Not a member of this conversation" });
      }

      const replies = await storage.getThreadReplies(req.params.messageId);
      return res.json(replies);
    } catch (error: any) {
      return res.status(500).json({ error: error.message });
    }
  });

  // Reaction routes
  app.post("/api/messages/:messageId/reactions", authMiddleware, async (req, res) => {
    try {
      const userId = req.authSession!.userId;
      const { emoji } = req.body;
      
      if (!emoji) {
        return res.status(400).json({ error: "Emoji required" });
      }

      // Get the message to find its conversation
      const message = await storage.getMessage(req.params.messageId);
      if (!message) {
        return res.status(404).json({ error: "Message not found" });
      }

      // Verify user is a member of the conversation
      const isMember = await isConversationMember(userId, message.conversationId);
      if (!isMember) {
        return res.status(403).json({ error: "Not a member of this conversation" });
      }

      const reaction = await storage.addReaction({
        messageId: req.params.messageId,
        userId,
        emoji,
      });

      // Notify WebSocket clients
      const conv = await storage.getConversationWithDetails(message.conversationId);
      if (conv) {
        const user = await storage.getUser(userId);
        conv.participants.forEach((p: any) => {
          const client = clients.get(p.userId);
          if (client && client.ws.readyState === WebSocket.OPEN) {
            client.ws.send(JSON.stringify({
              type: "reaction",
              data: { 
                conversationId: message.conversationId,
                messageId: req.params.messageId,
                reaction: { ...reaction, user },
                action: "add"
              },
            }));
          }
        });
      }

      return res.json(reaction);
    } catch (error: any) {
      return res.status(500).json({ error: error.message });
    }
  });

  app.delete("/api/messages/:messageId/reactions/:emoji", authMiddleware, async (req, res) => {
    try {
      const userId = req.authSession!.userId;
      const emoji = decodeURIComponent(req.params.emoji);

      // Get the message to find its conversation
      const message = await storage.getMessage(req.params.messageId);
      if (!message) {
        return res.status(404).json({ error: "Message not found" });
      }

      // Verify user is a member of the conversation
      const isMember = await isConversationMember(userId, message.conversationId);
      if (!isMember) {
        return res.status(403).json({ error: "Not a member of this conversation" });
      }

      await storage.removeReaction(req.params.messageId, userId, emoji);

      // Notify WebSocket clients
      const conv = await storage.getConversationWithDetails(message.conversationId);
      if (conv) {
        conv.participants.forEach((p: any) => {
          const client = clients.get(p.userId);
          if (client && client.ws.readyState === WebSocket.OPEN) {
            client.ws.send(JSON.stringify({
              type: "reaction",
              data: { 
                conversationId: message.conversationId,
                messageId: req.params.messageId,
                emoji,
                userId,
                action: "remove"
              },
            }));
          }
        });
      }

      return res.json({ success: true });
    } catch (error: any) {
      return res.status(500).json({ error: error.message });
    }
  });

  // Tips routes
  app.get("/api/tips", authMiddleware, async (req, res) => {
    try {
      const tips = await storage.getTips(req.authSession!.userId);
      return res.json(tips);
    } catch (error: any) {
      return res.status(500).json({ error: error.message });
    }
  });

  app.post("/api/tips", authMiddleware, async (req, res) => {
    try {
      const user = await storage.getUser(req.authSession!.userId);
      if (!user) {
        return res.status(401).json({ error: "User not found" });
      }

      const parsed = tipRequestSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ error: "A native APE tip with a positive amount and transaction hash is required; unsupported fields are not accepted" });
      }
      const { recipientId, tokenType, amount, txHash, conversationId } = parsed.data;
      const recipient = await storage.getUser(recipientId);
      if (!recipient) return res.status(404).json({ error: "Recipient not found" });

      if (conversationId) {
        const [senderMember, recipientMember] = await Promise.all([
          isConversationMember(user.id, conversationId),
          isConversationMember(recipientId, conversationId),
        ]);
        if (!senderMember || !recipientMember) {
          return res.status(403).json({ error: "Sender and recipient must belong to this conversation" });
        }
      }

      await verifyNativeTip(parsed.data, req.authSession!.walletAddress as Address, recipient.walletAddress as Address);
      const tip = await storage.createTip({
        senderId: user.id,
        recipientId,
        tokenType,
        amount,
        txHash,
        status: "completed",
      }, conversationId ? {
        conversationId,
        senderId: user.id,
        content: `Sent ${amount} APE to ${recipient.username || "user"}`,
        formatting: null,
      } : undefined);

      return res.json(tip);
    } catch (error: any) {
      if (error instanceof TipVerificationError) {
        return res.status(error.statusCode).json({ error: error.message });
      }
      if (error?.message === "Transaction already recorded") {
        return res.status(409).json({ error: "Transaction already recorded" });
      }
      return res.status(500).json({ error: "Unable to record tip" });
    }
  });

  // Scheduled Messages routes
  app.get("/api/scheduled", authMiddleware, async (req, res) => {
    try {
      const messages = await storage.getScheduledMessages(req.authSession!.userId);
      return res.json(messages);
    } catch (error: any) {
      return res.status(500).json({ error: error.message });
    }
  });

  app.post("/api/scheduled", authMiddleware, async (req, res) => {
    try {
      const { conversationId, content, formatting, sendAt } = req.body;
      
      if (!conversationId || !content || !sendAt) {
        return res.status(400).json({ error: "Conversation ID, content, and send time required" });
      }

      // Verify user is a member of the conversation
      const isMember = await isConversationMember(req.authSession!.userId, conversationId);
      if (!isMember) {
        return res.status(403).json({ error: "Not a member of this conversation" });
      }

      const sendAtDate = new Date(sendAt);
      if (sendAtDate <= new Date()) {
        return res.status(400).json({ error: "Send time must be in the future" });
      }

      const scheduled = await storage.createScheduledMessage({
        conversationId,
        senderId: req.authSession!.userId,
        content,
        formatting: formatting || null,
        sendAt: sendAtDate,
        status: "pending",
      });

      return res.json(scheduled);
    } catch (error: any) {
      return res.status(500).json({ error: error.message });
    }
  });

  app.delete("/api/scheduled/:id", authMiddleware, async (req, res) => {
    try {
      const messages = await storage.getScheduledMessages(req.authSession!.userId);
      const message = messages.find(m => m.id === req.params.id);
      
      if (!message) {
        return res.status(404).json({ error: "Scheduled message not found" });
      }

      await storage.deleteScheduledMessage(req.params.id);
      return res.json({ success: true });
    } catch (error: any) {
      return res.status(500).json({ error: error.message });
    }
  });

  // Voice message routes
  const objectStorageService = new ObjectStorageService();

  app.post("/api/voice-messages/request-url", authMiddleware, async (req, res) => {
    try {
      const { conversationId, duration, size, contentType } = req.body;
      
      if (!conversationId) {
        return res.status(400).json({ error: "Conversation ID is required" });
      }
      if (!validUploadMetadata(size, contentType) || !contentType.startsWith("audio/")) {
        return res.status(400).json({ error: "A supported audio type and size from 1 byte to 10 MiB are required" });
      }

      const isMember = await isConversationMember(req.authSession!.userId, conversationId);
      if (!isMember) {
        return res.status(403).json({ error: "Not a member of this conversation" });
      }

      const uploadURL = await objectStorageService.getObjectEntityUploadURL({
        userId: req.authSession!.userId, size, contentType, conversationId,
      });
      const objectPath = objectStorageService.normalizeObjectEntityPath(uploadURL);

      return res.json({
        uploadURL,
        objectPath,
        conversationId,
        duration,
      });
    } catch (error: any) {
      console.error("Error generating voice upload URL");
      return res.status(500).json({ error: error.message });
    }
  });

  app.post("/api/voice-messages", authMiddleware, async (req, res) => {
    try {
      const { conversationId, audioUrl, duration } = req.body;
      
      if (!conversationId || !audioUrl) {
        return res.status(400).json({ error: "Conversation ID and audio URL are required" });
      }

      const isMember = await isConversationMember(req.authSession!.userId, conversationId);
      if (!isMember) {
        return res.status(403).json({ error: "Not a member of this conversation" });
      }

      if (typeof audioUrl !== "string" || !/^\/objects\/uploads\/[0-9a-f-]{36}$/.test(audioUrl) ||
        !await objectStorageService.bindToConversation(audioUrl, req.authSession!.userId, conversationId)) {
        return res.status(403).json({ error: "Audio upload access denied" });
      }
      const audioFile = await objectStorageService.getObjectEntityFile(audioUrl);
      const [audioMetadata] = await audioFile.getMetadata();
      if (!audioMetadata.contentType?.startsWith("audio/")) {
        return res.status(400).json({ error: "An audio upload is required" });
      }

      // Create the message first
      const message = await storage.createMessage({
        conversationId,
        senderId: req.authSession!.userId,
        content: "[Voice Message]",
        messageType: "voice",
      });

      // Create the voice message record with the message ID
      const voiceMessage = await storage.createVoiceMessage({
        messageId: message.id,
        audioUrl,
        durationMs: typeof duration === "number" && Number.isFinite(duration) && duration >= 0 ? Math.round(duration * 1000) : 0,
      });

      // Get sender info for broadcast
      const sender = await storage.getUser(req.authSession!.userId);

      // Build full message with voice message and sender attached
      const fullMessage = {
        ...message,
        sender,
        voiceMessage,
      };

      // Broadcast to WebSocket clients
      const conversation = await storage.getConversationWithDetails(conversationId);
      if (conversation) {
        conversation.participants.forEach((p: any) => {
          const client = clients.get(p.userId);
          if (client) {
            client.ws.send(JSON.stringify({
              type: "message",
              data: { ...fullMessage, conversationId },
            }));
          }
        });
      }

      return res.json(fullMessage);
    } catch (error: any) {
      console.error("Error creating voice message");
      return res.status(500).json({ error: error.message });
    }
  });

  // User Preferences routes
  app.get("/api/preferences", authMiddleware, async (req, res) => {
    try {
      const prefs = await storage.getUserPreferences(req.authSession!.userId);
      if (prefs) {
        return res.json({
          ...prefs,
          theme: prefs.chatTheme,
          bubbleColor: prefs.chatBubbleColor,
        });
      }
      return res.json({
        userId: req.authSession!.userId,
        theme: "default",
        bubbleColor: "#1D3FE7",
        soundEnabled: true,
        notificationSound: "aim-classic",
      });
    } catch (error: any) {
      return res.status(500).json({ error: error.message });
    }
  });

  app.patch("/api/preferences", authMiddleware, async (req, res) => {
    try {
      const { theme, bubbleColor, soundEnabled, notificationSound } = req.body;
      const prefs = await storage.upsertUserPreferences({
        userId: req.authSession!.userId,
        chatTheme: theme,
        chatBubbleColor: bubbleColor,
        soundEnabled,
        notificationSound,
      });
      return res.json({
        ...prefs,
        theme: prefs.chatTheme,
        bubbleColor: prefs.chatBubbleColor,
      });
    } catch (error: any) {
      return res.status(500).json({ error: error.message });
    }
  });

  // Conversation Preferences routes
  app.get("/api/conversations/:id/preferences", authMiddleware, async (req, res) => {
    try {
      const isMember = await isConversationMember(req.authSession!.userId, req.params.id);
      if (!isMember) {
        return res.status(403).json({ error: "Not a member of this conversation" });
      }
      const prefs = await storage.getConversationPreferences(req.params.id, req.authSession!.userId);
      if (prefs) {
        return res.json({
          ...prefs,
          customTheme: prefs.chatTheme,
          customBubbleColor: prefs.chatBubbleColor,
        });
      }
      return res.json({
        conversationId: req.params.id,
        userId: req.authSession!.userId,
        customTheme: null,
        customBubbleColor: null,
        notificationSound: null,
        muted: false,
      });
    } catch (error: any) {
      return res.status(500).json({ error: error.message });
    }
  });

  app.patch("/api/conversations/:id/preferences", authMiddleware, async (req, res) => {
    try {
      const isMember = await isConversationMember(req.authSession!.userId, req.params.id);
      if (!isMember) {
        return res.status(403).json({ error: "Not a member of this conversation" });
      }
      const { customTheme, customBubbleColor, notificationSound, muted } = req.body;
      const prefs = await storage.upsertConversationPreferences({
        conversationId: req.params.id,
        userId: req.authSession!.userId,
        chatTheme: customTheme,
        chatBubbleColor: customBubbleColor,
        notificationSound,
        muted,
      });
      return res.json({
        ...prefs,
        customTheme: prefs.chatTheme,
        customBubbleColor: prefs.chatBubbleColor,
      });
    } catch (error: any) {
      return res.status(500).json({ error: error.message });
    }
  });

  // Poll routes
  app.post("/api/polls", authMiddleware, async (req, res) => {
    try {
      const { conversationId, question, allowMultiple } = req.body;
      let { options } = req.body;
      
      // Filter and validate options - only keep non-empty, trimmed values
      options = (options || []).map((o: string) => o?.trim()).filter((o: string) => o);
      
      if (!conversationId || !question?.trim()) {
        return res.status(400).json({ error: "Conversation ID and question are required" });
      }
      
      if (!Array.isArray(options) || options.length < 2) {
        return res.status(400).json({ error: "At least 2 non-empty options required" });
      }

      const isMember = await isConversationMember(req.authSession!.userId, conversationId);
      if (!isMember) {
        return res.status(403).json({ error: "Not a member of this conversation" });
      }

      // Create a message for the poll
      const message = await storage.createMessage({
        conversationId,
        senderId: req.authSession!.userId,
        content: `[poll] ${question}`,
        messageType: "poll",
      });

      // Create the poll
      const poll = await storage.createPoll({
        messageId: message.id,
        question,
        allowMultiple: allowMultiple || false,
      }, options);

      // Notify participants via WebSocket
      const convWithDetails = await storage.getConversationWithDetails(conversationId);
      convWithDetails?.participants?.forEach((p: any) => {
        const client = clients.get(p.userId);
        if (client && client.ws.readyState === WebSocket.OPEN) {
          client.ws.send(JSON.stringify({
            type: "poll_created",
            data: { conversationId, messageId: message.id, pollId: poll.id },
          }));
        }
      });

      const pollWithDetails = await storage.getPollWithDetails(message.id, req.authSession!.userId);
      return res.json({ message, poll: pollWithDetails });
    } catch (error: any) {
      return res.status(500).json({ error: error.message });
    }
  });

  app.get("/api/messages/:messageId/poll", authMiddleware, async (req, res) => {
    try {
      const message = await storage.getMessage(req.params.messageId);
      if (!message) return res.status(404).json({ error: "Poll not found" });
      if (!await isConversationMember(req.authSession!.userId, message.conversationId)) {
        return res.status(403).json({ error: "Not a member of this conversation" });
      }
      const poll = await storage.getPollWithDetails(req.params.messageId, req.authSession!.userId);
      if (!poll) {
        return res.status(404).json({ error: "Poll not found" });
      }
      return res.json(poll);
    } catch (error: any) {
      return res.status(500).json({ error: error.message });
    }
  });

  app.post("/api/polls/:optionId/vote", authMiddleware, async (req, res) => {
    try {
      const message = await storage.getPollMessageByOption(req.params.optionId);
      if (!message) return res.status(404).json({ error: "Poll option not found" });
      if (!await isConversationMember(req.authSession!.userId, message.conversationId)) {
        return res.status(403).json({ error: "Not a member of this conversation" });
      }
      const vote = await storage.votePoll(req.params.optionId, req.authSession!.userId);
      return res.json(vote);
    } catch (error: any) {
      return res.status(500).json({ error: error.message });
    }
  });

  app.delete("/api/polls/:optionId/vote", authMiddleware, async (req, res) => {
    try {
      const message = await storage.getPollMessageByOption(req.params.optionId);
      if (!message) return res.status(404).json({ error: "Poll option not found" });
      if (!await isConversationMember(req.authSession!.userId, message.conversationId)) {
        return res.status(403).json({ error: "Not a member of this conversation" });
      }
      await storage.removeVote(req.params.optionId, req.authSession!.userId);
      return res.json({ success: true });
    } catch (error: any) {
      return res.status(500).json({ error: error.message });
    }
  });

  // Token-Gated Chat Routes

  // Create a token-gated group chat
  app.post("/api/conversations/token-gated", authMiddleware, async (req, res) => {
    try {
      const { name, contractAddress, tokenStandard, tokenId, minBalance } = req.body;

      if (!name || !contractAddress || !tokenStandard) {
        return res.status(400).json({ error: "Name, contract address, and token standard are required" });
      }

      if (!["erc20", "erc721", "erc1155"].includes(tokenStandard)) {
        return res.status(400).json({ error: "Token standard must be erc20, erc721, or erc1155" });
      }

      const user = await storage.getUser(req.authSession!.userId);
      if (!user) {
        return res.status(401).json({ error: "User not found" });
      }

      // Only the authenticated primary wallet is trusted for token ownership.
      const verification = await verifyTokenAccess(user.walletAddress, {
        contractAddress,
        tokenStandard: tokenStandard as TokenStandard,
        tokenId,
        minBalance: minBalance || "1",
      });

      if (!verification.hasAccess) {
        return res.status(403).json({ 
          error: "You must own the required token to create this chat",
          requiredBalance: verification.requiredBalance,
          yourBalance: verification.balance,
        });
      }

      // Get token info for display
      const tokenInfo = await getTokenInfo(contractAddress, tokenStandard as TokenStandard);

      // Generate unique invite code
      const inviteCode = generateInviteCode();

      // Create the conversation with token gating
      const conversation = await storage.createTokenGatedConversation({
        name,
        createdBy: req.authSession!.userId,
        inviteCode,
        contractAddress,
        tokenStandard,
        tokenId,
        minBalance: minBalance || "1",
        tokenName: tokenInfo?.name,
        tokenSymbol: tokenInfo?.symbol,
      });

      const withDetails = await storage.getConversationWithDetails(conversation.id);
      await publishConversation(conversation.id, "conversation_created");
      return res.json({
        ...withDetails,
        inviteLink: `/invite/${inviteCode}`,
      });
    } catch (error: any) {
      console.error("Error creating token-gated chat");
      return res.status(500).json({ error: error.message });
    }
  });

  // Get token info for display in create modal
  app.get("/api/tokens/info", async (req, res) => {
    try {
      const { address, standard } = req.query;
      
      if (!address || typeof address !== "string") {
        return res.status(400).json({ error: "Missing address parameter" });
      }
      
      if (!standard || typeof standard !== "string") {
        return res.status(400).json({ error: "Missing standard parameter" });
      }
      
      const tokenInfo = await getTokenInfo(address, standard as TokenStandard);
      
      if (!tokenInfo) {
        return res.status(404).json({ error: "Could not fetch token info" });
      }
      
      return res.json(tokenInfo);
    } catch (error: any) {
      return res.status(500).json({ error: error.message });
    }
  });

  // Get invite info (public, no auth required)
  app.get("/api/invite/:code", async (req, res) => {
    try {
      const conversation = await storage.getConversationByInviteCode(req.params.code);
      if (!conversation) {
        return res.status(404).json({ error: "Invalid invite code" });
      }

      const tokenGate = await storage.getTokenGate(conversation.id);
      if (!tokenGate) {
        return res.status(404).json({ error: "Token gate not found" });
      }

      return res.json({
        id: conversation.id,
        name: conversation.name,
        inviteCode: conversation.inviteCode,
        memberCount: 0, // We don't expose participants publicly
        tokenGate: {
          contractAddress: tokenGate.contractAddress,
          tokenStandard: tokenGate.tokenStandard,
          tokenId: tokenGate.tokenId,
          minBalance: tokenGate.minBalance,
          tokenName: tokenGate.tokenName,
          tokenSymbol: tokenGate.tokenSymbol,
        },
      });
    } catch (error: any) {
      return res.status(500).json({ error: error.message });
    }
  });

  // Join a token-gated chat via invite code
  app.post("/api/invite/:code/join", authMiddleware, async (req, res) => {
    try {
      const conversation = await storage.getConversationByInviteCode(req.params.code);
      if (!conversation) {
        return res.status(404).json({ error: "Invalid invite code" });
      }

      const tokenGate = await storage.getTokenGate(conversation.id);
      if (!tokenGate) {
        return res.status(404).json({ error: "Token gate not found" });
      }

      const user = await storage.getUser(req.authSession!.userId);
      if (!user) {
        return res.status(401).json({ error: "User not found" });
      }

      // Check if already a member
      const isMember = await isConversationMember(user.id, conversation.id);
      if (isMember) {
        const withDetails = await storage.getConversationWithDetails(conversation.id);
        return res.json(withDetails);
      }

      // Only the authenticated primary wallet is trusted for token ownership.
      const verification = await verifyTokenAccess(user.walletAddress, {
        contractAddress: tokenGate.contractAddress,
        tokenStandard: tokenGate.tokenStandard as TokenStandard,
        tokenId: tokenGate.tokenId || undefined,
        minBalance: tokenGate.minBalance,
      });

      if (!verification.hasAccess) {
        return res.status(403).json({ 
          error: "You do not own the required token to join this chat",
          requiredBalance: verification.requiredBalance,
          yourBalance: verification.balance,
          tokenName: tokenGate.tokenName,
          tokenSymbol: tokenGate.tokenSymbol,
        });
      }

      // Add user to conversation
      await storage.addConversationParticipant(conversation.id, user.id);

      // Update validation timestamp
      await storage.updateParticipantValidation(conversation.id, user.id);

      const withDetails = await storage.getConversationWithDetails(conversation.id);

      // Notify existing members via WebSocket
      withDetails?.participants.forEach((p: any) => {
        const client = clients.get(p.userId);
        if (client && client.ws.readyState === WebSocket.OPEN) {
          client.ws.send(JSON.stringify({
            type: "member_joined",
            data: { conversationId: conversation.id, user },
          }));
        }
      });

      await publishConversation(conversation.id, "conversation_created");
      return res.json(withDetails);
    } catch (error: any) {
      console.error("Error joining token-gated chat");
      return res.status(500).json({ error: error.message });
    }
  });

  // Validate token access for a token-gated conversation
  app.post("/api/conversations/:id/validate-access", authMiddleware, async (req, res) => {
    try {
      const conversation = await storage.getConversation(req.params.id);
      if (!conversation || !conversation.isTokenGated) {
        return res.status(404).json({ error: "Token-gated conversation not found" });
      }

      const tokenGate = await storage.getTokenGate(conversation.id);
      if (!tokenGate) {
        return res.status(404).json({ error: "Token gate not found" });
      }

      const user = await storage.getUser(req.authSession!.userId);
      if (!user) {
        return res.status(401).json({ error: "User not found" });
      }

      const verification = await verifyTokenAccess(user.walletAddress, {
        contractAddress: tokenGate.contractAddress,
        tokenStandard: tokenGate.tokenStandard as TokenStandard,
        tokenId: tokenGate.tokenId || undefined,
        minBalance: tokenGate.minBalance,
      });

      if (verification.hasAccess) {
        await storage.updateParticipantValidation(conversation.id, user.id);
      } else {
        // Remove user from conversation if they no longer have access
        const isMember = await isConversationMember(user.id, conversation.id);
        if (isMember) {
          await storage.removeConversationParticipant(conversation.id, user.id);
          
          // Notify via WebSocket
          const client = clients.get(user.id);
          if (client && client.ws.readyState === WebSocket.OPEN) {
            client.ws.send(JSON.stringify({
              type: "membership_revoked",
              data: { 
                conversationId: conversation.id, 
                reason: "Token no longer held",
                tokenName: tokenGate.tokenName,
              },
            }));
          }
        }
      }

      return res.json({
        hasAccess: verification.hasAccess,
        balance: verification.balance,
        requiredBalance: verification.requiredBalance,
      });
    } catch (error: any) {
      return res.status(500).json({ error: error.message });
    }
  });

  // Get token-gated conversations the user is a member of
  app.get("/api/conversations/token-gated", authMiddleware, async (req, res) => {
    try {
      const conversations = await storage.getTokenGatedConversations(req.authSession!.userId);
      return res.json(conversations);
    } catch (error: any) {
      return res.status(500).json({ error: error.message });
    }
  });

  // Background validation of token-gated chat memberships (runs every 5 minutes)
  setInterval(async () => {
    try {
      const tokenGatedConversations = await storage.getAllTokenGatedConversations();
      
      for (const conv of tokenGatedConversations) {
        const tokenGate = await storage.getTokenGate(conv.id);
        if (!tokenGate) continue;

        const participants = await storage.getConversationParticipants(conv.id);
        
        for (const participant of participants) {
          const user = await storage.getUser(participant.userId);
          if (!user) continue;

          const verification = await verifyTokenAccess(user.walletAddress, {
            contractAddress: tokenGate.contractAddress,
            tokenStandard: tokenGate.tokenStandard as TokenStandard,
            tokenId: tokenGate.tokenId || undefined,
            minBalance: tokenGate.minBalance,
          });

          if (!verification.hasAccess) {
            await storage.removeConversationParticipant(conv.id, user.id);
            
            // Notify user via WebSocket
            const client = clients.get(user.id);
            if (client && client.ws.readyState === WebSocket.OPEN) {
              client.ws.send(JSON.stringify({
                type: "membership_revoked",
                data: { 
                  conversationId: conv.id, 
                  reason: "Token no longer held",
                  tokenName: tokenGate.tokenName,
                },
              }));
            }
          } else {
            await storage.updateParticipantValidation(conv.id, user.id);
          }
        }
      }
    } catch (error) {
      console.error("[TokenGate] Error validating memberships");
    }
  }, 300000); // 5 minutes

  // Background cleanup for expired ephemeral messages (runs every 30 seconds)
  setInterval(async () => {
    try {
      const deletedCount = await storage.deleteExpiredEphemeralMessages();
      if (deletedCount > 0) {
        console.log(`[Cleanup] Deleted ${deletedCount} expired ephemeral messages`);
        // Notify all connected clients about deleted messages
        clients.forEach(({ ws }) => {
          if (ws.readyState === WebSocket.OPEN) {
            ws.send(JSON.stringify({ type: "ephemeral_cleanup", deletedCount }));
          }
        });
      }
    } catch (error) {
      console.error("[Cleanup] Error deleting ephemeral messages");
    }
  }, 30000);

  return httpServer;
}
