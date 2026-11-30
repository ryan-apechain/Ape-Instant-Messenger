import crypto from "node:crypto";
import type { Express, RequestHandler } from "express";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "./db";
import { storage } from "./storage";
import { partners, partnerCommunities, partnerGrants, partnerAudit } from "../shared/schema";
import { exactOrigin, consumeRate } from "./partnerPolicy";
import { cookieSessionToken } from "./sessionTransport";

const hash = (value: string) => crypto.createHash("sha256").update(value).digest("hex");
const serverOnly: RequestHandler = (req, res, next) => {
  if (req.headers.origin || req.headers["sec-fetch-site"] || cookieSessionToken(req)) {
    return res.status(403).json({ error: "Partner management credentials are server-only" });
  }
  res.set("Cache-Control", "no-store");
  next();
};
const config = z.object({
  name: z.string().trim().min(1).max(100),
  origins: z.array(z.string().refine(value => !!exactOrigin(value), "Exact HTTPS origin required")).min(1).max(20),
  rateLimit: z.number().int().min(10).max(1000).default(120),
}).strict();

export function registerPartnerManagement(app: Express, auth: RequestHandler, revoked: (partnerId: string) => void) {
  // An authenticated first-party owner provisions credentials from their server,
  // never from a browser SDK. Only hashes are stored. Keys are returned once.
  app.post("/api/partners", serverOnly, auth, async (req, res) => {
    if (req.authSession!.partnerId) return res.sendStatus(403);
    const parsed = config.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: "Invalid partner configuration" });
    try {
      const key = crypto.randomBytes(32).toString("hex");
      const partner = await db.transaction(async tx => {
        const [created] = await tx.insert(partners).values({
          ...parsed.data, ownerId: req.authSession!.userId, keyHash: hash(key),
        }).returning();
        await tx.insert(partnerCommunities).values({ partnerId: created.id, name: "default" });
        await tx.insert(partnerAudit).values({ partnerId: created.id, action: "partner_created" });
        return created;
      });
      return res.status(201).json({ id: partner.id, credential: `${partner.id}.${key}`, name: partner.name, origins: partner.origins });
    } catch { return res.status(500).json({ error: "Partner provisioning failed" }); }
  });

  const keyAuth: RequestHandler = async (req, res, next) => {
    const credential = /^Bearer ([a-f0-9-]{36})\.([a-f0-9]{64})$/i.exec(req.headers.authorization || "");
    if (!credential) return res.sendStatus(401);
    try {
      const [partner] = await db.select().from(partners).where(eq(partners.id, credential[1]));
      if (!partner || !/^[a-f0-9]{64}$/.test(partner.keyHash) ||
          !crypto.timingSafeEqual(Buffer.from(partner.keyHash, "hex"), Buffer.from(hash(credential[2]), "hex"))) return res.sendStatus(401);
      if (!consumeRate(`management:${partner.id}`, partner.rateLimit)) {
        res.set("Retry-After", "60"); return res.sendStatus(429);
      }
      res.locals.partner = partner;
      next();
    } catch { return res.status(503).json({ error: "Partner policy unavailable" }); }
  };
  app.use("/api/partner-management", serverOnly, keyAuth);

  app.put("/api/partner-management/grants", async (req, res) => {
    const parsed = z.object({
      walletAddress: z.string().regex(/^0x[a-fA-F0-9]{40}$/),
      community: z.string().trim().min(1).max(100).default("default"),
      enabled: z.boolean(),
    }).strict().safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: "Invalid grant" });
    try {
      const { walletAddress, community, enabled } = parsed.data;
      let user = await storage.getUserByWallet(walletAddress);
      if (!user) {
        try { user = await storage.createUser({ walletAddress: walletAddress.toLowerCase(), status: "offline" }); }
        catch { user = await storage.getUserByWallet(walletAddress); }
      }
      if (!user) return res.sendStatus(409);
      const partnerId = res.locals.partner.id;
      await db.transaction(async tx => {
        await tx.insert(partnerCommunities).values({ partnerId, name: community }).onConflictDoNothing();
        await tx.insert(partnerGrants).values({ partnerId, userId: user!.id, community, enabled })
          .onConflictDoUpdate({ target: [partnerGrants.partnerId, partnerGrants.userId], set: { community, enabled } });
        await tx.insert(partnerAudit).values({ partnerId, action: enabled ? "grant_enabled" : "grant_disabled" });
      });
      revoked(partnerId);
      return res.json({ userId: user.id, community, enabled });
    } catch { return res.status(500).json({ error: "Grant update failed" }); }
  });

  app.put("/api/partner-management/communities/:name", async (req, res) => {
    const parsed = z.object({ enabled: z.boolean() }).strict().safeParse(req.body);
    if (!parsed.success || !req.params.name.trim() || req.params.name.length > 100) return res.sendStatus(400);
    try {
      const partnerId = res.locals.partner.id;
      await db.transaction(async tx => {
        await tx.insert(partnerCommunities).values({ partnerId, name: req.params.name, enabled: parsed.data.enabled })
          .onConflictDoUpdate({ target: [partnerCommunities.partnerId, partnerCommunities.name], set: parsed.data });
        await tx.insert(partnerAudit).values({ partnerId, action: parsed.data.enabled ? "community_enabled" : "community_disabled" });
      });
      revoked(partnerId);
      return res.json({ name: req.params.name, ...parsed.data });
    } catch { return res.status(500).json({ error: "Community update failed" }); }
  });

  app.patch("/api/partner-management/config", async (req, res) => {
    const parsed = config.omit({ rateLimit: true }).partial().extend({
      enabled: z.boolean().optional(), rateLimit: z.number().int().min(10).max(1000).optional(),
    }).strict().safeParse(req.body);
    if (!parsed.success || !Object.keys(parsed.data).length) return res.sendStatus(400);
    try {
      await db.transaction(async tx => {
        await tx.update(partners).set(parsed.data).where(eq(partners.id, res.locals.partner.id));
        await tx.insert(partnerAudit).values({ partnerId: res.locals.partner.id, action: "configuration_updated" });
      });
      revoked(res.locals.partner.id);
      return res.json({ success: true });
    } catch { return res.sendStatus(500); }
  });

  app.post("/api/partner-management/rotate-key", async (_req, res) => {
    try {
      const key = crypto.randomBytes(32).toString("hex");
      await db.transaction(async tx => {
        await tx.update(partners).set({ keyHash: hash(key) }).where(eq(partners.id, res.locals.partner.id));
        await tx.insert(partnerAudit).values({ partnerId: res.locals.partner.id, action: "credential_rotated" });
      });
      return res.json({ credential: `${res.locals.partner.id}.${key}` });
    } catch { return res.sendStatus(500); }
  });
}
