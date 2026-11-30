// Browser-only fixture interception exercises the actual production components.
// No fixture users, auth bypass, or test routes are added to the application.
// Run against `npm run dev`: node script/test-chat-redesign.mjs
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdtemp, mkdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { once } from "node:events";
import WebSocket from "ws";

const base = process.env.CHAT_TEST_BASE_URL || (process.env.REPLIT_DEV_DOMAIN ? `https://${process.env.REPLIT_DEV_DOMAIN}` : "http://127.0.0.1:5000");
const output = "generated-artifacts/chat-redesign";
await mkdir(output, { recursive: true });
const profile = await mkdtemp(join(tmpdir(), "ape-chat-browser-"));
const browser = spawn("chromium", ["--headless", "--no-sandbox", "--disable-gpu", "--remote-debugging-port=9223", `--user-data-dir=${profile}`, "about:blank"], { stdio: "ignore" });
const delay = ms => new Promise(resolve => setTimeout(resolve, ms));
let socket;
let sequence = 0;
const pending = new Map();
const exceptions = [];
const writes = [];
let signedIn = true;
const now = new Date().toISOString();
const member = (id, username, status = "online") => ({ id, username, status, walletAddress: `0x${id === "test-self" ? "1" : id === "test-other" ? "2" : "3"}`.padEnd(42, "0"), isProfileComplete: true, profilePicture: null, awayMessage: "Building on ApeChain", readReceiptsEnabled: true, createdAt: now });
const me = member("test-self", "Test Builder");
const other = member("test-other", "Mira Test");
const third = member("test-third", "Devon Test", "away");
const message = (id, sender, content, conversationId = "test-dm") => ({ id, senderId: sender.id, sender, content, conversationId, messageType: "text", createdAt: now, formatting: {}, tips: [], reactions: [], readReceipts: [], replyCount: 0 });
const messages = [message("test-message-1", other, "Hello from the layout check."), message("test-message-2", me, "The live message renderer is ready."), message("test-message-3", other, "Let’s bring the builders together.")];
const conversation = (id, isGroup, name, members) => ({ id, isGroup, name, isTokenGated: false, createdBy: me.id, createdAt: now, lastMessageAt: now, participants: members.map(user => ({ userId: user.id, user, conversationId: id, joinedAt: now })), lastMessage: messages.at(-1), unreadCount: 2 });
const dm = conversation("test-dm", false, null, [me, other]);
const group = conversation("test-group", true, "Test Builders", [me, other, third]);
const conversations = [dm, group];

function call(method, params = {}) {
  const id = ++sequence;
  return new Promise((resolve, reject) => {
    pending.set(id, { resolve, reject });
    socket.send(JSON.stringify({ id, method, params }));
  });
}
async function evaluate(expression) {
  const result = await call("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true });
  if (result.exceptionDetails) throw new Error(result.exceptionDetails.text + ": " + result.exceptionDetails.exception?.description);
  return result.result.value;
}
async function waitFor(expression) {
  const deadline = Date.now() + 20000;
  while (Date.now() < deadline) {
    if (await evaluate(expression)) return;
    await delay(100);
  }
  throw new Error(`Timed out: ${expression}\n${await evaluate("document.body.innerText.slice(0, 1500)")}\nBrowser exceptions: ${JSON.stringify(exceptions)}`);
}
const click = selector => evaluate(`document.querySelector(${JSON.stringify(selector)}).click()`);
async function input(selector, value) {
  return evaluate(`(() => {const element=document.querySelector(${JSON.stringify(selector)});const setter=Object.getOwnPropertyDescriptor(element.tagName==="TEXTAREA"?HTMLTextAreaElement.prototype:HTMLInputElement.prototype,"value").set;setter.call(element,${JSON.stringify(value)});element.dispatchEvent(new Event("input",{bubbles:true}));})()`);
}
async function screenshot(name) {
  await evaluate("document.fonts.ready");
  await delay(150);
  const { data } = await call("Page.captureScreenshot", { format: "png" });
  await writeFile(`${output}/${name}.png`, Buffer.from(data, "base64"));
}
async function fulfill(requestId, value, type = "application/json") {
  await call("Fetch.fulfillRequest", { requestId, responseCode: 200, responseHeaders: [{ name: "Content-Type", value: type }], body: Buffer.from(type === "application/json" ? JSON.stringify(value) : value).toString("base64") });
}
async function intercept({ requestId, request }) {
  const { pathname, origin } = new URL(request.url);
  if (origin !== new URL(base).origin) {
    await call("Fetch.continueRequest", { requestId });
    return;
  }
  if (pathname === "/src/contexts/AuthContext.tsx") {
    await fulfill(requestId, `const user=${JSON.stringify(signedIn ? me : null)};export function AuthProvider({children}){return children};export function useAuth(){return {user,isAuthenticated:!!user,isLoading:false,hasSession:!!user,loginPending:false,isConnected:!!user,walletAddress:user?.walletAddress,logout:()=>{},updateUser:()=>{}}}`, "text/javascript");
  } else if (pathname === "/src/hooks/use-websocket.ts") {
    await fulfill(requestId, "const value={isConnected:true,on:()=>()=>{},sendTyping:()=>{},sendReadReceipt:()=>{},send:()=>{}};export function useWebSocket(){return value}", "text/javascript");
  } else if (pathname.startsWith("/api/")) {
    let result = [];
    if (request.method !== "GET") writes.push({ pathname, method: request.method, body: request.postData ? JSON.parse(request.postData) : null });
    if (pathname === "/api/conversations") result = conversations;
    else if (/\/conversations\/[^/]+\/messages$/.test(pathname)) {
      if (request.method === "POST") {
        const body = JSON.parse(request.postData);
        result = message(`sent-${messages.length}`, me, body.content, pathname.split("/")[3]);
        messages.push(result);
        dm.lastMessage = result;
      } else result = { messages: pathname.includes("test-dm") ? messages : [message("g1", third, "Welcome to the group.", "test-group")], nextCursor: null };
    } else if (pathname.endsWith("/pinned")) result = null;
    else if (pathname.includes("preferences")) result = { theme: "default", soundEnabled: false };
    else if (pathname === "/api/friends") result = { friends: [{ id: "friend-1", friend: other }, { id: "friend-2", friend: third }], categories: [] };
    else if (pathname === "/api/users/me") result = me;
    else if (pathname === "/api/friends/pending") result = [{ id: "request-1", requester: third }];
    else if (pathname === "/api/users/suggested") result = [];
    await fulfill(requestId, result);
  } else await call("Fetch.continueRequest", { requestId });
}

try {
  let target;
  for (let i = 0; i < 60; i++) {
    try {
      const response = await fetch("http://127.0.0.1:9223/json/new?about:blank", { method: "PUT" });
      target = await response.json();
      break;
    } catch { await delay(100); }
  }
  assert.ok(target, "Chromium must start");
  socket = new WebSocket(target.webSocketDebuggerUrl);
  socket.on("message", bytes => {
    const event = JSON.parse(bytes.toString());
    if (event.id) {
      const entry = pending.get(event.id);
      pending.delete(event.id);
      if (event.error) entry?.reject(new Error(event.error.message));
      else entry?.resolve(event.result);
    } else if (event.method === "Fetch.requestPaused") intercept(event.params).catch(error => { exceptions.push(error.message); call("Fetch.failRequest", { requestId: event.params.requestId, errorReason: "Failed" }).catch(() => {}); });
    else if (event.method === "Runtime.exceptionThrown") exceptions.push(event.params.exceptionDetails.exception?.description || event.params.exceptionDetails.text);
  });
  await once(socket, "open");
  await call("Page.enable");
  await call("Runtime.enable");
  await call("Network.enable");
  await call("Network.setCacheDisabled", { cacheDisabled: true });
  await call("Fetch.enable", { patterns: [{ urlPattern: "*/src/contexts/AuthContext.tsx*" }, { urlPattern: "*/src/hooks/use-websocket.ts*" }, { urlPattern: "*/api/*" }] });
  await call("Emulation.setDeviceMetricsOverride", { width: 1440, height: 920, deviceScaleFactor: 1, mobile: false });
  await call("Page.navigate", { url: `${base}/messenger` });
  await waitFor('!!document.querySelector(\'[data-testid="button-conversation-test-dm"]\')');
  await click('[data-testid="button-conversation-test-dm"]');
  await waitFor('document.body.innerText.includes("Hello from the layout check.")');
  await screenshot("desktop-conversation");
  assert.equal(await evaluate("document.documentElement.scrollWidth > window.innerWidth"), false, "Desktop must not overflow");
  await input('[data-testid="input-message"]', "Browser-checked message");
  await click('[data-testid="button-send-message"]');
  await waitFor('document.body.innerText.includes("Browser-checked message")');
  assert.ok(writes.some(w => w.pathname === "/api/conversations/test-dm/messages" && w.body.content === "Browser-checked message"), "Send must use the existing live API contract");
  assert.ok(writes.some(w => w.pathname === "/api/conversations/test-dm/read"), "Opening a conversation marks it read");
  await input('[data-testid="input-buddy-search"]', "unmatched query");
  await waitFor('!document.querySelector(\'[data-testid="button-conversation-test-dm"]\')');
  await input('[data-testid="input-buddy-search"]', "");
  await waitFor('!!document.querySelector(\'[data-testid="button-conversation-test-dm"]\')');
  await click('[data-testid="button-open-tip"]');
  await waitFor('!!document.querySelector(\'[data-testid="input-tip-amount"]\')');
  assert.ok((await evaluate("document.body.innerText")).includes("Mira Test"), "Tip dialog keeps the selected recipient");
  await click('[data-testid="button-cancel-tip"]');
  await click('[data-testid="button-open-profile"]');
  await waitFor('!!document.querySelector(\'[data-testid="input-username"]\')');
  assert.equal(await evaluate('document.querySelector(\'[data-testid="input-username"]\').value'), me.username, "Profile dialog retains real user values");
  await click('[data-testid="button-cancel"]');
  assert.ok(await evaluate('!!document.querySelector(\'[data-testid="input-image-file"][accept="image/*"]\')'), "Existing image attachment control is retained");
  await click('[data-testid="button-group-chat"]');
  await waitFor('!!document.querySelector(\'[data-testid="input-group-name"]\') || document.body.innerText.includes("Create Group Chat")');
  await evaluate('document.dispatchEvent(new KeyboardEvent("keydown",{key:"Escape",bubbles:true}))');
  // A fresh navigation closes legacy modals without relying on their presentation.
  await call("Page.navigate", { url: `${base}/messenger` });
  await waitFor('!!document.querySelector(\'[data-testid="button-conversation-test-group"]\')');
  await click('[data-testid="button-conversation-test-group"]');
  await waitFor('document.body.innerText.includes("Welcome to the group.")');
  assert.ok((await evaluate('document.querySelector(".ape-chat__context").innerText')).includes("Devon Test"), "Group context lists actual participants");
  await screenshot("desktop-group");
  await call("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });
  await call("Page.navigate", { url: `${base}/messenger` });
  await waitFor('!!document.querySelector(\'[data-testid="button-conversation-test-dm"]\')');
  await screenshot("mobile-inbox");
  assert.equal(await evaluate("document.documentElement.scrollWidth > window.innerWidth"), false, "Mobile inbox must not overflow");
  await click('[data-testid="button-conversation-test-dm"]');
  await waitFor('getComputedStyle(document.querySelector(".ape-chat__thread")).display === "flex"');
  await screenshot("mobile-conversation");
  assert.equal(await evaluate('document.querySelector(\'[data-testid="button-send-message"]\').getBoundingClientRect().bottom <= innerHeight'), true, "Mobile composer stays visible");
  await click('[data-testid="button-conversation-details"]');
  await waitFor('document.querySelector(".ape-chat__context").classList.contains("is-open")');
  assert.ok((await evaluate('document.querySelector(".ape-chat__context").innerText')).includes("Test Builders"), "Contact context uses real shared groups");
  await click('[aria-label="Close conversation details"]');
  await click('[aria-label="Back to inbox"]');
  await waitFor('getComputedStyle(document.querySelector(".ape-chat__sidebar")).display !== "none"');
  signedIn = false;
  for (const viewport of [{ width: 1440, height: 920, name: "desktop" }, { width: 390, height: 844, name: "mobile" }, { width: 390, height: 600, name: "short-mobile" }]) {
    await call("Emulation.setDeviceMetricsOverride", { width: viewport.width, height: viewport.height, deviceScaleFactor: 1, mobile: viewport.width < 760 });
    await call("Page.navigate", { url: `${base}/` });
    await waitFor('!!document.querySelector(".landing-footer")');
    await evaluate("document.fonts.ready");
    assert.equal(await evaluate('getComputedStyle(document.querySelector(".ape-chat--landing")).overflowY'), "visible", `${viewport.name}: landing must allow normal document scrolling`);
    assert.equal(await evaluate("document.documentElement.scrollWidth > window.innerWidth"), false, `${viewport.name}: landing must not overflow horizontally`);
    await evaluate('document.querySelector(\'[data-testid="button-connect-wallet-hero"]\').scrollIntoView({block:"center"})');
    assert.equal(await evaluate('(() => { const r=document.querySelector(\'[data-testid="button-connect-wallet-hero"]\').getBoundingClientRect();return r.top>=0&&r.bottom<=innerHeight; })()'), true, `${viewport.name}: wallet CTA must remain reachable`);
    await evaluate('document.querySelector(".landing-developers").scrollIntoView({block:"center"})');
    assert.equal(await evaluate('(() => { const r=document.querySelector(".landing-developers").getBoundingClientRect();return r.top<innerHeight&&r.bottom>0&&scrollY>0; })()'), true, `${viewport.name}: developer section must be reachable by scrolling`);
    await evaluate("window.scrollTo(0,document.documentElement.scrollHeight)");
    assert.equal(await evaluate('(() => {const r=document.querySelector(".landing-footer").getBoundingClientRect();return scrollY>0&&r.top>=0&&r.bottom<=innerHeight+1;})()'), true, `${viewport.name}: document must scroll all the way to footer`);
    await screenshot(`${viewport.name}-landing-footer`);
  }
  assert.deepEqual(exceptions, [], "No unhandled browser exceptions");
  console.log("PASS: desktop DM/group layouts; mobile inbox/thread/details/back; search; send API; read marking; group/profile/tip dialogs; attachment control; real context; no overflow or browser exceptions. Financial transactions were not initiated.");
  console.log("PASS: unauthenticated desktop, mobile, and short-mobile landing pages; wallet CTA, developer section, and footer reachable through normal document scrolling.");
  console.log(`Screenshots: ${output}/`);
} catch (error) {
  if (socket?.readyState === WebSocket.OPEN) await screenshot("failed-check").catch(() => {});
  throw error;
} finally {
  socket?.close();
  browser.kill("SIGTERM");
  await delay(100);
  await rm(profile, { recursive: true, force: true }).catch(() => {});
}
