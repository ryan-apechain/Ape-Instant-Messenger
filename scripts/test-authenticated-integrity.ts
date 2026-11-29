// Run with: npx tsx scripts/test-authenticated-integrity.ts
// Uses isolated synthetic users, cleans up its database writes, and never sends funds.
import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import express from "express";
import { createServer } from "node:http";
import { parseEther, type Address } from "viem";
import { inArray } from "drizzle-orm";
import { profileUpdateSchema } from "../server/profileValidation";
import { tipRequestSchema, verifyNativeTip, type TipChainReader } from "../server/tipVerification";
import { registerRoutes } from "../server/routes";
import { createSession } from "../server/auth";
import { storage } from "../server/storage";
import { db, pool } from "../server/db";
import { users, tips } from "../shared/schema";

const sender = `0x${"11".repeat(20)}` as Address;
const recipient = `0x${"22".repeat(20)}` as Address;
const hash = `0x${"ab".repeat(32)}`;
const blockHash = `0x${"cd".repeat(32)}`;
const input = tipRequestSchema.parse({ recipientId: "b", tokenType: "native", amount: "0.1", txHash: hash });
let checks = 0;
function check(condition: unknown) { assert.ok(condition); checks++; }

async function main() {
  for (const field of ["id", "walletAddress", "linkedWallets", "createdAt", "isProfileComplete", "role"]) {
    check(!profileUpdateSchema.safeParse({ username: "valid", [field]: "attacker" }).success);
  }
  check(profileUpdateSchema.safeParse({ username: "valid", status: "away", readReceiptsEnabled: false }).success);
  for (const body of [{}, { username: "" }, { status: "admin" }, { readReceiptsEnabled: "false" }]) {
    check(!profileUpdateSchema.safeParse(body).success);
  }
  for (const change of [
    { txHash: undefined }, { txHash: "0xfake" }, { status: "completed" }, { senderId: "victim" },
    { tokenType: "APE" }, { tokenType: "erc20" }, { tokenAddress: sender }, { tokenId: "1" },
    { amount: "0" }, { amount: "-1" }, { amount: "1e3" }, { amount: "0.0000000000000000001" },
    { amount: "Infinity" }, { amount: 1 },
  ]) check(!tipRequestSchema.safeParse({ ...input, ...change }).success);

  const transaction = {
    hash, chainId: 33139, from: sender, to: recipient, value: parseEther("0.1"),
    input: "0x", blockHash, blockNumber: BigInt(100),
  };
  const receipt = { transactionHash: hash, status: "success", blockHash, blockNumber: BigInt(100) };
  function reader(tx = {}, rc = {}, extra = {}): TipChainReader {
    return {
      getChainId: async () => 33139,
      getTransaction: async () => ({ ...transaction, ...tx }),
      getTransactionReceipt: async () => ({ ...receipt, ...rc }),
      getBlockNumber: async () => BigInt(101),
      getBlock: async () => ({ hash: blockHash }),
      ...extra,
    } as unknown as TipChainReader;
  }
  await verifyNativeTip(input, sender, recipient, reader()); checks++;
  for (const invalid of [
    reader({ from: recipient }), reader({ to: sender }), reader({ value: BigInt(1) }),
    reader({ chainId: 1 }), reader({ input: "0xaabb" }), reader({}, { status: "reverted" }),
    reader({ blockHash: null, blockNumber: null }), reader({ hash: `0x${"ef".repeat(32)}` }),
    reader({}, {}, { getChainId: async () => 1 }),
    reader({}, {}, { getBlockNumber: async () => BigInt(100) }),
    reader({}, {}, { getBlock: async () => ({ hash: "reorg" }) }),
    reader({}, {}, { getTransactionReceipt: async () => { throw new Error("not found"); } }),
  ]) {
    await assert.rejects(() => verifyNativeTip(input, sender, recipient, invalid)); checks++;
  }

  const createdIds: string[] = [];
  const app = express();
  app.use(express.json());
  const server = createServer(app);
  try {
    const a = await storage.createUser({ walletAddress: `0x${randomBytes(20).toString("hex")}` });
    createdIds.push(a.id);
    const b = await storage.createUser({ walletAddress: `0x${randomBytes(20).toString("hex")}` });
    createdIds.push(b.id);
    await registerRoutes(server, app);
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
    const port = (server.address() as { port: number }).port;
    const session = randomUUID();
    createSession(session, a.id, a.walletAddress);
    async function request(path: string, method: string, body: unknown, authenticated = true) {
      return fetch(`http://127.0.0.1:${port}${path}`, {
        method, headers: { "content-type": "application/json", ...(authenticated ? { "x-session-token": session } : {}) },
        body: JSON.stringify(body),
      });
    }
    check((await request(`/api/users/${a.id}`, "PATCH", { walletAddress: sender })).status === 400);
    check((await request(`/api/users/${a.id}`, "PATCH", { id: "spoofed", isProfileComplete: true })).status === 400);
    check((await storage.getUser(a.id))?.walletAddress === a.walletAddress);
    check((await request(`/api/users/${b.id}`, "PATCH", { username: "intrusion" })).status === 403);
    check((await request(`/api/users/${a.id}`, "PATCH", { awayMessage: "test", readReceiptsEnabled: false })).status === 200);
    check((await request(`/api/users/${a.id}`, "PATCH", { username: `test-${randomUUID()}` })).status === 200);
    check((await storage.getUser(a.id))?.isProfileComplete === true);
    check((await request(`/api/users/${a.id}`, "PATCH", { username: "anon" }, false)).status === 401);
    const body = { recipientId: b.id, tokenType: "native", amount: "0.1", txHash: hash };
    for (const change of [{ txHash: undefined }, { status: "completed" }, { amount: "-1" }, { tokenType: "erc20" }]) {
      check((await request("/api/tips", "POST", { ...body, ...change })).status === 400);
    }
    check((await request("/api/tips", "POST", body, false)).status === 401);
    check((await request("/api/tips", "POST", { ...body, recipientId: randomUUID() })).status === 404);
    check((await request("/api/tips", "POST", { ...body, conversationId: randomUUID() })).status === 403);
    check((await storage.getTips(b.id)).length === 0);

    // Exercise the database replay lock with concurrent writers and case variants.
    const uniqueHash = `0x${randomBytes(32).toString("hex")}`;
    const tip = { senderId: a.id, recipientId: b.id, tokenType: "native", amount: "0.1", txHash: uniqueHash, status: "completed" };
    const results = await Promise.allSettled([
      storage.createTip(tip),
      storage.createTip({ ...tip, txHash: `0x${uniqueHash.slice(2).toUpperCase()}` }),
    ]);
    check(results.filter((r) => r.status === "fulfilled").length === 1);
    check(results.filter((r) => r.status === "rejected").length === 1);
    check((await storage.getTips(b.id)).length === 1);
    // A message insert failure must roll back the entire financial record.
    await assert.rejects(() => storage.createTip({ ...tip, txHash: `0x${randomBytes(32).toString("hex")}` }, {
      conversationId: randomUUID(), senderId: a.id, content: "must not persist",
    })); checks++;
    check((await storage.getTips(b.id)).length === 1);
  } finally {
    if (createdIds.length) {
      await db.delete(tips).where(inArray(tips.senderId, createdIds));
      await db.delete(users).where(inArray(users.id, createdIds));
    }
    server.closeAllConnections();
    if (server.listening) await new Promise<void>((resolve) => server.close(() => resolve()));
    await pool.end();
  }
  console.log(`Passed ${checks} authenticated-integrity regression checks; synthetic records removed.`);
}

main().then(() => process.exit(0), (error) => { console.error(error); process.exit(1); });
