// Isolated packaging smoke test. No package is published or application
// dependencies changed. Generated fixtures and tarballs are ignored.
import { execFileSync } from "node:child_process";
import { mkdir, writeFile, readFile, rm } from "node:fs/promises";
import { resolve, join } from "node:path";
import { pathToFileURL } from "node:url";
import { createRequire } from "node:module";
import assert from "node:assert/strict";

const root = resolve(import.meta.dirname, "..");
const output = join(root, "generated-artifacts", "sdk-consumer");
const fixture = join(output, "app");
await mkdir(fixture, { recursive: true });
const packed = JSON.parse(execFileSync("npm", ["pack", "./packages/sdk-react", "--pack-destination", output, "--json", "--ignore-scripts"], { cwd: root, encoding: "utf8" }));
const tarball = join(output, packed[0].filename);
await rm(join(fixture, "node_modules"), { recursive: true, force: true });
await rm(join(fixture, "package-lock.json"), { force: true });
await writeFile(join(fixture, "package.json"), JSON.stringify({
  private: true, type: "module",
  scripts: { build: "vite build", check: "tsc --noEmit" },
  dependencies: { "ape-im-sdk-react": `file:${tarball}`, react: "18.3.1", "react-dom": "18.3.1" },
  devDependencies: { vite: "7.3.8", typescript: "5.6.3", "@types/react": "18.3.11", "@types/react-dom": "18.3.1" },
}, null, 2));
await writeFile(join(fixture, "tsconfig.json"), JSON.stringify({ compilerOptions: {
  target: "ES2020", lib: ["ESNext", "DOM"], module: "ESNext", moduleResolution: "bundler", jsx: "react-jsx",
  strict: true, skipLibCheck: true, noEmit: true, esModuleInterop: true,
}, include: ["src"] }));
await mkdir(join(fixture, "src"), { recursive: true });
await writeFile(join(fixture, "index.html"), '<div id="root"></div><script type="module" src="/src/main.tsx"></script>');
await writeFile(join(fixture, "src/main.tsx"), `
import React, {useState} from "react";
import {createRoot} from "react-dom/client";
import {ApeIMProvider, createApeIMClient, ConversationList, Thread, Composer, FriendCategories, ChatWidget, useConversations, useApeIMEvents, type User, type Account, type ApeIMEvent} from "ape-im-sdk-react";
import "ape-im-sdk-react/styles.css";
const client = createApeIMClient({apiUrl:"https://chat.example",partnerId:"public-partner"});
const off = client.subscribeSession(session => {const address: string | undefined = session?.user.walletAddress; void address;});
off();
function App() {
 const {conversations,isLoading,error}=useConversations();
 const [selected,setSelected]=useState<string|null>(null);
 const state=useApeIMEvents((event:ApeIMEvent)=>{if(event.type==="message") console.assert(!!event.data.id);});
 return <main><span>{state}</span><ConversationList conversations={conversations} isLoading={isLoading} error={error} onSelect={c=>setSelected(c.id)}/><Thread conversationId={selected}/><FriendCategories/><ChatWidget/></main>;
}
createRoot(document.getElementById("root")!).render(<ApeIMProvider client={client} getAddress={()=>"0x"+"1".repeat(40)} signMessage={async()=> "0xabcd"}><App/></ApeIMProvider>);
`);
execFileSync("npm", ["install", "--ignore-scripts", "--no-audit", "--no-fund"], { cwd: fixture, stdio: "inherit" });
execFileSync("npm", ["run", "check"], { cwd: fixture, stdio: "inherit" });
execFileSync("npm", ["run", "build"], { cwd: fixture, stdio: "inherit" });
const require = createRequire(join(fixture, "package.json"));
const cjs = require("ape-im-sdk-react");
const esm = await import(pathToFileURL(join(fixture, "node_modules/ape-im-sdk-react/dist/index.mjs")).href);
for (const name of ["ApeIMProvider", "ChatWidget", "createApeIMClient", "ConversationList", "Thread", "Composer", "FriendCategories", "useApeIMEvents", "useMedia"]) {
  assert.equal(typeof cjs[name], "function", `CJS export ${name}`);
  assert.equal(typeof esm[name], "function", `ESM export ${name}`);
}
const contract = JSON.parse(await readFile(require.resolve("ape-im-sdk-react/openapi.json"), "utf8"));
assert.equal(contract.openapi, "3.1.0");
assert.ok((await readFile(require.resolve("ape-im-sdk-react/partner-guide.md"), "utf8")).includes("Compatibility and feedback"));
const { createServer } = await import(pathToFileURL(require.resolve("vite")).href);
const vite = await createServer({ root: fixture, configFile: false, server: { host: "127.0.0.1", port: 0 } });
try {
  await vite.listen();
  const port = vite.httpServer.address().port;
  const base = `http://127.0.0.1:${port}`;
  const entry = await (await fetch(base + "/src/main.tsx")).text();
  assert.ok(!entry.includes("Failed to resolve"));
  const dependencies = [...entry.matchAll(/["']([^"']*\/\.vite\/deps\/[^"']+)["']/g)].map(match => match[1]);
  assert.ok(dependencies.some(path => path.includes("ape-im-sdk-react")), "SDK participates in normal Vite dependency optimization");
  for (const dependency of new Set(dependencies)) {
    const response = await fetch(new URL(dependency, base));
    assert.equal(response.status, 200, "Optimized dependency loads");
    await response.text();
  }
} finally { await vite.close(); }
console.log("Packed SDK passed clean CJS, ESM, declarations, styles, OpenAPI, Vite build and normal Vite dependency optimization.");
