import assert from "node:assert/strict";
import { test } from "node:test";
import { createServer } from "node:http";
import { randomBytes } from "node:crypto";
import { once } from "node:events";
import express from "express";
import { WebSocket, WebSocketServer } from "ws";
import { privateKeyToAccount } from "viem/accounts";

test("real auth routes support cookie restore, WebSocket auth, logout and SDK bearer sessions", async () => {
  // Only the user repository is replaced: exercise real wallet signatures,
  // session storage, HTTP handlers and WebSocket handlers without database writes.
  // Unref the app's periodic housekeeping so it cannot keep this test alive.
  const originalInterval = globalThis.setInterval;
  globalThis.setInterval = ((...args: Parameters<typeof setInterval>) =>
    originalInterval(...args).unref()) as typeof setInterval;
  const { registerRoutes } = await import("./routes");
  const { storage } = await import("./storage");
  const account = privateKeyToAccount(`0x${randomBytes(32).toString("hex")}`);
  const user = { id: "test-user", walletAddress: account.address, username: "test-user", status: "online" };
  const originals = {
    getUserByWallet: storage.getUserByWallet,
    getUser: storage.getUser,
    updateUser: storage.updateUser,
  };
  storage.getUserByWallet = async () => user as any;
  storage.getUser = async () => user as any;
  storage.updateUser = async () => user as any;
  const app = express();
  app.use(express.json());
  const server = createServer(app);
  const sockets = new Set<WebSocket>();
  const otherWebSocket = new WebSocketServer({ noServer: true });
  try {
    await registerRoutes(server, app);
    server.on("upgrade", (req, socket, head) => {
      if (req.url === "/vite-hmr") otherWebSocket.handleUpgrade(req, socket, head, ws => ws.send("hot-reload-ready"));
    });
    globalThis.setInterval = originalInterval;
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
    const { port } = server.address() as { port: number };
    const base = `http://127.0.0.1:${port}`;
    const hotReload = new WebSocket(base.replace("http", "ws") + "/vite-hmr");
    sockets.add(hotReload);
    const hotReloadMessage = once(hotReload, "message");
    await once(hotReload, "open");
    assert.equal(String((await hotReloadMessage)[0]), "hot-reload-ready", "chat must leave other WebSocket paths alone");
    const hotReloadClosed = once(hotReload, "close");
    hotReload.close(); await hotReloadClosed;
    async function signIn(cookieMode: boolean) {
      const challengeRes = await fetch(`${base}/api/auth/challenge`, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ walletAddress: account.address }),
      });
      const { challenge } = await challengeRes.json();
      const signature = await account.signMessage({ message: challenge });
      return fetch(`${base}/api/auth/verify`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json", Origin: base,
          ...(cookieMode ? { "x-session-mode": "cookie" } : {}),
        },
        body: JSON.stringify({ walletAddress: account.address, signature }),
      });
    }
    async function wsAuth(cookie: string, origin: string | undefined, sessionToken?: string) {
      const ws = new WebSocket(`ws://127.0.0.1:${port}/ws`, {
        headers: { ...(cookie ? { Cookie: cookie } : {}), ...(origin ? { Origin: origin } : {}) },
      });
      sockets.add(ws);
      await once(ws, "open");
      const message = once(ws, "message");
      ws.send(JSON.stringify({ type: "auth", ...(sessionToken ? { sessionToken } : {}) }));
      const [data] = await message;
      const closed = once(ws, "close");
      ws.close();
      await closed;
      sockets.delete(ws);
      return JSON.parse(data.toString());
    }

    const login = await signIn(true);
    assert.equal(login.status, 200);
    assert.equal(login.headers.get("cache-control"), "no-store");
    const body = await login.json();
    assert.equal(body.user.id, user.id);
    assert.ok(!("sessionToken" in body));
    const cookie = login.headers.get("set-cookie")!.split(";")[0];
    const me = await fetch(`${base}/api/users/me`, { headers: { Cookie: cookie } });
    assert.equal(me.status, 200);
    assert.equal((await me.json()).id, user.id);
    assert.equal((await wsAuth(cookie, base)).type, "auth_success");
    assert.equal((await wsAuth(cookie, "https://hostile.example")).type, "auth_error");
    assert.equal((await wsAuth(cookie, undefined)).type, "auth_error");
    const csrf = await fetch(`${base}/api/auth/logout`, {
      method: "POST", headers: { Cookie: cookie, Origin: "https://hostile.example" },
    });
    assert.equal(csrf.status, 403);
    await csrf.text();
    const logout = await fetch(`${base}/api/auth/logout`, {
      method: "POST", headers: { Cookie: cookie, Origin: base },
    });
    assert.equal(logout.status, 200);
    assert.match(logout.headers.get("set-cookie")!, /Expires=Thu, 01 Jan 1970/);
    await logout.text();
    const expired = await fetch(`${base}/api/users/me`, { headers: { Cookie: cookie } });
    assert.equal(expired.status, 401);
    await expired.text();
    assert.equal((await wsAuth(cookie, base)).type, "auth_error");

    const sdkLogin = await signIn(false);
    assert.equal(sdkLogin.headers.get("set-cookie"), null);
    const sdk = await sdkLogin.json();
    assert.equal(typeof sdk.sessionToken, "string");
    const sdkMe = await fetch(`${base}/api/users/me`, { headers: { "x-session-token": sdk.sessionToken } });
    assert.equal(sdkMe.status, 200);
    await sdkMe.text();
    // Browser partners must now be explicitly registered. Non-browser bearer
    // consumers remain supported without an Origin; a random host is denied.
    assert.equal((await wsAuth("", "https://sdk-host.example", sdk.sessionToken)).type, "auth_error");
    assert.equal((await wsAuth("", undefined, sdk.sessionToken)).type, "auth_success");
    const sdkLogout = await fetch(`${base}/api/auth/logout`, {
      method: "POST", headers: { "x-session-token": sdk.sessionToken },
    });
    assert.equal(sdkLogout.status, 200);
    await sdkLogout.text();
    const invalidSdk = await fetch(`${base}/api/users/me`, { headers: { "x-session-token": sdk.sessionToken } });
    assert.equal(invalidSdk.status, 401);
    await invalidSdk.text();
  } finally {
    globalThis.setInterval = originalInterval;
    for (const socket of sockets) socket.terminate();
    otherWebSocket.close();
    Object.assign(storage, originals);
    await new Promise<void>((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
  }
});
