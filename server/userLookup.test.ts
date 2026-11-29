import assert from "node:assert/strict";
import { test } from "node:test";
import express from "express";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import type { User } from "@shared/schema";

test("user lookup authentication and private profile visibility", async (t) => {
  process.env.DATABASE_URL = "postgresql://unused:unused@127.0.0.1:1/unused";
  // Registration starts periodic jobs; keep this isolated test from running them.
  const intervals: ReturnType<typeof setInterval>[] = [];
  const realSetInterval = global.setInterval;
  t.mock.method(global, "setInterval", (...args: Parameters<typeof setInterval>) => {
    const timer = realSetInterval(...args);
    intervals.push(timer);
    return timer;
  });
  t.after(() => intervals.forEach(clearInterval));

  const { registerRoutes } = await import("./routes");
  const { storage } = await import("./storage");
  const { pool } = await import("./db");
  t.after(() => pool.end());
  const { createSession, invalidateSession } = await import("./auth");
  const fixture: User = {
    id: "profile-owner",
    walletAddress: "0x0000000000000000000000000000000000000001",
    username: "TestBuddy",
    email: "test@example.invalid",
    xUsername: "@test",
    telegramUsername: "@test",
    profilePicture: "/objects/test-picture",
    awayMessage: "Away",
    status: "offline",
    isProfileComplete: true,
    nftPfpContract: null,
    nftPfpTokenId: null,
    readReceiptsEnabled: true,
    linkedWallets: ["0x0000000000000000000000000000000000000002"],
    createdAt: new Date("2026-01-01T00:00:00Z"),
  };
  const getUser = t.mock.method(storage, "getUser", async (id: string) =>
    id === fixture.id ? fixture : undefined);
  const getPublicUser = t.mock.method(storage, "getPublicUser", async (id: string) =>
    id === fixture.id ? fixture : undefined);
  const searchUsers = t.mock.method(storage, "searchUsers", async () => [fixture]);
  const app = express();
  const server = createServer(app);
  await registerRoutes(server, app);
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  t.after(() => new Promise<void>((resolve, reject) =>
    server.close((error) => error ? reject(error) : resolve())));
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const paths = ["/api/users/search?q=Test", `/api/users/${fixture.id}`];
  const ownerToken = "test-owner-token";
  const otherToken = "test-other-token";
  const expiredToken = "test-expired-token";
  createSession(ownerToken, fixture.id, fixture.walletAddress);
  createSession(otherToken, "another-user", fixture.walletAddress);
  createSession(expiredToken, fixture.id, fixture.walletAddress).expiresAt = Date.now() - 1;
  t.after(() => [ownerToken, otherToken, expiredToken].forEach(invalidateSession));

  await t.test("missing, invalid, and expired tokens are rejected before storage access", async () => {
    for (const token of [undefined, "invalid-token", expiredToken]) {
      for (const path of [...paths, "/api/users/search", "/api/users/nonexistent"]) {
        const response = await fetch(base + path, {
          headers: token ? { "x-session-token": token } : {},
        });
        assert.equal(response.status, 401);
        assert.deepEqual(await response.json(), {
          error: token ? "Invalid or expired session" : "Authentication required",
        });
      }
    }
    assert.equal(getUser.mock.callCount(), 0);
    assert.equal(getPublicUser.mock.callCount(), 0);
    assert.equal(searchUsers.mock.callCount(), 0);
  });

  await t.test("authenticated peers get useful profiles without private fields", async () => {
    for (const path of paths) {
      const response = await fetch(base + path, { headers: { "x-session-token": otherToken } });
      assert.equal(response.status, 200);
      const body = await response.json();
      const profile = Array.isArray(body) ? body[0] : body;
      assert.equal(profile.id, fixture.id);
      assert.equal(profile.username, fixture.username);
      assert.equal(profile.profilePicture, fixture.profilePicture);
      assert.equal(profile.status, fixture.status);
      for (const field of ["walletAddress", "email", "xUsername", "telegramUsername",
        "linkedWallets", "readReceiptsEnabled", "awayMessage", "nftPfpContract", "nftPfpTokenId", "createdAt"]) {
        assert.equal(Object.hasOwn(profile, field), false, `${field} must be omitted`);
      }
    }
  });

  await t.test("lookups stay public for owners while the current-user endpoint retains private fields", async () => {
    for (const path of paths) {
      const response = await fetch(base + path, { headers: { "x-session-token": ownerToken } });
      assert.equal(response.status, 200);
      const body = await response.json();
      assert.deepEqual(Array.isArray(body) ? body[0] : body, {
        id: fixture.id, username: fixture.username,
        profilePicture: fixture.profilePicture, status: fixture.status,
      });
    }
    const me = await fetch(base + "/api/users/me", { headers: { "x-session-token": ownerToken } });
    assert.equal(me.status, 200);
    assert.deepEqual(await me.json(), JSON.parse(JSON.stringify(fixture)));
  });

  await t.test("authenticated missing-user lookups still return 404", async () => {
    const response = await fetch(base + "/api/users/nonexistent", {
      headers: { "x-session-token": otherToken },
    });
    assert.equal(response.status, 404);
    assert.deepEqual(await response.json(), { error: "User not found" });
  });
});
