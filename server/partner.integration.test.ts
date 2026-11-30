import assert from "node:assert/strict";
import { test } from "node:test";
import { createServer } from "node:http";
import { randomUUID } from "node:crypto";
import express from "express";
import { eq, inArray } from "drizzle-orm";
import { createSession, invalidateSession } from "./auth";
import { db, pool } from "./db";
import { users, conversations } from "../shared/schema";
import { storage } from "./storage";
import { partners, partnerCommunities, partnerGrants } from "../shared/schema";
import { WebSocket } from "ws";
import { once } from "node:events";

test("partner conversation contract: validation, atomicity, distinct users and immediate visibility", async () => {
  const interval = globalThis.setInterval;
  globalThis.setInterval = ((...args: Parameters<typeof setInterval>) => interval(...args).unref()) as typeof setInterval;
  const { registerRoutes } = await import("./routes");
  const app = express();
  app.use(express.json());
  const server = createServer(app);
  const ids = [randomUUID(), randomUUID(), randomUUID()];
  const token = randomUUID();
  try {
    await db.insert(users).values(ids.map(id => ({ id, walletAddress: `0x${id.replaceAll("-", "").padEnd(40, "0")}`, username: `test-${id}` })));
    createSession(token, ids[0], "0x" + "1".repeat(40));
    await registerRoutes(server, app);
    globalThis.setInterval = interval;
    await new Promise<void>(resolve => server.listen(0, "127.0.0.1", resolve));
    const base = `http://127.0.0.1:${(server.address() as any).port}`;
    const headers = { "Content-Type": "application/json", "X-Session-Token": token };
    const post = (body: unknown) => fetch(`${base}/api/conversations`, { method: "POST", headers, body: JSON.stringify(body) });
    for (const body of [{ participantId: ids[1] }, { participantIds: [ids[0]] }, { participantIds: [ids[1], ids[1]] }, { participantIds: [ids[1], ids[2]] }, { participantIds: ["missing"] }]) {
      assert.equal((await post(body)).status, 400);
    }
    const attempts = await Promise.all([post({ participantIds: [ids[1]] }), post({ participantIds: [ids[1]] })]);
    const created = await Promise.all(attempts.map(response => response.json()));
    assert.equal(created[0].id, created[1].id);
    assert.deepEqual(new Set(created[0].participants.map((p: any) => p.userId)), new Set(ids.slice(0, 2)));
    const list = await (await fetch(`${base}/api/conversations`, { headers })).json();
    assert.ok(list.some((c: any) => c.id === created[0].id));
    const group = await post({ participantIds: ids.slice(1), isGroup: true, name: "Test group" });
    assert.equal(group.status, 200);
    assert.equal((await group.json()).participants.length, 3);
    const before = await db.select({ id: conversations.id }).from(conversations).where(eq(conversations.createdBy, ids[0]));
    await assert.rejects(() => storage.createConversation({ createdBy: ids[0], isGroup: true }, ["missing"]));
    const after = await db.select({ id: conversations.id }).from(conversations).where(eq(conversations.createdBy, ids[0]));
    assert.equal(after.length, before.length);
    const partnerId = randomUUID();
    await db.insert(partners).values({ id: partnerId, ownerId: ids[0], name: "Test partner", origins: ["https://partner.example"], keyHash: "test-only" });
    await db.insert(partnerCommunities).values({ partnerId, name: "default" });
    await db.insert(partnerGrants).values({ partnerId, userId: ids[0] });
    const partnerToken = randomUUID();
    createSession(partnerToken, ids[0], "0x" + "1".repeat(40), partnerId);
    const partnerHeaders = { ...headers, Origin: "https://partner.example", "X-Session-Token": partnerToken };
    const preflight = await fetch(`${base}/api/users/me`, { method: "OPTIONS", headers: {
      Origin: "https://partner.example", "Access-Control-Request-Headers": "content-type,x-session-token",
    } });
    assert.equal(preflight.status, 204);
    assert.equal(preflight.headers.get("access-control-allow-origin"), "https://partner.example");
    assert.equal(preflight.headers.get("access-control-allow-credentials"), null);
    assert.equal((await fetch(`${base}/api/users/me`, { headers: partnerHeaders })).status, 200);
    assert.equal((await fetch(`${base}/api/users/me`, { headers: { ...partnerHeaders, Origin: "https://evil.example" } })).status, 403);
    assert.equal((await fetch(`${base}/api/users/me`, { headers: { ...partnerHeaders, Origin: "null" } })).status, 403);
    assert.equal((await fetch(`${base}/api/users/me`, { headers: { ...partnerHeaders, "X-Session-Token": token } })).status, 403);
    const ws = new WebSocket(base.replace("http", "ws") + "/ws", { origin: "https://partner.example" });
    await once(ws, "open");
    const authenticated = once(ws, "message");
    ws.send(JSON.stringify({ type: "auth", sessionToken: partnerToken }));
    assert.equal(JSON.parse((await authenticated)[0].toString()).type, "auth_success");
    const closed = once(ws, "close"); ws.close(); await closed;
    await db.update(partnerGrants).set({ enabled: false }).where(eq(partnerGrants.partnerId, partnerId));
    assert.equal((await fetch(`${base}/api/users/me`, { headers: partnerHeaders })).status, 403);
    invalidateSession(partnerToken);
  } finally {
    globalThis.setInterval = interval;
    invalidateSession(token);
    await new Promise<void>(resolve => server.close(() => resolve()));
    await db.delete(users).where(inArray(users.id, ids));
    await pool.end();
  }
});
