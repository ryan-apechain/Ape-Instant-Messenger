import assert from 'node:assert/strict';
import { test } from 'node:test';
import { mergeMessages, conversationName } from './data';
test('invalid messages are discarded and HTTP/WebSocket echoes deduplicated', () => {
  const message = { id: 'm', conversationId: 'c', content: 'hello', createdAt: '2026-01-01' } as any;
  assert.deepEqual(mergeMessages([undefined as any, message], [undefined, null, message]), [message]);
  assert.deepEqual(mergeMessages([], { message }), []);
});
test('DM labels exclude self and tolerate absent users', () => {
  assert.equal(conversationName({ participants: [{ userId: 'me', user: { username: 'Me' } }, { userId: 'them', user: { username: 'Partner' } }] } as any, 'me'), 'Partner');
  assert.equal(conversationName({ participants: [undefined] } as any, 'me'), 'Chat');
});
