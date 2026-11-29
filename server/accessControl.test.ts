import assert from "node:assert/strict";
import { after, before, test, mock } from "node:test";
import express from "express";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { updateProfileSchema } from "../shared/userProfile";

// This suite uses storage doubles, never a developer or production database.
process.env.DATABASE_URL = "postgresql://unused:unused@127.0.0.1:1/unused";
const originalInterval = globalThis.setInterval;
const intervalMock = mock.method(globalThis, "setInterval", (...args: Parameters<typeof setInterval>) => {
  const timer = originalInterval(...args);
  timer.unref();
  return timer;
});
const { storage, DatabaseStorage } = await import("./storage");
const { pool, db } = await import("./db");
const { createSession } = await import("./auth");
const { registerRoutes } = await import("./routes");
const { verifyTokenAccess } = await import("./tokenGating");

const wallet = `0x${"1".repeat(40)}`;
const strangerWallet = `0x${"2".repeat(40)}`;
const user = {
  id: "member", username: "Alice", profilePicture: null, status: "online",
  email: "private@example.test", walletAddress: wallet,
  linkedWallets: [strangerWallet], isProfileComplete: false,
};
const publicUser = {
  id: user.id, username: user.username, profilePicture: null, status: user.status,
};
const message = { id: "message", conversationId: "private-conversation" };
let member = true;
let missing = false;
let reads = 0;
let mutations = 0;
let savedProfile: unknown;
let internalUpdates = 0;
const app = express();
// Exercise null input at the route boundary too; production's strict parser
// rejects it even earlier.
app.use(express.json({ strict: false }));
const server = createServer(app);
let base: string;

before(async () => {
  mock.method(storage, "getUser", async () => user);
  mock.method(storage, "getPublicUser", async (id: string) => id === "missing" ? undefined : user);
  // Deliberately return a full row to verify the route also strips private data.
  mock.method(storage, "searchUsers", async () => [user]);
  mock.method(storage, "updateUserProfile", async (_id: string, updates: unknown) => {
    savedProfile = updates;
    return { ...user, ...updates as object };
  });
  mock.method(storage, "updateUser", async () => {
    internalUpdates++;
    return { ...user, linkedWallets: null };
  });
  mock.method(storage, "getMessage", async () => missing ? undefined : message);
  mock.method(storage, "getPollMessageByOption", async () => missing ? undefined : message);
  mock.method(storage, "getConversationWithDetails", async () => ({
    participants: member ? [{ userId: user.id }] : [{ userId: "somebody-else" }],
  }));
  mock.method(storage, "getPollWithDetails", async () => {
    reads++;
    return { question: "Private question", options: [] };
  });
  mock.method(storage, "votePoll", async (_option: string, userId: string) => {
    mutations++;
    return { userId };
  });
  mock.method(storage, "removeVote", async () => { mutations++; });
  createSession("test-session", user.id, wallet);
  await registerRoutes(server, app);
  intervalMock.mock.restore();
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});

after(async () => {
  server.closeAllConnections();
  await new Promise<void>((resolve) => server.close(() => resolve()));
  await pool.end();
  mock.restoreAll();
});

async function request(path: string, method = "GET", body?: unknown, authenticated = true) {
  const response = await fetch(`${base}${path}`, {
    method,
    headers: {
      ...(authenticated ? { "x-session-token": "test-session" } : {}),
      ...(body !== undefined ? { "Content-Type": "application/json" } : {}),
    },
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  });
  return { status: response.status, body: await response.json() };
}

for (const [method, path] of [
  ["GET", "/api/users/search?q=Al"],
  ["GET", "/api/users/member"],
  ["PATCH", "/api/users/member"],
  ["POST", "/api/auth/sync-linked-wallets"],
  ["GET", "/api/messages/message/poll"],
  ["POST", "/api/polls/option/vote"],
  ["DELETE", "/api/polls/option/vote"],
]) {
  test(`${method} ${path} requires authentication`, async () => {
    assert.equal((await request(path, method, undefined, false)).status, 401);
  });
}

test("search and profile lookup return only public fields; /me stays private", async () => {
  assert.deepEqual((await request("/api/users/search?q=Al")).body, [publicUser]);
  assert.deepEqual((await request("/api/users/member")).body, publicUser);
  assert.equal((await request("/api/users/missing")).status, 404);
  assert.deepEqual((await request("/api/users/me")).body, user);
});

for (const field of ["id", "walletAddress", "linkedWallets", "createdAt", "isProfileComplete", "unknown"]) {
  test(`profile endpoint rejects mass assignment of ${field}`, async () => {
    savedProfile = undefined;
    const result = await request("/api/users/member", "PATCH", {
      username: "Updated", [field]: field === "linkedWallets" ? [strangerWallet] : "forged",
    });
    assert.equal(result.status, 400);
    assert.equal(savedProfile, undefined);
  });
}

test("profile validation blocks malformed input and cross-user writes", async () => {
  for (const body of [{}, [], null, { username: 12 }, { username: "" },
    { username: "a".repeat(51) }, { readReceiptsEnabled: "true" }, { status: "admin" },
    { email: "not-an-email" }]) {
    assert.equal((await request("/api/users/member", "PATCH", body)).status, 400);
  }
  assert.equal((await request("/api/users/other", "PATCH", { username: "No" })).status, 403);
});

test("normal profile edits remain supported without client-owned completion flags", async () => {
  const updates = {
    username: "Updated", email: "new@example.test", xUsername: "handle",
    telegramUsername: "handle", awayMessage: "Away", status: "away",
    profilePicture: "https://example.invalid/avatar.png", nftPfpContract: null, nftPfpTokenId: null,
    readReceiptsEnabled: false,
  };
  assert.equal((await request("/api/users/member", "PATCH", updates)).status, 200);
  assert.deepEqual(savedProfile, updates);
});

test("storage profile updater independently rejects protected columns before SQL", async () => {
  const isolated = new DatabaseStorage();
  for (const field of ["walletAddress", "linkedWallets", "id", "isProfileComplete", "createdAt"]) {
    await assert.rejects(isolated.updateUserProfile("member", { [field]: "forged" } as any));
  }
});

test("storage derives completion from a validated username, not a client flag", async () => {
  let written: any;
  const update = mock.method(db, "update", () => ({
    set: (values: unknown) => {
      written = values;
      return { where: () => ({ returning: async () => [user] }) };
    },
  }) as any);
  try {
    await new DatabaseStorage().updateUserProfile("member", { username: " Alice " });
    assert.deepEqual(written, { username: "Alice", isProfileComplete: true });
    await new DatabaseStorage().updateUserProfile("member", { awayMessage: "Hi" });
    assert.deepEqual(written, { awayMessage: "Hi" });
  } finally {
    update.mock.restore();
  }
});

test("linked wallet claims fail closed; clearing old claims is allowed", async () => {
  internalUpdates = 0;
  assert.equal((await request("/api/auth/sync-linked-wallets", "POST", {
    linkedWallets: [strangerWallet],
  })).status, 403);
  assert.equal(internalUpdates, 0);
  for (const linkedWallets of ["not-an-array", ["invalid"], [5], null]) {
    assert.equal((await request("/api/auth/sync-linked-wallets", "POST", { linkedWallets })).status, 400);
  }
  const cleared = await request("/api/auth/sync-linked-wallets", "POST", { linkedWallets: [] });
  assert.equal(cleared.status, 200);
  assert.deepEqual(cleared.body.linkedWallets, []);
  assert.equal(internalUpdates, 1);
});

for (const [method, path] of [
  ["GET", "/api/messages/message/poll"],
  ["POST", "/api/polls/option/vote"],
  ["DELETE", "/api/polls/option/vote"],
]) {
  test(`${method} ${path} rejects outsiders before reading or changing poll data`, async () => {
    member = false;
    reads = mutations = 0;
    assert.equal((await request(path, method)).status, 403);
    assert.equal(reads, 0);
    assert.equal(mutations, 0);
    member = true;
  });

  test(`${method} ${path} returns 404 for missing identifiers`, async () => {
    missing = true;
    assert.equal((await request(path, method)).status, 404);
    missing = false;
  });

  test(`${method} ${path} still works for members`, async () => {
    member = true;
    reads = mutations = 0;
    assert.equal((await request(path, method)).status, 200);
    assert.equal(method === "GET" ? reads : mutations, 1);
  });
}

test("token checks never count legacy linked wallets, including runtime extra arguments", async () => {
  const calls: any[] = [];
  const fetchMock = mock.method(globalThis, "fetch", async (_url: any, init: any) => {
    const rpc = JSON.parse(init.body);
    calls.push(rpc);
    // A wallet other than the primary would have a large balance.
    const primary = rpc.params[0].data.toLowerCase().endsWith(wallet.slice(2));
    return new Response(JSON.stringify({
      jsonrpc: "2.0", id: rpc.id, result: `0x${(primary ? "0" : "f").repeat(64)}`,
    }), { headers: { "Content-Type": "application/json" } });
  });
  try {
    const result = await (verifyTokenAccess as any)(wallet, {
      contractAddress: `0x${"3".repeat(40)}`, tokenStandard: "erc20", minBalance: "1",
    }, [strangerWallet]);
    assert.equal(result.hasAccess, false);
    assert.equal(result.balance, "0");
    assert.equal(calls.length, 1);
    assert.ok(calls[0].params[0].data.endsWith(wallet.slice(2)));
  } finally {
    fetchMock.mock.restore();
  }
});

test("an invalid primary wallet cannot authorize through a linked wallet", async () => {
  assert.equal((await (verifyTokenAccess as any)("invalid", {
    contractAddress: strangerWallet, tokenStandard: "erc20", minBalance: "1",
  }, [strangerWallet])).hasAccess, false);
  assert.equal(updateProfileSchema.safeParse({ walletAddress: strangerWallet }).success, false);
});

for (const tokenStandard of ["erc20", "erc721", "erc1155"] as const) {
  test(`${tokenStandard} still grants access for actual primary-wallet holdings`, async () => {
    const fetchMock = mock.method(globalThis, "fetch", async (_url: any, init: any) => {
      const rpc = JSON.parse(init.body);
      return new Response(JSON.stringify({
        jsonrpc: "2.0", id: rpc.id, result: `0x${"0".repeat(63)}1`,
      }), { headers: { "Content-Type": "application/json" } });
    });
    try {
      const result = await verifyTokenAccess(wallet, {
        contractAddress: `0x${"4".repeat(40)}`, tokenStandard, minBalance: "1",
      });
      assert.equal(result.hasAccess, true);
      assert.equal(result.balance, "1");
    } finally {
      fetchMock.mock.restore();
    }
  });
}

test("create, join, and revalidation reject users whose only holdings are in legacy linked wallets", async () => {
  const gate = {
    contractAddress: `0x${"5".repeat(40)}`, tokenStandard: "erc20", minBalance: "1",
  };
  const conversation = { id: "gated", isTokenGated: true };
  const stubs = [
    mock.method(storage, "getConversation", async () => conversation),
    mock.method(storage, "getConversationByInviteCode", async () => conversation),
    mock.method(storage, "getTokenGate", async () => gate),
    mock.method(storage, "removeConversationParticipant", async () => {}),
  ];
  const realFetch = globalThis.fetch;
  const fetchMock = mock.method(globalThis, "fetch", async (url: any, init: any) => {
    if (String(url).startsWith(base)) return realFetch(url, init);
    const rpc = JSON.parse(init.body);
    const primary = rpc.params[0].data.endsWith(wallet.slice(2));
    return new Response(JSON.stringify({
      jsonrpc: "2.0", id: rpc.id, result: `0x${(primary ? "0" : "f").repeat(64)}`,
    }), { headers: { "Content-Type": "application/json" } });
  });
  member = false;
  try {
    assert.equal((await request("/api/conversations/token-gated", "POST", { name: "Test", ...gate })).status, 403);
    assert.equal((await request("/api/invite/code/join", "POST")).status, 403);
    // Revalidate as a current member so revocation is exercised as well.
    member = true;
    const validation = await request("/api/conversations/gated/validate-access", "POST");
    assert.equal(validation.status, 200);
    assert.equal(validation.body.hasAccess, false);
    assert.equal(stubs[3].mock.callCount(), 1);
  } finally {
    member = true;
    fetchMock.mock.restore();
    stubs.forEach((stub) => stub.mock.restore());
  }
});
