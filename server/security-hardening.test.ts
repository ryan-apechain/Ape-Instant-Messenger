import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { createServer, type IncomingMessage } from "node:http";
import express from "express";
import type { Request, Response, NextFunction } from "express";
import {
  cookieSessionToken, requestSessionToken, setSessionCookie,
  clearSessionCookie, isSameOrigin, protectCookieRequests,
} from "./sessionTransport";
import { privateRequestLogger, productionCsp, securityHeaders } from "./httpHardening";

const request = (headers: Record<string, string> = {}) => ({ headers }) as IncomingMessage;

test("cookie parsing and legacy SDK bearer authentication", () => {
  const req = request({ cookie: "theme=dark; ape_im_session=opaque-token; other=1" });
  assert.equal(cookieSessionToken(req), "opaque-token");
  assert.equal(requestSessionToken(req), "opaque-token");
  assert.equal(cookieSessionToken(request()), undefined);
  assert.equal(requestSessionToken(request({ "x-session-token": "sdk-token" })), "sdk-token");
  assert.equal(cookieSessionToken(request({ cookie: "not_ape_im_session=wrong" })), undefined);
});

test("origin checking rejects missing, malformed and hostile origins", () => {
  assert.equal(isSameOrigin(request({ host: "app.example", origin: "https://app.example" })), true);
  for (const origin of ["https://evil.example", "https://app.example.evil.example", "null", "invalid"]) {
    assert.equal(isSameOrigin(request({ host: "app.example", origin })), false);
  }
  assert.equal(isSameOrigin(request({ host: "app.example" })), false);
});

test("cookie writes require same-origin, while SDK bearer requests remain supported", () => {
  function allowed(method: string, headers: Record<string, string>) {
    let next = false;
    let status = 0;
    protectCookieRequests({ method, headers } as Request, {
      status(code: number) { status = code; return this; },
      json() { return this; },
    } as unknown as Response, (() => { next = true; }) as NextFunction);
    return { next, status };
  }
  const cookie = { cookie: "ape_im_session=token", host: "app.example" };
  assert.equal(allowed("POST", cookie).status, 403);
  assert.equal(allowed("DELETE", { ...cookie, origin: "https://evil.example" }).status, 403);
  assert.equal(allowed("PATCH", { ...cookie, origin: "https://app.example" }).next, true);
  assert.equal(allowed("GET", cookie).next, true);
  assert.equal(allowed("POST", { host: "app.example", "x-session-mode": "cookie" }).status, 403);
  assert.equal(allowed("POST", { "x-session-token": "sdk-token" }).next, true);
});

test("production cookies are HttpOnly, Secure, SameSite Strict and cleared with the same scope", async () => {
  const previous = process.env.NODE_ENV;
  process.env.NODE_ENV = "production";
  const lines: string[] = [];
  const app = express();
  app.use(securityHeaders);
  app.use(express.json());
  app.use(privateRequestLogger((line) => lines.push(line)));
  app.post("/api/private/:id", (_req, res) => {
    setSessionCookie(res, "opaque-token", Date.now() + 86_400_000);
    res.json({ sessionToken: "private-response-token", content: "private-response-content" });
  });
  app.post("/api/logout", (_req, res) => { clearSessionCookie(res); res.json({ success: true }); });
  const server = createServer(app);
  try {
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
    const address = server.address() as { port: number };
    const base = `http://127.0.0.1:${address.port}`;
    const res = await fetch(`${base}/api/private/private-user-id?q=private-search`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ content: "private-request-content" }),
    });
    const cookie = res.headers.get("set-cookie")!;
    for (const flag of ["HttpOnly", "Secure", "SameSite=Strict", "Path=/", "Expires="]) {
      assert.ok(cookie.includes(flag), flag);
    }
    assert.equal(res.headers.get("content-security-policy"), productionCsp);
    const scriptPolicy = productionCsp.split("; ").find((directive) => directive.startsWith("script-src"));
    assert.equal(scriptPolicy, "script-src 'self'");
    await res.text();
    const logout = await fetch(`${base}/api/logout`, { method: "POST" });
    assert.match(logout.headers.get("set-cookie")!, /ape_im_session=;.*Expires=Thu, 01 Jan 1970/);
    await logout.text();
    assert.equal(lines.length, 2);
    assert.ok(lines.every((line) => /^POST API 200 in \d+ms$/.test(line)));
    assert.ok(!lines.join("").includes("private"));
  } finally {
    if (previous === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = previous;
    await new Promise<void>((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
  }
});

test("browser auth credentials are not read from or written to persistent storage", () => {
  function files(dir: string): string[] {
    return readdirSync(dir, { withFileTypes: true }).flatMap((entry) =>
      entry.isDirectory() ? files(join(dir, entry.name)) : [join(dir, entry.name)]);
  }
  for (const file of [...files("client/src"), ...files("packages/sdk-react/src")]) {
    if (!/\.tsx?$/.test(file)) continue;
    const text = readFileSync(file, "utf8");
    assert.doesNotMatch(text, /(?:localStorage|sessionStorage)\.(?:getItem|setItem)\(\s*["']ape_im_(?:sdk_session|session_token)/, file);
  }
  const routes = readFileSync("server/routes.ts", "utf8");
  assert.doesNotMatch(routes, /\[DEBUG\]/);
  assert.doesNotMatch(routes, /console\.\w+\([^;\n]*(?:req\.body|username|walletAddress|,\s*(?:error|err)\b)/);
  assert.match(routes, /return res\.json\(\{ user, expiresAt: session\.expiresAt \}\)/);
  assert.match(routes, /cookieToken \? \(isSameOrigin\(req\)/);
  assert.doesNotMatch(readFileSync("server/index.ts", "utf8"), /throw err\b|JSON\.stringify\(capturedJsonResponse\)/);
});
