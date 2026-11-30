import assert from "node:assert/strict";
import { test } from "node:test";
import { randomUUID } from "node:crypto";
import { createServer } from "node:http";
import { Readable } from "node:stream";
import { once } from "node:events";
import express from "express";
import { WebSocket } from "ws";
import { generatePrivateKey, privateKeyToAccount } from "viem/accounts";
import { eq, inArray } from "drizzle-orm";
import { db, pool } from "./db";
import { createSession, invalidateSession } from "./auth";
import { users, partnerAudit, partnerGrants, partnerCommunities, partners } from "../shared/schema";
import { storage } from "./storage";
import { ObjectStorageService } from "./replit_integrations/object_storage/objectStorage";
import { createApeIMClient, ApeIMError, type ApeIMClient } from "../packages/sdk-react/src/client";
import type { ApeIMEvent } from "../packages/sdk-react/src/types";

test("partner readiness: browser-origin transport, typed client, private media, workflows, multi-device events and server revocation", { timeout: 45000 }, async () => {
  const intervals = globalThis.setInterval;
  globalThis.setInterval = ((...args: Parameters<typeof setInterval>) => intervals(...args).unref()) as typeof setInterval;
  const { registerRoutes } = await import("./routes");
  const ids = [randomUUID(), randomUUID(), randomUUID()];
  const wallets = ids.map(() => privateKeyToAccount(generatePrivateKey()));
  const tokens = ids.map(() => randomUUID());
  const sdkClients: ApeIMClient[] = [];
  const sockets: WebSocket[] = [];
  const app = express(); app.use(express.json());
  const server = createServer(app);
  const uploadId = randomUUID();
  let bytes = Buffer.alloc(0);
  let metadata: any;
  const proto = ObjectStorageService.prototype;
  const originalUpload = proto.getObjectEntityUploadURL;
  const originalFile = proto.getObjectEntityFile;
  const file: any = {
    name: `test/uploads/${uploadId}`,
    getMetadata: async () => [{ ...metadata, size: String(bytes.length), generation: "1" }],
    save: async (value: Buffer, options: any) => { bytes = value; metadata = options.metadata; },
    exists: async () => [true],
    createReadStream: () => Readable.from(bytes),
    setMetadata: async (value: any) => { metadata.metadata = { ...metadata.metadata, ...value.metadata }; },
  };
  // Only cloud file persistence is replaced. Real HTTP upload validation, byte
  // limits, metadata, CORS, ACL checks and media delivery are exercised.
  proto.getObjectEntityUploadURL = async options => {
    metadata = { contentType: options.contentType, metadata: {
      "custom:aclPolicy": JSON.stringify({ owner: options.userId, visibility: "private", aclRules: [] }),
      uploadComplete: "false", uploadExpires: String(Date.now() + 60000), uploadSize: String(options.size),
    } };
    return `/api/uploads/${uploadId}`;
  };
  proto.getObjectEntityFile = async path => {
    if (path !== `/objects/uploads/${uploadId}`) throw new Error("Unexpected test media path");
    return file;
  };
  try {
    await db.insert(users).values(ids.map((id, index) => ({
      id, walletAddress: wallets[index].address.toLowerCase(), username: `test-${id}`,
      email: "private@example.invalid", awayMessage: "private profile field",
    })));
    tokens.forEach((token, index) => createSession(token, ids[index], wallets[index].address));
    await registerRoutes(server, app); globalThis.setInterval = intervals;
    await new Promise<void>(resolve => server.listen(0, "127.0.0.1", resolve));
    const base = `http://127.0.0.1:${(server.address() as any).port}`;
    const request = (path: string, method = "GET", body?: unknown, token = tokens[0]) => fetch(base + path, {
      method, headers: { "Content-Type": "application/json", "X-Session-Token": token },
      ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
    });
    const provision = await request("/api/partners", "POST", { name: "Synthetic partner", origins: ["https://partner.example"], rateLimit: 1000 });
    assert.equal(provision.status, 201);
    const { id: partnerId, credential } = await provision.json();
    // A real browser includes header names but not X-Partner-Id's value in
    // preflight. Sharing an origin must not block otherwise scoped requests.
    const sharedId = randomUUID();
    await db.insert(partners).values({ id: sharedId, ownerId: ids[0], name: "Same-origin partner",
      origins: ["https://partner.example"], keyHash: "unused-synthetic-key-hash", enabled: true });
    const preflight = await fetch(base + "/api/v1/auth/challenge", { method: "OPTIONS", headers: {
      Origin: "https://partner.example", "Access-Control-Request-Method": "POST",
      "Access-Control-Request-Headers": "content-type,x-partner-id,x-session-token",
    } });
    assert.equal(preflight.status, 204);
    assert.equal(preflight.headers.get("access-control-allow-origin"), "https://partner.example");
    assert.equal(preflight.headers.get("access-control-allow-credentials"), null);
    for (const origin of ["https://not-approved.example", "null"]) {
      assert.equal((await fetch(base + "/api/v1/auth/challenge", { method: "OPTIONS", headers: {
        Origin: origin, "Access-Control-Request-Method": "POST",
        "Access-Control-Request-Headers": "content-type,x-partner-id",
      } })).status, 403);
    }
    assert.equal((await fetch(base + "/api/v1/users/me", { headers: {
      Origin: "https://partner.example", "X-Session-Token": tokens[0],
    } })).status, 403, "actual shared-origin requests still require a partner audience");
    const manage = (path: string, method: string, body?: unknown, key = credential) => fetch(base + "/api/partner-management" + path, {
      method, headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}` },
      ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
    });
    assert.equal((await fetch(base + "/api/partners", { method: "POST", headers: { Origin: base, "Content-Type": "application/json", "X-Session-Token": tokens[0] }, body: "{}" })).status, 403);
    for (const wallet of wallets.slice(0, 2)) assert.equal((await manage("/grants", "PUT", { walletAddress: wallet.address, enabled: true })).status, 200);
    const rotation = await manage("/rotate-key", "POST");
    const rotated = (await rotation.json()).credential;
    assert.equal((await manage("/communities/default", "PUT", { enabled: true })).status, 401);
    // Restore the test closure's credential without logging it.
    const management = (path: string, method: string, body?: unknown) => manage(path, method, body, rotated);

    const connected = (client: ApeIMClient) => new Promise<void>((resolve, reject) => {
      const timeout = setTimeout(() => { off(); reject(new Error("Socket authentication timed out")); }, 6000);
      const off = client.on("connection", data => { if (data.state === "connected") { clearTimeout(timeout); off(); resolve(); } });
    });
    function sdk(index: number) {
      const client = createApeIMClient({
        apiUrl: base, partnerId,
        fetch: (input, init) => fetch(input, { ...init, headers: { ...init?.headers, Origin: "https://partner.example" } }),
        webSocketFactory: url => new WebSocket(url, { origin: "https://partner.example" }) as any,
      });
      sdkClients.push(client);
      return { client, wallet: { getAddress: () => wallets[index].address, signMessage: (message: string) => wallets[index].signMessage({ message }), getChainId: async () => 33139 } };
    }
    const first = sdk(0), second = sdk(0), peer = sdk(1);
    for (const item of [first, second, peer]) {
      const ready = connected(item.client);
      await item.client.connect(item.wallet); await ready;
      assert.equal(item.client.getSession()!.user.walletAddress.toLowerCase(), item.wallet.getAddress().toLowerCase());
    }
    assert.notEqual(first.client.getSessionToken(), second.client.getSessionToken());
    assert.equal((await fetch(base + "/api/v1/users/me", { headers: {
      Origin: "https://partner.example", "X-Partner-Id": sharedId, "X-Session-Token": first.client.getSessionToken()!,
    } })).status, 403, "preflight approval cannot authorize another partner's session");
    const seen: ApeIMEvent[] = [];
    const seenSecond: ApeIMEvent[] = [];
    first.client.subscribe(event => seen.push(event));
    second.client.subscribe(event => seenSecond.push(event));
    const waitEvent = (client: ApeIMClient, type: string, check: (event: any) => boolean = () => true) => new Promise<any>((resolve, reject) => {
      const timeout = setTimeout(() => { off(); reject(new Error(`Missing ${type} event`)); }, 6000);
      const off = client.subscribe(event => { if (event.type === type && check(event)) { clearTimeout(timeout); off(); resolve(event); } });
    });
    const dm = await first.client.startDM(wallets[1].address);
    assert.equal(dm.participants.length, 2);
    assert.equal(new Set(dm.participants.map(p => p.userId)).size, 2);
    for (const participant of dm.participants) {
      assert.equal(Object.hasOwn(participant.user, "walletAddress"), false);
      assert.equal(Object.hasOwn(participant.user, "email"), false);
    }
    const notified = waitEvent(second.client, "message", event => event.data.conversationId === dm.id);
    await peer.client.sendMessage(dm.id, "A real saved test message");
    await notified;
    assert.ok((await first.client.messages(dm.id)).messages.some(m => m.content === "A real saved test message"));
    const hidden = await first.client.removeConversation(dm.id);
    assert.equal(hidden.action, "hidden");
    assert.ok(!(await first.client.listConversations()).some(c => c.id === dm.id));
    assert.ok((await peer.client.listConversations()).some(c => c.id === dm.id));
    await first.client.startDM(wallets[1].address);
    assert.ok((await first.client.listConversations()).some(c => c.id === dm.id));
    const group = await first.client.createConversation(ids.slice(1), "Synthetic group", true);
    await first.client.sendMessage(group.id, "Unread belongs to each member");
    await peer.client.markRead(group.id);
    const thirdCounts = await storage.getUnreadCounts(ids[2]);
    assert.equal(thirdCounts.find(c => c.conversationId === group.id)?.unreadCount, 1);
    const forbiddenRead = await request(`/api/conversations/${dm.id}/read`, "POST", undefined, tokens[2]);
    assert.equal(forbiddenRead.status, 403);
    const outsider = new WebSocket(base.replace("http", "ws") + "/ws");
    sockets.push(outsider); await once(outsider, "open");
    const outsiderEvents: any[] = [];
    outsider.on("message", data => outsiderEvents.push(JSON.parse(data.toString())));
    const outsiderReady = once(outsider, "message");
    outsider.send(JSON.stringify({ type: "auth", sessionToken: tokens[2] })); await outsiderReady;
    await peer.client.sendMessage(dm.id, "Private to the DM participants");
    await new Promise(resolve => setTimeout(resolve, 100));
    assert.ok(!outsiderEvents.some(event => event.data?.conversationId === dm.id));

    const category = await first.client.createCategory("Builders");
    assert.equal((await request("/api/friend-categories/" + category.id, "PATCH", { name: "Intrusion" }, tokens[1])).status, 404);
    await first.client.addFriend(ids[1]);
    await peer.client.acceptFriend(ids[0]);
    await first.client.assignCategory(ids[1], category.id);
    assert.equal((await second.client.friends()).friends.find(f => f.friendId === ids[1])?.categoryId, category.id);
    const foreign = await peer.client.createCategory("Other owner");
    await assert.rejects(first.client.assignCategory(ids[1], foreign.id), (error: any) => error instanceof ApeIMError && error.status === 404);
    await first.client.updateCategory(category.id, { name: "ApeChain builders" });
    assert.equal((await second.client.categories()).find(c => c.id === category.id)?.name, "ApeChain builders");
    await first.client.deleteCategory(category.id);
    assert.equal((await first.client.friends()).friends[0].categoryId, null);
    const presence = waitEvent(second.client, "presence_updated", event => event.data.user.id === ids[1] && event.data.user.status === "away");
    await peer.client.updateProfile(ids[1], { status: "away" }); await presence;
    const pollResponse = await first.client.request<{ message: { id: string }; poll: { options: { id: string }[] } }>("/api/polls", {
      method: "POST", body: JSON.stringify({ conversationId: dm.id, question: "Ship it?", options: ["Yes", "Retest"] }),
    });
    const pollEvent = waitEvent(first.client, "poll_updated", event => event.data.messageId === pollResponse.message.id && event.data.poll.totalVotes === 1);
    await peer.client.vote(pollResponse.poll.options[0].id); await pollEvent;
    await first.client.removeConversation(dm.id);
    await peer.client.markRead(dm.id);
    assert.ok(!(await first.client.listConversations()).some(c => c.id === dm.id), "peer reads must not unhide a DM");
    await peer.client.sendMessage(dm.id, "A new message restores the hidden DM");
    assert.ok((await first.client.listConversations()).some(c => c.id === dm.id));
    const badOrigin = await fetch(base + "/api/v1/users/me", { headers: { Origin: "https://not-approved.example" } });
    assert.equal(badOrigin.status, 403);
    assert.equal((await badOrigin.json()).error.code, "ORIGIN_DENIED");

    const upload = await first.client.upload(new Blob([Buffer.from("89504e470d0a1a0a", "hex")], { type: "image/png" }), "test.png");
    assert.equal((await first.client.fetchMedia(upload.objectPath)).size, 8);
    await assert.rejects(peer.client.fetchMedia(upload.objectPath), (error: any) => error.status === 403);
    assert.equal((await fetch(base + upload.objectPath, { headers: { Origin: "https://partner.example", "X-Partner-Id": partnerId } })).status, 401);
    await assert.rejects(first.client.fetchMedia("https://hostile.example/image.png"), /Only API-owned/);
    const corsMedia = await fetch(base + upload.objectPath, { headers: { Origin: "https://partner.example", "X-Partner-Id": partnerId, "X-Session-Token": first.client.getSessionToken()! } });
    assert.equal(corsMedia.headers.get("access-control-allow-origin"), "https://partner.example");
    assert.equal(corsMedia.headers.get("cache-control"), "private, no-store"); await corsMedia.arrayBuffer();
    await first.client.sendAttachment(dm.id, upload);
    assert.equal((await peer.client.fetchMedia(upload.objectPath)).size, 8);
    assert.equal((await request(upload.objectPath, "GET", undefined, tokens[2])).status, 403);
    await assert.rejects(first.client.sendAttachment(group.id, upload), (error: any) => error.status === 403);
    await first.client.removeConversation(group.id);
    await assert.rejects(first.client.messages(group.id), (error: any) => error.status === 403);
    const secondToken = second.client.getSessionToken()!;
    await second.client.disconnect();
    assert.equal((await request("/api/v1/users/me", "GET", undefined, secondToken)).status, 401);
    const stillConnected = waitEvent(first.client, "message", event => event.data.conversationId === dm.id);
    await peer.client.sendMessage(dm.id, "Logging out another tab must not disconnect this one");
    await stillConnected;

    const beforeProfile = await first.client.me();
    await first.client.updateProfile(ids[0], { awayMessage: "Updated without replacing the profile" });
    const afterProfile = await first.client.me();
    assert.equal(afterProfile.email, beforeProfile.email);
    assert.equal(afterProfile.username, beforeProfile.username);
    const document = await (await fetch(base + "/api/contracts/v1/openapi.json")).json();
    assert.equal(document.openapi, "3.1.0");
    assert.ok(document.paths["/users/by-wallet/{address}"]);
    assert.equal((await (await fetch(base + "/api/v1/users/me")).json()).error.code, "HTTP_401");
    const oldPartnerToken = first.client.getSessionToken()!;
    const revoked = waitEvent(first.client, "connection", event => event.data.state === "expired");
    assert.equal((await management("/communities/default", "PUT", { enabled: false })).status, 200);
    await revoked;
    assert.equal(first.client.getSessionToken(), null);
    assert.equal((await fetch(base + "/api/v1/users/me", { headers: { "X-Session-Token": oldPartnerToken } })).status, 403);
    assert.equal((await management("/communities/default", "PUT", { enabled: true })).status, 200);
    const reconnected = connected(first.client);
    await first.client.connect(first.wallet); await reconnected;
    const userRevoked = waitEvent(first.client, "connection", event => event.data.state === "expired");
    assert.equal((await management("/grants", "PUT", { walletAddress: wallets[0].address, enabled: false })).status, 200);
    await userRevoked;
    assert.ok((await db.select().from(partnerAudit).where(eq(partnerAudit.partnerId, partnerId))).length >= 5);
  } finally {
    globalThis.setInterval = intervals;
    sdkClients.forEach(client => client.dispose());
    sockets.forEach(socket => socket.terminate());
    tokens.forEach(invalidateSession);
    proto.getObjectEntityUploadURL = originalUpload;
    proto.getObjectEntityFile = originalFile;
    server.closeAllConnections();
    if (server.listening) await new Promise<void>(resolve => server.close(() => resolve()));
    await db.delete(users).where(inArray(users.id, ids));
    await pool.end();
  }
});
