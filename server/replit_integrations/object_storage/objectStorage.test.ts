import { test } from "node:test";
import assert from "node:assert/strict";
import express from "express";
import { createServer } from "node:http";
import { Readable } from "node:stream";
import { once } from "node:events";
import { WebSocket } from "ws";
import { ObjectStorageService, objectStorageClient } from "./objectStorage";
import { storage, DatabaseStorage } from "../../storage";
import { authorizeMessageAttachments, AttachmentAccessError } from "./messageAttachments";
import { pool } from "../../db";
import { MAX_UPLOAD_BYTES, matchesUploadType, validUploadMetadata } from "./uploadPolicy";

test("object storage authorization and upload limits", async (t) => {
  // No real bucket, database writes, or wallet/RPC calls in these regressions.
  const objects = new Map<string, { bytes: Buffer; metadata: any }>();
  const members = new Set(["owner", "member"]);
  const originals = {
    bucket: objectStorageClient.bucket,
    privateDir: ObjectStorageService.prototype.getPrivateObjectDir,
    conversation: storage.getConversationWithDetails,
    legacy: storage.getLegacyObjectConversations,
    user: storage.getUser,
    message: storage.createMessage,
    voice: storage.createVoiceMessage,
    updateUser: storage.updateUser,
    updateUserProfile: storage.updateUserProfile,
    profileImage: storage.isProfileImage,
  };
  let generation = 1;
  const fakeFile = (name: string): any => ({
    name, bucket: { name: "test-bucket" },
    exists: async () => [objects.has(name)],
    getMetadata: async () => [structuredClone(objects.get(name)!.metadata)],
    save: async (bytes: Buffer, options: any) => {
      const previous = objects.get(name);
      if (Number(previous?.metadata.generation || 0) !== options.preconditionOpts.ifGenerationMatch) {
        throw Object.assign(new Error("generation mismatch"), { code: 412 });
      }
      objects.set(name, {
        bytes,
        metadata: {
          ...options.metadata, size: String(bytes.length),
          generation: String(generation++), metageneration: "1",
        },
      });
    },
    setMetadata: async (patch: any, options?: any) => {
      const current = objects.get(name)!;
      if (options && Number(current.metadata.metageneration) !== options.ifMetagenerationMatch) {
        throw Object.assign(new Error("metadata changed"), { code: 412 });
      }
      current.metadata = {
        ...current.metadata, ...patch,
        metadata: { ...current.metadata.metadata, ...patch.metadata },
        metageneration: String(Number(current.metadata.metageneration) + 1),
      };
    },
    createReadStream: () => Readable.from(objects.get(name)!.bytes),
  });
  objectStorageClient.bucket = (() => ({ file: fakeFile })) as any;
  ObjectStorageService.prototype.getPrivateObjectDir = () => "/test-bucket/private";
  storage.getConversationWithDetails = async (id) => ({
    id, participants: id === "chat" ? Array.from(members, (userId) => ({ userId })) :
      id === "attacker-chat" ? [{ userId: "outsider" }] : [],
  });
  storage.getLegacyObjectConversations = async () => [];
  storage.isProfileImage = async () => false;
  storage.getUser = async (id) => ({ id, username: id }) as any;
  let createdMessages = 0;
  storage.createMessage = async (message) => {
    await authorizeMessageAttachments(message);
    return { ...message, id: `message-${++createdMessages}` } as any;
  };
  storage.createVoiceMessage = async (voice) => ({ ...voice, id: "voice" }) as any;
  storage.updateUser = async (id, updates) => ({ id, ...updates }) as any;
  storage.updateUserProfile = async (id, updates) => ({ id, ...updates }) as any;

  // Existing auth and route maintenance timers must not keep the test process alive.
  const originalInterval = global.setInterval;
  global.setInterval = ((...args: any[]) => {
    const timer = (originalInterval as any)(...args);
    timer.unref();
    return timer;
  }) as any;
  const { registerRoutes } = await import("../../routes");
  const { createSession } = await import("../../auth");
  const app = express();
  app.use(express.json());
  const server = createServer(app);
  await registerRoutes(server, app);
  global.setInterval = originalInterval;
  app.use((error: any, _req: any, res: any, _next: any) => {
    res.status(error.status || 500).json({ error: "Request rejected" });
  });
  for (const user of ["owner", "member", "outsider"]) createSession(`test-${user}`, user, "0x123");
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const address = server.address() as { port: number };
  const base = `http://127.0.0.1:${address.port}`;
  const call = (path: string, user?: string, method = "GET", body?: any, type = "application/json") =>
    fetch(base + path, {
      method,
      headers: {
        ...(user ? { "x-session-token": `test-${user}` } : {}),
        ...(body !== undefined ? { "Content-Type": type } : {}),
      },
      body: body === undefined ? undefined : Buffer.isBuffer(body) ? body : JSON.stringify(body),
    });
  const bytes = Buffer.from([0x1a, 0x45, 0xdf, 0xa3, 1, 2, 3, 4]);
  const prepare = async (voice = true) => {
    const response = await call(voice ? "/api/voice-messages/request-url" : "/api/uploads/request-url",
      "owner", "POST", { name: "test.webm", size: bytes.length, contentType: "audio/webm", conversationId: "chat" });
    assert.equal(response.status, 200);
    return response.json() as Promise<{ uploadURL: string; objectPath: string }>;
  };
  t.after(async () => {
    global.setInterval = originalInterval;
    objectStorageClient.bucket = originals.bucket;
    ObjectStorageService.prototype.getPrivateObjectDir = originals.privateDir;
    storage.getConversationWithDetails = originals.conversation;
    storage.getLegacyObjectConversations = originals.legacy;
    storage.getUser = originals.user;
    storage.createMessage = originals.message;
    storage.createVoiceMessage = originals.voice;
    storage.updateUser = originals.updateUser;
    storage.updateUserProfile = originals.updateUserProfile;
    storage.isProfileImage = originals.profileImage;
    await new Promise<void>((resolve) => server.close(() => resolve()));
    await pool.end();
  });

  await t.test("anonymous and expired sessions cannot issue URLs, write, or read", async () => {
    for (const user of [undefined, "invalid"]) {
      for (const [path, method] of [
        ["/api/uploads/request-url", "POST"], ["/api/voice-messages/request-url", "POST"],
        ["/api/uploads/id", "PUT"], ["/objects/uploads/id", "GET"],
      ]) assert.equal((await call(path, user, method)).status, 401);
    }
    assert.equal(objects.size, 0);
  });
  await t.test("metadata and voice conversation membership are required", async () => {
    for (const payload of [
      {}, { name: "x", size: 0, contentType: "image/png" },
      { name: "x", size: MAX_UPLOAD_BYTES + 1, contentType: "image/png" },
      { name: "x", size: 1.5, contentType: "image/png" },
      { name: "x", size: 8, contentType: "text/html" },
      { name: "x", size: 8, contentType: "image/svg+xml" },
    ]) assert.equal((await call("/api/uploads/request-url", "owner", "POST", payload)).status, 400);
    assert.equal((await call("/api/voice-messages/request-url", "outsider", "POST", {
      conversationId: "chat", size: 8, contentType: "audio/webm",
    })).status, 403);
    assert.equal(objects.size, 0);
  });
  await t.test("browser cookie uploads require the same origin and need no browser token", async () => {
    const payload = { name: "recording.webm", size: bytes.length, contentType: "audio/webm" };
    for (const origin of [undefined, "https://attacker.invalid"]) {
      const denied = await fetch(base + "/api/uploads/request-url", {
        method: "POST",
        headers: {
          Cookie: "ape_im_session=test-owner", "Content-Type": "application/json",
          ...(origin ? { Origin: origin } : {}),
        },
        body: JSON.stringify(payload),
      });
      assert.equal(denied.status, 403);
    }
    const response = await fetch(base + "/api/uploads/request-url", {
      method: "POST",
      headers: { Cookie: "ape_im_session=test-owner", Origin: base, "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    assert.equal(response.status, 200);
    const prepared = await response.json();
    const upload = await fetch(base + prepared.uploadURL, {
      method: "PUT",
      headers: { Cookie: "ape_im_session=test-owner", Origin: base, "Content-Type": "audio/webm" },
      body: bytes,
    });
    assert.equal(upload.status, 204);
    const download = await fetch(base + prepared.objectPath, { headers: { Cookie: "ape_im_session=test-owner" } });
    assert.equal(download.status, 200);
    assert.deepEqual(Buffer.from(await download.arrayBuffer()), bytes);
  });
  let voice: { uploadURL: string; objectPath: string };
  await t.test("URLs are identity-bound and ACLs are private before upload", async () => {
    voice = await prepare();
    assert.match(voice.uploadURL, /^\/api\/uploads\/[0-9a-f-]+$/);
    const stored = objects.get(`private/${voice.objectPath.slice("/objects/".length)}`)!;
    const policy = JSON.parse(stored.metadata.metadata["custom:aclPolicy"]);
    assert.equal(policy.owner, "owner");
    assert.equal(policy.visibility, "private");
    assert.equal(policy.aclRules[0].group.id, "chat");
    assert.equal((await call(voice.uploadURL, "member", "PUT", bytes, "audio/webm")).status, 403);
    assert.equal((await call(voice.objectPath, "outsider")).status, 403);
    assert.equal((await call(voice.objectPath, "owner")).status, 404);
  });
  await t.test("actual file size, MIME type, signature and upload expiry are enforced", async () => {
    assert.equal((await call(voice.uploadURL, "owner", "PUT", bytes.subarray(1), "audio/webm")).status, 400);
    assert.equal((await call(voice.uploadURL, "owner", "PUT", bytes, "text/html")).status, 400);
    assert.equal((await call(voice.uploadURL, "owner", "PUT", Buffer.from("<script>"), "audio/webm")).status, 400);
    assert.equal((await call(voice.uploadURL, "owner", "PUT", Buffer.alloc(MAX_UPLOAD_BYTES + 1), "audio/webm")).status, 413);
    const expired = await prepare();
    objects.get(`private/${expired.objectPath.slice("/objects/".length)}`)!.metadata.metadata.uploadExpires = "1";
    assert.equal((await call(expired.uploadURL, "owner", "PUT", bytes, "audio/webm")).status, 409);
  });
  await t.test("completed uploads cannot be overwritten and only members can read", async () => {
    assert.equal((await call(voice.uploadURL, "owner", "PUT", bytes, "audio/webm")).status, 204);
    assert.equal((await call(voice.uploadURL, "owner", "PUT", bytes, "audio/webm")).status, 409);
    const response = await call(voice.objectPath, "member");
    assert.equal(response.status, 200);
    assert.equal(response.headers.get("cache-control"), "private, no-store");
    assert.equal(response.headers.get("x-content-type-options"), "nosniff");
    assert.deepEqual(Buffer.from(await response.arrayBuffer()), bytes);
    assert.equal((await call(voice.objectPath, "outsider")).status, 403);
    members.delete("member");
    assert.equal((await call(voice.objectPath, "member")).status, 403);
    members.delete("owner");
    assert.equal((await call(voice.objectPath, "owner")).status, 403);
    members.add("owner"); members.add("member");
  });
  await t.test("voice submission checks ownership, conversation and completed upload", async () => {
    const pending = await prepare();
    const before = createdMessages;
    for (const [user, conversationId, audioUrl] of [
      ["member", "chat", voice.objectPath], ["owner", "chat", pending.objectPath],
      ["owner", "chat", "https://example.com/audio"], ["outsider", "chat", voice.objectPath],
    ]) {
      assert.equal((await call("/api/voice-messages", user, "POST", { conversationId, audioUrl })).status, 403);
    }
    assert.equal(createdMessages, before);
    const response = await call("/api/voice-messages", "owner", "POST", {
      conversationId: "chat", audioUrl: voice.objectPath, duration: 2,
    });
    assert.equal(response.status, 200);
    assert.equal((await response.json()).voiceMessage.durationMs, 2000);
    const service = new ObjectStorageService();
    assert.equal(await service.bindToConversation(voice.objectPath, "owner", "other-chat"), false);
  });
  await t.test("generic uploads are owner-only until securely attached to a conversation", async () => {
    const png = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
    const prepared = await call("/api/uploads/request-url", "owner", "POST", {
      name: "image.png", size: png.length, contentType: "image/png",
    });
    const generic = await prepared.json();
    assert.equal((await call(generic.uploadURL, "owner", "PUT", png, "image/png")).status, 204);
    assert.equal((await call(generic.objectPath, "member")).status, 403);
    assert.equal((await call("/api/conversations/chat/messages", "member", "POST", {
      content: `[img:${generic.objectPath}]`,
    })).status, 403);
    assert.equal((await call("/api/conversations/chat/messages", "owner", "POST", {
      content: `[img:${generic.objectPath}]`,
    })).status, 200);
    assert.equal((await call(generic.objectPath, "member")).status, 200);
    assert.equal((await call("/api/users/owner", "owner", "PATCH", {
      profilePicture: generic.objectPath,
    })).status, 403);
  });
  await t.test("profile images are explicitly shared without publishing chat media", async () => {
    const png = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
    const prepared = await call("/api/uploads/request-url", "owner", "POST", {
      name: "avatar.png", size: png.length, contentType: "image/png",
    });
    const image = await prepared.json();
    assert.equal((await call(image.uploadURL, "owner", "PUT", png, "image/png")).status, 204);
    assert.equal((await call("/api/users/member", "member", "PATCH", {
      profilePicture: image.objectPath,
    })).status, 403);
    assert.equal((await call(image.objectPath, "outsider")).status, 403);
    assert.equal((await call("/api/users/owner", "owner", "PATCH", {
      profilePicture: image.objectPath,
    })).status, 200);
    assert.equal((await call(image.objectPath, "outsider")).status, 200);
    assert.equal((await call(image.objectPath)).status, 401);
    assert.equal(await new ObjectStorageService().bindToConversation(image.objectPath, "owner", "chat"), false);
    assert.equal((await call("/api/users/owner", "owner", "PATCH", {
      profilePicture: voice.objectPath,
    })).status, 403);
  });
  await t.test("legacy media requires an existing message reference and current membership", async () => {
    const path = "/objects/uploads/11111111-1111-1111-1111-111111111111";
    objects.set("private/uploads/11111111-1111-1111-1111-111111111111", {
      bytes, metadata: { contentType: "audio/webm", size: String(bytes.length), metadata: {} },
    });
    assert.equal((await call(path, "owner")).status, 403);
    storage.getLegacyObjectConversations = async (input) => input === path ? ["chat"] : [];
    assert.equal((await call(path, "owner")).status, 200);
    assert.equal((await call(path, "outsider")).status, 403);
    assert.equal((await call(path)).status, 401);
    members.delete("member");
    assert.equal((await call(path, "member")).status, 403);
    members.add("member");
  });
  await t.test("all message writes reject forged legacy references, including WebSocket", async () => {
    const path = "/objects/uploads/11111111-1111-1111-1111-111111111111";
    const message = { conversationId: "attacker-chat", senderId: "outsider", content: `[img:${path}]` };
    const before = createdMessages;
    // Exercise the real persistence boundary, before it can reach any DB insert.
    await assert.rejects(new DatabaseStorage().createMessage(message), AttachmentAccessError);
    assert.equal((await call("/api/conversations/attacker-chat/messages", "outsider", "POST", message)).status, 403);
    const ws = new WebSocket(`ws://127.0.0.1:${address.port}/ws`);
    try {
      await once(ws, "open");
      const auth = once(ws, "message");
      ws.send(JSON.stringify({ type: "auth", sessionToken: "test-outsider" }));
      assert.equal(JSON.parse(String((await auth)[0])).type, "auth_success");
      const result = once(ws, "message");
      ws.send(JSON.stringify({ type: "message", ...message }));
      const response = JSON.parse(String((await result)[0]));
      assert.equal(response.type, "error");
      assert.equal(response.error, "Attachment access denied");
    } finally {
      const closed = once(ws, "close");
      ws.close();
      await closed;
    }
    assert.equal(createdMessages, before);
    assert.equal((await call(path, "outsider")).status, 403);
  });
  await t.test("profiles can retain their legacy avatar without claiming or republishing it", async () => {
    const path = "/objects/uploads/33333333-3333-3333-3333-333333333333";
    const key = "private/uploads/33333333-3333-3333-3333-333333333333";
    objects.set(key, {
      bytes: Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
      metadata: { contentType: "image/png", size: "8", metadata: {} },
    });
    const getUser = storage.getUser;
    storage.getUser = async (id) => ({ id, username: id, profilePicture: id === "owner" ? path : null }) as any;
    try {
      const before = structuredClone(objects.get(key)!.metadata);
      assert.equal((await call("/api/users/owner", "owner", "PATCH", {
        username: "changed", profilePicture: path,
      })).status, 200);
      assert.deepEqual(objects.get(key)!.metadata, before);
      assert.equal((await call("/api/users/member", "member", "PATCH", {
        profilePicture: path,
      })).status, 403);
      assert.deepEqual(objects.get(key)!.metadata, before);
    } finally {
      storage.getUser = getUser;
    }
  });
  await t.test("existing profile references share images but cannot publish legacy conversation media", async () => {
    const path = "/objects/uploads/22222222-2222-2222-2222-222222222222";
    objects.set("private/uploads/22222222-2222-2222-2222-222222222222", {
      bytes: Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
      metadata: { contentType: "image/png", size: "8", metadata: {} },
    });
    assert.equal((await call(path, "outsider")).status, 403);
    storage.isProfileImage = async (input) => input === path;
    assert.equal((await call(path, "outsider")).status, 200);
    assert.equal((await call(path)).status, 401);
    storage.getLegacyObjectConversations = async () => ["chat"];
    assert.equal((await call(path, "outsider")).status, 403);
    assert.equal((await call(path, "member")).status, 200);
    storage.getLegacyObjectConversations = async () => [];
    storage.isProfileImage = async () => false;
  });
  await t.test("unknown paths and unsupported upload content fail closed", async () => {
    assert.equal((await call("/objects/uploads/missing", "owner")).status, 404);
    assert.equal(validUploadMetadata(8, "image/svg+xml"), false);
    assert.equal(matchesUploadType(Buffer.from("<svg/>"), "image/png"), false);
    assert.equal(matchesUploadType(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), "image/png"), true);
  });
});
