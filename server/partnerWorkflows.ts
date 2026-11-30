import type { Express, RequestHandler } from "express";
import { and, eq, sql } from "drizzle-orm";
import { z } from "zod";
import { db } from "./db";
import { storage } from "./storage";
import { users, friends, friendCategories, conversationParticipants, conversations } from "../shared/schema";
import { toPublicUser } from "../shared/userProfile";
import { consumeRate } from "./partnerPolicy";
import type { PartnerRealtime } from "./partnerRealtime";

export function registerPartnerWorkflows(app: Express, auth: RequestHandler, events: PartnerRealtime) {
  app.get("/api/users/by-wallet/:address", auth, async (req, res) => {
    if (!/^0x[a-fA-F0-9]{40}$/.test(req.params.address)) return res.status(400).json({ error: "Invalid wallet address" });
    if (!consumeRate(`lookup:${req.authSession!.userId}`, 30)) {
      res.set("Retry-After", "60"); return res.status(429).json({ error: "Wallet lookup limit exceeded" });
    }
    try {
      const user = await storage.getUserByWallet(req.params.address);
      return user ? res.json(toPublicUser(user)) : res.status(404).json({ error: "User not found" });
    } catch { return res.sendStatus(500); }
  });

  const categoryBody = z.object({ name: z.string().trim().min(1).max(50), sortOrder: z.number().int().min(0).max(10000).optional() }).strict();
  const categoryUpdate = async (userId: string) => {
    events.send(userId, "categories_updated", await storage.getFriends(userId));
  };
  app.get("/api/friend-categories", auth, async (req, res) => {
    try { res.json(await storage.getCategories(req.authSession!.userId)); } catch { res.sendStatus(500); }
  });
  app.post("/api/friend-categories", auth, async (req, res) => {
    const parsed = categoryBody.safeParse(req.body);
    if (!parsed.success) return res.sendStatus(400);
    try {
      const result = await storage.createCategory({ ...parsed.data, userId: req.authSession!.userId });
      await categoryUpdate(req.authSession!.userId);
      return res.status(201).json(result);
    } catch { return res.sendStatus(500); }
  });
  app.patch("/api/friend-categories/:id", auth, async (req, res) => {
    const parsed = categoryBody.partial().safeParse(req.body);
    if (!parsed.success || !Object.keys(parsed.data).length) return res.sendStatus(400);
    try {
      const [result] = await db.update(friendCategories).set(parsed.data)
        .where(and(eq(friendCategories.id, req.params.id), eq(friendCategories.userId, req.authSession!.userId))).returning();
      if (!result) return res.sendStatus(404);
      await categoryUpdate(req.authSession!.userId);
      return res.json(result);
    } catch { return res.sendStatus(500); }
  });
  app.delete("/api/friend-categories/:id", auth, async (req, res) => {
    try {
      const [result] = await db.delete(friendCategories)
        .where(and(eq(friendCategories.id, req.params.id), eq(friendCategories.userId, req.authSession!.userId))).returning();
      if (!result) return res.sendStatus(404);
      await categoryUpdate(req.authSession!.userId);
      return res.json({ success: true });
    } catch { return res.sendStatus(500); }
  });
  app.patch("/api/friends/:id/category", auth, async (req, res) => {
    const parsed = z.object({ categoryId: z.string().min(1).nullable() }).strict().safeParse(req.body);
    if (!parsed.success) return res.sendStatus(400);
    try {
      const userId = req.authSession!.userId;
      if (parsed.data.categoryId) {
        const [category] = await db.select().from(friendCategories)
          .where(and(eq(friendCategories.id, parsed.data.categoryId), eq(friendCategories.userId, userId)));
        if (!category) return res.status(404).json({ error: "Category not found" });
      }
      const [friend] = await db.update(friends).set(parsed.data)
        .where(and(eq(friends.userId, userId), eq(friends.friendId, req.params.id), eq(friends.status, "accepted"))).returning();
      if (!friend) return res.sendStatus(404);
      await categoryUpdate(userId);
      return res.json(friend);
    } catch { return res.sendStatus(500); }
  });
  const remove: RequestHandler = async (req, res) => {
    try {
      const userId = req.authSession!.userId;
      const conversation = await storage.getConversationWithDetails(req.params.id);
      if (!conversation?.participants.some((p: any) => p.userId === userId)) return res.sendStatus(403);
      if (conversation.isGroup) {
        await storage.removeConversationParticipant(conversation.id, userId);
        for (const p of conversation.participants) events.send(p.userId, "conversation_removed", {
          conversationId: conversation.id, userId, left: true,
        });
      } else {
        await db.update(conversationParticipants).set({ hiddenAt: new Date() })
          .where(and(eq(conversationParticipants.conversationId, conversation.id), eq(conversationParticipants.userId, userId)));
        events.send(userId, "conversation_removed", { conversationId: conversation.id, userId, hidden: true });
      }
      return res.json({ success: true, action: conversation.isGroup ? "left" : "hidden" });
    } catch { return res.sendStatus(500); }
  };
  app.delete("/api/conversations/:id", auth, remove);
  app.post("/api/conversations/:id/leave", auth, remove);
  app.patch("/api/conversations/:id", auth, async (req, res) => {
    const parsed = z.object({ name: z.string().trim().min(1).max(100) }).strict().safeParse(req.body);
    if (!parsed.success) return res.sendStatus(400);
    try {
      const conversation = await storage.getConversationWithDetails(req.params.id);
      if (!conversation?.isGroup || conversation.createdBy !== req.authSession!.userId ||
          !conversation.participants.some((p: any) => p.userId === req.authSession!.userId)) return res.sendStatus(403);
      await db.update(conversations).set(parsed.data).where(eq(conversations.id, conversation.id));
      const updated = await storage.getConversationWithDetails(conversation.id);
      for (const p of updated.participants) events.send(p.userId, "conversation_updated", { conversation: updated });
      return res.json(updated);
    } catch { return res.sendStatus(500); }
  });
}
