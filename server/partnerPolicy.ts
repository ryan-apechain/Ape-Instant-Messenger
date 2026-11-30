import { and, eq } from "drizzle-orm";
import type { Request, RequestHandler } from "express";
import type { IncomingMessage } from "node:http";
import { db } from "./db";
import { partners, partnerGrants, partnerCommunities } from "../shared/schema";
import { isSameOrigin } from "./sessionTransport";
import type { AuthSession } from "./auth";

declare global {
  namespace Express { interface Request { partnerOriginId?: string } }
}

export function exactOrigin(value: unknown): string | undefined {
  if (typeof value !== "string") return;
  try {
    const url = new URL(value);
    if (!["http:", "https:"].includes(url.protocol) || url.origin !== value || url.username || url.password) return;
    if (url.protocol !== "https:" && !["localhost", "127.0.0.1", "[::1]"].includes(url.hostname)) return;
    return url.origin;
  } catch { return; }
}

export async function findPartnerOrigin(req: IncomingMessage): Promise<string | undefined> {
  const origin = exactOrigin(req.headers.origin);
  if (!origin) return;
  const available = await db.select({ id: partners.id, origins: partners.origins }).from(partners).where(eq(partners.enabled, true));
  const requested = req.headers["x-partner-id"];
  const matches = available.filter(partner => partner.origins.includes(origin) && (!requested || requested === partner.id));
  // Ambiguous shared origins must send X-Partner-Id.
  return matches.length === 1 ? matches[0].id : undefined;
}

export function partnerCors(resolve = findPartnerOrigin): RequestHandler {
  return async (req, res, next) => {
    if (!req.path.startsWith("/api") && !req.path.startsWith("/objects") && req.path !== "/ws") return next();
    if (!req.headers.origin || isSameOrigin(req)) return next();
    res.vary("Origin");
    try {
      const id = await resolve(req);
      if (!id) return res.status(403).json({ error: "Partner origin not allowed", code: "ORIGIN_DENIED" });
      req.partnerOriginId = id;
      res.set("Access-Control-Allow-Origin", req.headers.origin);
      res.set("Access-Control-Allow-Methods", "GET,POST,PATCH,PUT,DELETE,OPTIONS");
      res.set("Access-Control-Allow-Headers", "Content-Type,X-Session-Token,X-Partner-Id");
      res.set("Access-Control-Expose-Headers", "Retry-After");
      res.set("Cache-Control", "no-store");
      if (req.method === "OPTIONS") {
        const requested = String(req.headers["access-control-request-headers"] || "").toLowerCase().split(",").map(v => v.trim()).filter(Boolean);
        if (requested.some(header => !["content-type", "x-session-token", "x-partner-id"].includes(header))) return res.sendStatus(403);
        return res.sendStatus(204);
      }
      next();
    } catch { res.status(503).json({ error: "Partner policy unavailable" }); }
  };
}

export async function partnerSessionAllowed(session: AuthSession, req?: Request): Promise<boolean> {
  if (req?.partnerOriginId && session.partnerId !== req.partnerOriginId) return false;
  if (!session.partnerId) return true;
  const [grant] = await db.select({
    enabled: partnerGrants.enabled, community: partnerGrants.community,
    partnerEnabled: partners.enabled,
  }).from(partnerGrants).innerJoin(partners, eq(partners.id, partnerGrants.partnerId))
    .where(and(eq(partnerGrants.partnerId, session.partnerId), eq(partnerGrants.userId, session.userId)));
  if (!grant?.enabled || !grant.partnerEnabled) return false;
  const [community] = await db.select().from(partnerCommunities)
    .where(and(eq(partnerCommunities.partnerId, session.partnerId), eq(partnerCommunities.name, grant.community)));
  return !!community?.enabled;
}

const buckets = new Map<string, { count: number; until: number }>();
export function consumeRate(key: string, limit = 120): boolean {
  const now = Date.now();
  if (buckets.size > 10000) for (const [key, bucket] of buckets) if (bucket.until <= now) buckets.delete(key);
  let bucket = buckets.get(key);
  if (!bucket || bucket.until <= now) {
    if (!bucket && buckets.size >= 20000) return false;
    bucket = { count: 0, until: now + 60000 }; buckets.set(key, bucket);
  }
  return ++bucket.count <= limit;
}
