import assert from "node:assert/strict";
import { test } from "node:test";
import { createPublicClient, custom, encodeAbiParameters, concat, type Hex } from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { apeChain } from "viem/chains";
import { verifyWalletSignature } from "./walletVerification";
import { generateAuthChallenge, verifyAuthSignature } from "./auth";

const account = privateKeyToAccount(`0x${"11".repeat(32)}`);
const contract = `0x${"22".repeat(20)}` as const;
test("EOA signatures bind the exact challenged address and consume once", async () => {
  const challenge = generateAuthChallenge(account.address);
  assert.match(challenge, /Chain ID: 33139/);
  const signature = await account.signMessage({ message: challenge });
  const results = await Promise.all([verifyAuthSignature(account.address, signature), verifyAuthSignature(account.address, signature)]);
  assert.equal(results.filter(result => result.valid).length, 1);
  assert.equal(await verifyWalletSignature(contract, challenge, signature, {
    getChainId: async () => 1, verifyMessage: async () => true,
  } as any), false);
});
test("expired and replaced challenges cannot authenticate", async () => {
  const old = generateAuthChallenge(account.address);
  generateAuthChallenge(account.address);
  const signature = await account.signMessage({ message: old });
  assert.equal((await verifyAuthSignature(account.address, signature)).valid, false);
  const fresh = generateAuthChallenge(account.address);
  const freshSignature = await account.signMessage({ message: fresh });
  const originalNow = Date.now;
  const issuedAt = Date.now();
  try {
    Date.now = () => issuedAt + 6 * 60 * 1000;
    assert.equal((await verifyAuthSignature(account.address, freshSignature)).valid, false);
  } finally { Date.now = originalNow; }
});
test("a partner challenge cannot be exchanged in a different audience", async () => {
  const challenge = generateAuthChallenge(account.address, "partner-a");
  const signature = await account.signMessage({ message: challenge });
  assert.equal((await verifyAuthSignature(account.address, signature, "partner-b")).valid, false);
  assert.equal((await verifyAuthSignature(account.address, signature)).valid, false);
  assert.equal((await verifyAuthSignature(account.address, signature, "partner-a")).valid, true);
});
test("1271 and 6492 verification use the chain-aware universal verifier and fail closed", async () => {
  const wrapped = concat([encodeAbiParameters(
    [{ type: "address" }, { type: "bytes" }, { type: "bytes" }],
    [contract, "0x1234", "0xabcd"],
  ), `0x${"6492".repeat(16)}`]);
  for (const signature of ["0xabcd", wrapped] as Hex[]) {
    const calls: any[] = [];
    const client = createPublicClient({ chain: apeChain, transport: custom({
      request: async ({ method, params }) => {
        calls.push({ method, params });
        if (method === "eth_chainId") return "0x8173";
        if (method === "eth_call") return "0x01";
        throw new Error("Unexpected RPC");
      },
    }) });
    assert.equal(await verifyWalletSignature(contract, "challenge", signature, client), true);
    const call = calls.find(call => call.method === "eth_call");
    assert.ok(call);
    assert.ok(call.params[0].data.toLowerCase().includes(contract.slice(2)));
    const denied = createPublicClient({ chain: apeChain, transport: custom({ request: async ({ method }) => method === "eth_chainId" ? "0x8173" : "0x00" }) });
    assert.equal(await verifyWalletSignature(contract, "challenge", signature, denied), false);
  }
  assert.equal(await verifyWalletSignature(contract, "challenge", "0xabcd", {
    getChainId: async () => { throw new Error("RPC unavailable"); }, verifyMessage: async () => true,
  } as any), false);
});
