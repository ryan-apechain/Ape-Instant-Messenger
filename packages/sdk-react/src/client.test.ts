import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createApeIMClient, ApeIMError } from './client';

const address = `0x${'1'.repeat(40)}`;
const account = { id: 'a', walletAddress: address, username: 'A', profilePicture: null, status: 'online', email: null };
const adapter = { getAddress: () => address, signMessage: async () => '0xabcd', getChainId: async () => 33139 };
class Socket {
  readyState = 1;
  onopen: any; onmessage: any; onclose: any; onerror: any;
  constructor() { queueMicrotask(() => this.onopen?.()); }
  send(payload: string) {
    if (JSON.parse(payload).type === 'auth') queueMicrotask(() => this.onmessage?.({ data: JSON.stringify({ type: 'auth_success', userId: 'a' }) }));
  }
  close() { this.readyState = 3; this.onclose?.({ code: 1000 }); }
}
function transport(expires = 60000) {
  const calls: { url: string; init?: RequestInit }[] = [];
  const fetcher: typeof fetch = async (input, init) => {
    const url = String(input);
    calls.push({ url, init });
    if (url.endsWith('/auth/challenge')) return Response.json({ challenge: 'challenge', chainId: 33139 });
    if (url.endsWith('/auth/verify')) return Response.json({ user: account, sessionToken: 'test-session', expiresAt: Date.now() + expires });
    if (url.endsWith('/missing')) return Response.json({ error: { code: 'NOT_FOUND', message: 'Missing resource' } }, { status: 404 });
    if (url.endsWith('/limited')) return Response.json({ error: { code: 'LIMITED', message: 'Try later' } }, { status: 429, headers: { 'Retry-After': '60' } });
    return Response.json([]);
  };
  return { calls, fetcher };
}
test('session/client APIs are instance-scoped, in-memory, prefix-aware and expose stable errors', async () => {
  const mock = transport();
  const sockets: Socket[] = [];
  const client = createApeIMClient({ apiUrl: 'https://api.example/apeim/', partnerId: 'partner-a', fetch: mock.fetcher,
    webSocketFactory: url => { assert.equal(url, 'wss://api.example/apeim/ws'); const socket = new Socket(); sockets.push(socket); return socket as any; } });
  const separate = createApeIMClient({ apiUrl: 'https://api.example', fetch: mock.fetcher });
  let changes = 0;
  const off = client.subscribeSession(() => { changes++; });
  try {
    await client.connect(adapter);
    await new Promise(resolve => setTimeout(resolve, 0));
    assert.equal(client.getSessionToken(), 'test-session');
    assert.equal(separate.getSessionToken(), null);
    await client.listConversations();
    assert.equal(mock.calls[2].url, 'https://api.example/apeim/api/v1/conversations');
    assert.equal((mock.calls[2].init!.headers as any)['X-Partner-Id'], 'partner-a');
    assert.equal((mock.calls[2].init!.headers as any)['X-Session-Token'], 'test-session');
    assert.ok(mock.calls.every(call => !call.url.includes('test-session')));
    assert.equal(mock.calls[2].init!.credentials, 'omit');
    assert.equal(client.resolveMediaUrl('/objects/uploads/example'), 'https://api.example/apeim/objects/uploads/example');
    const before = mock.calls.length;
    await assert.rejects(client.fetchMedia('https://evil.example/objects/secret'), /Only API-owned/);
    assert.equal(mock.calls.length, before);
    await assert.rejects(client.request('/api/missing'), (error: any) => error instanceof ApeIMError && error.code === 'NOT_FOUND' && error.status === 404);
    await assert.rejects(client.request('/api/limited'), (error: any) => error.retryAfter === 60);
    let resyncs = 0;
    client.on('resync', () => resyncs++);
    sockets[0].onclose({ code: 1006 });
    await new Promise(resolve => setTimeout(resolve, 600));
    assert.equal(client.getConnectionState(), 'connected');
    assert.equal(resyncs, 1);
    off();
    await client.disconnect();
    assert.equal(changes, 1);
    assert.equal(client.getSessionToken(), null);
  } finally { client.dispose(); separate.dispose(); }
});
test('expiry and cancellation cannot restore a superseded wallet session', async () => {
  const mock = transport(30);
  const client = createApeIMClient({ apiUrl: 'https://api.example', fetch: mock.fetcher, webSocketFactory: () => new Socket() as any });
  try {
    await client.connect(adapter);
    await new Promise(resolve => setTimeout(resolve, 60));
    assert.equal(client.getSessionToken(), null);
    assert.equal(client.getConnectionState(), 'expired');
    let release: () => void = () => {};
    const pending = client.connect({ ...adapter, signMessage: async () => { await new Promise<void>(resolve => { release = resolve; }); return '0xabcd'; } });
    await new Promise(resolve => setTimeout(resolve, 0));
    await client.disconnect();
    release();
    await assert.rejects(pending, /cancelled/);
    assert.equal(client.getSessionToken(), null);
  } finally { client.dispose(); }
});
