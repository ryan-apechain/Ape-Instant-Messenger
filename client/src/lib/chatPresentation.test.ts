import assert from "node:assert/strict";
import { test } from "node:test";
import type { ConversationWithDetails, User } from "@shared/schema";
import { conversationName, displayName, matchesConversation, messagePreview, sharedGroups, shortAddress } from "./chatPresentation";

const self = { id: "self", username: "Me", walletAddress: "0x1111111111111111111111111111111111111111" } as User;
const other = { id: "other", username: "Mira", walletAddress: "0x2222222222222222222222222222222222222222" } as User;
const third = { id: "third", username: "Devon", walletAddress: "0x3333333333333333333333333333333333333333" } as User;
const makeConversation = (id: string, members: User[], isGroup = false): ConversationWithDetails => ({
  id, name: null, isGroup, participants: members.map(user => ({ userId: user.id, user })),
} as ConversationWithDetails);
const dm = makeConversation("dm", [self, other]);

test("DM titles use the other participant, not the current user or a stale conversation name", () => {
  assert.equal(conversationName({ ...dm, name: "Me, Mira" }, self.id), "Mira");
  assert.equal(conversationName({ ...dm, isGroup: true, name: "Builders" }, self.id), "Builders");
  assert.equal(displayName({ ...other, username: null }), "0x2222…2222");
  assert.equal(shortAddress(""), "");
});
test("inbox search finds named groups, people and wallets case-insensitively", () => {
  assert.ok(matchesConversation(dm, "  MIRA ", self.id));
  assert.ok(matchesConversation(dm, "0x2222", self.id));
  assert.ok(matchesConversation({ ...dm, isGroup: true, name: "Builder House" }, "house", self.id));
  assert.equal(matchesConversation(dm, "Me", self.id), false);
  assert.equal(matchesConversation(dm, "not present", self.id), false);
});
test("previews describe existing message types without inventing conversation activity", () => {
  assert.equal(messagePreview(dm), "Start a conversation");
  for (const [messageType, expected] of [["image", "Photo"], ["voice", "Voice message"], ["poll", "Poll"], ["feel", "Feels sticker"], ["tip", "Crypto tip"], ["text", "Hello"]]) {
    const conversation = { ...dm, lastMessage: { content: "Hello", messageType } } as ConversationWithDetails;
    assert.equal(messagePreview(conversation), expected);
  }
});
test("shared groups require both users and exclude direct messages and unrelated groups", () => {
  const shared = makeConversation("shared", [self, other, third], true);
  const unrelated = makeConversation("unrelated", [self, third], true);
  const notMine = makeConversation("notMine", [other, third], true);
  assert.deepEqual(sharedGroups([dm, shared, unrelated, notMine], self.id, other.id).map(c => c.id), ["shared"]);
});
