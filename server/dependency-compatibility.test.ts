import assert from "node:assert/strict";
import { test } from "node:test";
import { createServer } from "node:http";
import { once } from "node:events";
import { createRequire } from "node:module";
import { readFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";
import { resolve } from "node:path";
import type { AddressInfo } from "node:net";
import { Connection } from "@solana/web3.js";
import { nanoid } from "nanoid";
import postcss from "postcss";
import { z } from "zod";
import { insertMessageSchema } from "../shared/schema";

test("the upgraded Solana JSON-RPC client preserves request and response handling", async () => {
  // jayson 5 removes the vulnerable stream-json dependency. Exercise its real
  // browser client, which Solana uses even under Node, without contacting a chain.
  let requests = 0;
  const server = createServer(async (req, res) => {
    let body = "";
    for await (const chunk of req) body += chunk;
    const message = JSON.parse(body);
    requests++;
    assert.equal(message.jsonrpc, "2.0");
    assert.equal(message.method, "getVersion");
    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(JSON.stringify({
      jsonrpc: "2.0",
      id: message.id,
      result: { "solana-core": "test-version", "feature-set": 123 },
    }));
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  try {
    const { port } = server.address() as AddressInfo;
    const connection = new Connection(`http://127.0.0.1:${port}`);
    assert.deepEqual(await connection.getVersion(), {
      "solana-core": "test-version",
      "feature-set": 123,
    });
    assert.equal(requests, 1);
  } finally {
    await new Promise<void>((resolve, reject) =>
      server.close((error) => error ? reject(error) : resolve()));
  }
});

test("Google's metadata client can load the patched gaxios CommonJS entry point", async () => {
  const require = createRequire(import.meta.url);
  const metadataRequire = createRequire(require.resolve("gcp-metadata"));
  const { Gaxios } = metadataRequire("gaxios");
  const client = new Gaxios({
    adapter: async (options: unknown) => ({
      config: options, status: 200, statusText: "OK",
      headers: new Headers(), data: { ok: true },
    }),
  });
  const response = await client.request({ url: "https://example.test/metadata" });
  assert.deepEqual(response.data, { ok: true });
});

test("patched build utilities and Zod-generated schemas retain their public APIs", () => {
  assert.match(nanoid(), /^[\w-]{21}$/);
  assert.equal(postcss.parse("a { color: blue }").first?.type, "rule");

  const schema = insertMessageSchema.pick({
    conversationId: true, senderId: true, content: true,
  });
  assert.equal(schema.safeParse({
    conversationId: "conversation", senderId: "sender", content: "Hello",
  }).success, true);
  assert.equal(schema.safeParse({
    conversationId: "conversation", senderId: "sender", content: {},
  }).success, false);

  // The patched Zod 4 parser rejects oversized constrained collections before
  // validating every element (the reported resource-exhaustion vulnerability).
  let visits = 0;
  const bounded = z.array(z.string().superRefine(() => { visits++; })).max(2);
  assert.equal(bounded.safeParse(Array(1000).fill("item")).success, false);
  assert.equal(visits, 0);
});

test("all installed Zod copies use the patched release", async () => {
  const lock = JSON.parse(await readFile(new URL("../package-lock.json", import.meta.url), "utf8"));
  const copies = Object.entries(lock.packages).filter(([path]) => path.endsWith("/zod"));
  assert.ok(copies.length > 0);
  for (const [path, entry] of copies) {
    const [major, minor, patch] = (entry as { version: string }).version.split(".").map(Number);
    assert.ok(major > 4 || (major === 4 && (minor > 6 || (minor === 6 && patch >= 6))), path);
  }
});

test("wallet dependency schemas still validate real payloads with Zod 4", async () => {
  // A successful bundle alone cannot prove a major Zod override is compatible.
  // Exercise the actual dependent schemas, including their legacy record API.
  const { PaymentRequirementsSchema, HTTPRequestStructureSchema } = await import("x402/types");
  const requirement = {
    scheme: "exact", network: "base", maxAmountRequired: "100",
    resource: "https://example.test/resource", description: "Test", mimeType: "application/json",
    payTo: `0x${"11".repeat(20)}`, asset: `0x${"22".repeat(20)}`,
    maxTimeoutSeconds: 60, outputSchema: { type: "object" }, extra: { test: true },
  };
  assert.equal(PaymentRequirementsSchema.safeParse(requirement).success, true);
  assert.equal(PaymentRequirementsSchema.safeParse({ ...requirement, payTo: "invalid" }).success, false);
  assert.equal(HTTPRequestStructureSchema.safeParse({
    type: "http", method: "POST", queryParams: { page: "1" }, bodyFields: { value: 123 },
  }).success, true);

  const { CreatePolicyBodySchema } = await import("@coinbase/cdp-sdk");
  const policy = {
    scope: "account",
    rules: [{
      operation: "signEvmMessage", action: "accept",
      criteria: [{ type: "evmMessage", match: "^Hello" }],
    }],
  };
  assert.equal(CreatePolicyBodySchema.safeParse(policy).success, true);
  assert.equal(CreatePolicyBodySchema.safeParse({ ...policy, rules: Array(11).fill(policy.rules[0]) }).success, false);
  assert.equal(CreatePolicyBodySchema.safeParse({ ...policy, scope: "invalid" }).success, false);

  // WalletConnect brings two Reown versions. Check both, not just the hoisted one.
  const lock = JSON.parse(await readFile(new URL("../package-lock.json", import.meta.url), "utf8"));
  const paths = Object.keys(lock.packages).filter((path) => path.endsWith("/@reown/appkit-wallet"));
  assert.ok(paths.length > 0);
  for (const path of paths) {
    const { W3mFrameSchema, W3mFrameConstants } = await import(
      pathToFileURL(resolve(path, "dist/esm/exports/index.js")).href
    );
    const request = {
      type: W3mFrameConstants.APP_CONNECT_EMAIL,
      payload: { email: "test@example.test" },
    };
    assert.equal(W3mFrameSchema.appEvent.safeParse(request).success, true, path);
    assert.equal(W3mFrameSchema.appEvent.safeParse({
      ...request, payload: { email: "invalid" },
    }).success, false, path);
  }
});

test("every WalletConnect consumer can decode queries and pairing URIs through CommonJS", async () => {
  const lock = JSON.parse(await readFile(new URL("../package-lock.json", import.meta.url), "utf8"));
  const paths = Object.keys(lock.packages);
  // Upgrade the consuming utility instead of injecting an ESM-only decoder
  // into query-string 7, whose require() expects a callable CommonJS export.
  assert.equal(paths.some((path) => /\/(query-string|decode-uri-component)$/.test(path)), false);
  const consumers = paths.filter((path) =>
    /\/@walletconnect\/(ethereum-provider|universal-provider|sign-client|core)$/.test(path));
  assert.ok(consumers.length > 0);
  for (const path of consumers) {
    const require = createRequire(resolve(path, "package.json"));
    const { appendToQueryString, parseUri, formatUri } = require("@walletconnect/utils");
    const encoded = appendToQueryString("existing=hello%20world", {
      value: "a+b&c=d café", enabled: true,
    });
    const query = new URLSearchParams(encoded);
    assert.equal(query.get("existing"), "hello world", path);
    assert.equal(query.get("value"), "a+b&c=d café", path);
    assert.equal(query.get("enabled"), "true", path);

    const pairing = {
      protocol: "wc", topic: "a".repeat(64), version: 2, symKey: "b".repeat(64),
      relay: { protocol: "irn", data: "a+b&c=d café" },
      expiryTimestamp: 1900000000,
    };
    const parsed = parseUri(formatUri(pairing));
    assert.equal(parsed.topic, pairing.topic, path);
    assert.equal(parsed.version, 2, path);
    assert.equal(parsed.symKey, pairing.symKey, path);
    assert.deepEqual(parsed.relay, pairing.relay, path);
    assert.equal(parsed.expiryTimestamp, pairing.expiryTimestamp, path);

    const percentEncoded = parseUri(
      `wc:${pairing.topic}@2?symKey=${pairing.symKey}&relay-protocol=irn&relay-data=hello%20world%2B%26%3D`,
    );
    assert.equal(percentEncoded.relay.data, "hello world+&=", path);
  }
});
