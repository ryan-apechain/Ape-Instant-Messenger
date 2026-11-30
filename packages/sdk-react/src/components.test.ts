import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { EventEmitter } from 'node:events';
import { ApeIMProvider, useApeIM } from './context';
import { createApeIMClient } from './client';
import { ConversationList, MessageContent } from './components';
import type { ApeIMContextValue, Conversation, Message } from './types';

test('composable surfaces tolerate missing peers, escape text and expose personal hide versus group leave', () => {
  const client = createApeIMClient({ apiUrl: 'https://chat.example' });
  const dm = { id: 'dm', isGroup: false, name: null, participants: [] } as unknown as Conversation;
  const group = { id: 'group', isGroup: true, name: '<script>unsafe</script>', participants: [] } as unknown as Conversation;
  const message = { id: 'message', conversationId: 'dm', content: '<script>unsafe</script>', messageType: 'text' } as Message;
  try {
    const markup = renderToStaticMarkup(createElement(ApeIMProvider, { client, children: createElement('div', null,
      createElement(ConversationList, { conversations: [undefined, dm, group] as Conversation[], onSelect: () => {} }),
      createElement(MessageContent, { message }),
    ) }));
    assert.ok(markup.includes('Hide DM'));
    assert.ok(markup.includes('Leave group'));
    assert.ok(markup.includes('Shared history is kept'));
    assert.ok(markup.includes('&lt;script&gt;unsafe&lt;/script&gt;'));
    assert.ok(!markup.includes('<script>'));
  } finally { client.dispose(); }
});

test('callback-only embedded authentication ignores an unrelated injected wallet on another chain', async () => {
  const address = `0x${'a'.repeat(40)}`;
  const originalWindow = Object.getOwnPropertyDescriptor(globalThis, 'window');
  const extension = new EventEmitter();
  let injectedReads = 0;
  let extensionRequests = 0;
  const unrelated = Object.assign(extension, {
    request: async ({ method }: { method: string }) => {
      extensionRequests++;
      return method === 'eth_chainId' ? '0x1' : [`0x${'b'.repeat(40)}`];
    },
  });
  Object.defineProperty(globalThis, 'window', { configurable: true, value: {
    get ethereum() { injectedReads++; return unrelated; },
  } });
  const client = createApeIMClient({
    apiUrl: 'https://chat.example',
    fetch: async (input, init) => {
      if (String(input).endsWith('/auth/challenge')) return Response.json({ challenge: 'embedded-wallet-challenge', chainId: 33139 });
      const body = JSON.parse(String(init?.body || '{}'));
      assert.equal(body.walletAddress, address);
      assert.equal(body.signature, '0x1234');
      assert.equal(body.chainId, 33139);
      return Response.json({ user: { id: 'embedded', walletAddress: address }, sessionToken: 'embedded-session', expiresAt: Date.now() + 60000 });
    },
    webSocketFactory: () => ({ readyState: 0, close() {}, send() {} }) as any,
  });
  const captured: { value?: ApeIMContextValue } = {};
  function Capture() { captured.value = useApeIM(); return null; }
  try {
    renderToStaticMarkup(createElement(ApeIMProvider, {
      client, getAddress: () => address,
      signMessage: async message => { assert.equal(message, 'embedded-wallet-challenge'); return '0x1234'; },
      children: createElement(Capture),
    }));
    // Exercise the provider's actual connect callback, not a reimplementation.
    await captured.value!.connect();
    assert.equal(client.getSession()!.user.walletAddress, address);
    assert.equal(injectedReads, 0, 'explicit callback adapters must not consult injected providers');
    assert.equal(extensionRequests, 0, 'the unrelated chain must not be queried');
    assert.equal(extension.listenerCount('accountsChanged'), 0);
    assert.equal(extension.listenerCount('chainChanged'), 0);
    extension.emit('accountsChanged', [`0x${'b'.repeat(40)}`]);
    extension.emit('chainChanged', '0x1');
    assert.equal(client.getSessionToken(), 'embedded-session');
  } finally {
    client.dispose();
    if (originalWindow) Object.defineProperty(globalThis, 'window', originalWindow);
    else delete (globalThis as any).window;
  }
});
