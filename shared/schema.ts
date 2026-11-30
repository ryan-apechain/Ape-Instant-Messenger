import { sql, relations } from "drizzle-orm";
import { pgTable, text, varchar, timestamp, boolean, integer, jsonb, primaryKey, unique } from "drizzle-orm/pg-core";
import { createInsertSchema, createSelectSchema } from "drizzle-zod";
import { z } from "zod";

// Users table - stores user profile information with Glyph wallet
export const users = pgTable("users", {
  id: varchar("id", { length: 255 }).primaryKey().default(sql`gen_random_uuid()`),
  walletAddress: varchar("wallet_address", { length: 255 }).notNull().unique(),
  username: varchar("username", { length: 50 }).unique(),
  email: varchar("email", { length: 255 }),
  profilePicture: text("profile_picture"),
  xUsername: varchar("x_username", { length: 50 }),
  telegramUsername: varchar("telegram_username", { length: 50 }),
  awayMessage: text("away_message"),
  status: varchar("status", { length: 20 }).default("offline").notNull(),
  isProfileComplete: boolean("is_profile_complete").default(false).notNull(),
  nftPfpContract: varchar("nft_pfp_contract", { length: 255 }),
  nftPfpTokenId: varchar("nft_pfp_token_id", { length: 255 }),
  readReceiptsEnabled: boolean("read_receipts_enabled").default(true).notNull(),
  linkedWallets: text("linked_wallets").array(), // Glyph-linked wallets for token-gated access
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

// Friend categories for organizing buddies
export const partners = pgTable("partners", {
  id: varchar("id", { length: 255 }).primaryKey().default(sql`gen_random_uuid()`),
  ownerId: varchar("owner_id", { length: 255 }).notNull().references(() => users.id, { onDelete: "cascade" }),
  name: varchar("name", { length: 100 }).notNull(),
  origins: text("origins").array().notNull(),
  keyHash: varchar("key_hash", { length: 64 }).notNull(),
  enabled: boolean("enabled").notNull().default(true),
  rateLimit: integer("rate_limit").notNull().default(120),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const partnerGrants = pgTable("partner_grants", {
  partnerId: varchar("partner_id", { length: 255 }).notNull().references(() => partners.id, { onDelete: "cascade" }),
  userId: varchar("user_id", { length: 255 }).notNull().references(() => users.id, { onDelete: "cascade" }),
  community: varchar("community", { length: 100 }).notNull().default("default"),
  enabled: boolean("enabled").notNull().default(true),
}, table => ({ pk: primaryKey({ columns: [table.partnerId, table.userId] }) }));

export const partnerCommunities = pgTable("partner_communities", {
  partnerId: varchar("partner_id", { length: 255 }).notNull().references(() => partners.id, { onDelete: "cascade" }),
  name: varchar("name", { length: 100 }).notNull(),
  enabled: boolean("enabled").notNull().default(true),
}, table => ({ pk: primaryKey({ columns: [table.partnerId, table.name] }) }));

export const partnerAudit = pgTable("partner_audit", {
  id: varchar("id", { length: 255 }).primaryKey().default(sql`gen_random_uuid()`),
  partnerId: varchar("partner_id", { length: 255 }).notNull().references(() => partners.id, { onDelete: "cascade" }),
  action: varchar("action", { length: 100 }).notNull(),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

// Friend categories for organizing buddies
export const friendCategories = pgTable("friend_categories", {
  id: varchar("id", { length: 255 }).primaryKey().default(sql`gen_random_uuid()`),
  userId: varchar("user_id", { length: 255 }).notNull().references(() => users.id, { onDelete: "cascade" }),
  name: varchar("name", { length: 50 }).notNull(),
  sortOrder: integer("sort_order").default(0).notNull(),
});

// Friends/buddies relationship
export const friends = pgTable("friends", {
  id: varchar("id", { length: 255 }).primaryKey().default(sql`gen_random_uuid()`),
  userId: varchar("user_id", { length: 255 }).notNull().references(() => users.id, { onDelete: "cascade" }),
  friendId: varchar("friend_id", { length: 255 }).notNull().references(() => users.id, { onDelete: "cascade" }),
  categoryId: varchar("category_id", { length: 255 }).references(() => friendCategories.id, { onDelete: "set null" }),
  status: varchar("status", { length: 20 }).default("pending").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

// Conversations (1-on-1 and group chats)
export const conversations = pgTable("conversations", {
  id: varchar("id", { length: 255 }).primaryKey().default(sql`gen_random_uuid()`),
  name: varchar("name", { length: 100 }),
  isGroup: boolean("is_group").default(false).notNull(),
  createdBy: varchar("created_by", { length: 255 }).notNull().references(() => users.id, { onDelete: "cascade" }),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  lastMessageAt: timestamp("last_message_at").defaultNow().notNull(),
  // Token gating fields
  isTokenGated: boolean("is_token_gated").default(false).notNull(),
  inviteCode: varchar("invite_code", { length: 50 }).unique(),
  // Pinned message
  pinnedMessageId: varchar("pinned_message_id", { length: 255 }),
});

// Token gate configuration for conversations
export const conversationTokenGates = pgTable("conversation_token_gates", {
  id: varchar("id", { length: 255 }).primaryKey().default(sql`gen_random_uuid()`),
  conversationId: varchar("conversation_id", { length: 255 }).notNull().references(() => conversations.id, { onDelete: "cascade" }).unique(),
  contractAddress: varchar("contract_address", { length: 255 }).notNull(),
  tokenStandard: varchar("token_standard", { length: 20 }).notNull(), // "erc20", "erc721", "erc1155"
  tokenId: varchar("token_id", { length: 255 }), // For ERC1155, optional for ERC721
  minBalance: varchar("min_balance", { length: 78 }).default("1").notNull(), // Minimum balance required (string for big numbers)
  tokenName: varchar("token_name", { length: 100 }), // Cached token name for display
  tokenSymbol: varchar("token_symbol", { length: 20 }), // Cached token symbol
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

// Conversation participants
export const conversationParticipants = pgTable("conversation_participants", {
  conversationId: varchar("conversation_id", { length: 255 }).notNull().references(() => conversations.id, { onDelete: "cascade" }),
  userId: varchar("user_id", { length: 255 }).notNull().references(() => users.id, { onDelete: "cascade" }),
  joinedAt: timestamp("joined_at").defaultNow().notNull(),
  lastReadAt: timestamp("last_read_at"),
  hiddenAt: timestamp("hidden_at"), // Personal DM inbox visibility; never deletes history.
  lastTokenValidatedAt: timestamp("last_token_validated_at"), // For token-gated chats
}, (table) => ({
  pk: primaryKey({ columns: [table.conversationId, table.userId] }),
}));

// Messages
export const messages = pgTable("messages", {
  id: varchar("id", { length: 255 }).primaryKey().default(sql`gen_random_uuid()`),
  conversationId: varchar("conversation_id", { length: 255 }).notNull().references(() => conversations.id, { onDelete: "cascade" }),
  senderId: varchar("sender_id", { length: 255 }).notNull().references(() => users.id, { onDelete: "cascade" }),
  content: text("content").notNull(),
  formatting: jsonb("formatting"),
  messageType: varchar("message_type", { length: 20 }).default("text").notNull(),
  isEphemeral: boolean("is_ephemeral").default(false).notNull(),
  ephemeralExpiresAt: timestamp("ephemeral_expires_at"),
  readAt: timestamp("read_at"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  // Threading - reply to a parent message
  parentMessageId: varchar("parent_message_id", { length: 255 }),
  replyCount: integer("reply_count").default(0).notNull(),
});

// Message reactions
export const reactions = pgTable("reactions", {
  id: varchar("id", { length: 255 }).primaryKey().default(sql`gen_random_uuid()`),
  messageId: varchar("message_id", { length: 255 }).notNull().references(() => messages.id, { onDelete: "cascade" }),
  userId: varchar("user_id", { length: 255 }).notNull().references(() => users.id, { onDelete: "cascade" }),
  emoji: varchar("emoji", { length: 10 }).notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
}, (table) => ({
  uniqueReaction: unique().on(table.messageId, table.userId, table.emoji),
}));

// User preferences for chat customization
export const userPreferences = pgTable("user_preferences", {
  userId: varchar("user_id", { length: 255 }).primaryKey().references(() => users.id, { onDelete: "cascade" }),
  chatBubbleColor: varchar("chat_bubble_color", { length: 20 }).default("#1D3FE7"),
  chatTheme: varchar("chat_theme", { length: 20 }).default("default"),
  notificationSound: varchar("notification_sound", { length: 50 }).default("default"),
  soundEnabled: boolean("sound_enabled").default(true).notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

// Per-conversation preferences
export const conversationPreferences = pgTable("conversation_preferences", {
  id: varchar("id", { length: 255 }).primaryKey().default(sql`gen_random_uuid()`),
  conversationId: varchar("conversation_id", { length: 255 }).notNull().references(() => conversations.id, { onDelete: "cascade" }),
  userId: varchar("user_id", { length: 255 }).notNull().references(() => users.id, { onDelete: "cascade" }),
  notificationSound: varchar("notification_sound", { length: 50 }),
  chatBubbleColor: varchar("chat_bubble_color", { length: 20 }),
  chatTheme: varchar("chat_theme", { length: 20 }),
  muted: boolean("muted").default(false).notNull(),
}, (table) => ({
  uniqueConvUser: unique().on(table.conversationId, table.userId),
}));

// Message read receipts for group chats (seen by)
export const messageReadReceipts = pgTable("message_read_receipts", {
  id: varchar("id", { length: 255 }).primaryKey().default(sql`gen_random_uuid()`),
  messageId: varchar("message_id", { length: 255 }).notNull().references(() => messages.id, { onDelete: "cascade" }),
  userId: varchar("user_id", { length: 255 }).notNull().references(() => users.id, { onDelete: "cascade" }),
  readAt: timestamp("read_at").defaultNow().notNull(),
}, (table) => ({
  uniqueMessageUser: unique().on(table.messageId, table.userId),
}));

// Voice messages
export const voiceMessages = pgTable("voice_messages", {
  id: varchar("id", { length: 255 }).primaryKey().default(sql`gen_random_uuid()`),
  messageId: varchar("message_id", { length: 255 }).notNull().references(() => messages.id, { onDelete: "cascade" }),
  audioUrl: text("audio_url").notNull(),
  durationMs: integer("duration_ms").notNull(),
  transcription: text("transcription"),
  transcriptionStatus: varchar("transcription_status", { length: 20 }).default("pending"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

// Polls for group chats
export const polls = pgTable("polls", {
  id: varchar("id", { length: 255 }).primaryKey().default(sql`gen_random_uuid()`),
  messageId: varchar("message_id", { length: 255 }).notNull().references(() => messages.id, { onDelete: "cascade" }),
  question: text("question").notNull(),
  allowMultiple: boolean("allow_multiple").default(false).notNull(),
  expiresAt: timestamp("expires_at"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

// Poll options
export const pollOptions = pgTable("poll_options", {
  id: varchar("id", { length: 255 }).primaryKey().default(sql`gen_random_uuid()`),
  pollId: varchar("poll_id", { length: 255 }).notNull().references(() => polls.id, { onDelete: "cascade" }),
  label: varchar("label", { length: 200 }).notNull(),
  sortOrder: integer("sort_order").default(0).notNull(),
});

// Poll votes
export const pollVotes = pgTable("poll_votes", {
  id: varchar("id", { length: 255 }).primaryKey().default(sql`gen_random_uuid()`),
  optionId: varchar("option_id", { length: 255 }).notNull().references(() => pollOptions.id, { onDelete: "cascade" }),
  userId: varchar("user_id", { length: 255 }).notNull().references(() => users.id, { onDelete: "cascade" }),
  createdAt: timestamp("created_at").defaultNow().notNull(),
}, (table) => ({
  uniqueVote: unique().on(table.optionId, table.userId),
}));

// Scheduled messages
export const scheduledMessages = pgTable("scheduled_messages", {
  id: varchar("id", { length: 255 }).primaryKey().default(sql`gen_random_uuid()`),
  conversationId: varchar("conversation_id", { length: 255 }).notNull().references(() => conversations.id, { onDelete: "cascade" }),
  senderId: varchar("sender_id", { length: 255 }).notNull().references(() => users.id, { onDelete: "cascade" }),
  content: text("content").notNull(),
  formatting: jsonb("formatting"),
  sendAt: timestamp("send_at").notNull(),
  status: varchar("status", { length: 20 }).default("pending").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

// Crypto tips/transfers
export const tips = pgTable("tips", {
  id: varchar("id", { length: 255 }).primaryKey().default(sql`gen_random_uuid()`),
  messageId: varchar("message_id", { length: 255 }).references(() => messages.id, { onDelete: "set null" }),
  senderId: varchar("sender_id", { length: 255 }).notNull().references(() => users.id, { onDelete: "cascade" }),
  recipientId: varchar("recipient_id", { length: 255 }).notNull().references(() => users.id, { onDelete: "cascade" }),
  tokenType: varchar("token_type", { length: 20 }).notNull(),
  tokenAddress: varchar("token_address", { length: 255 }),
  tokenId: varchar("token_id", { length: 255 }),
  amount: varchar("amount", { length: 78 }),
  txHash: varchar("tx_hash", { length: 255 }),
  status: varchar("status", { length: 20 }).default("pending").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

// Relations
export const usersRelations = relations(users, ({ many }) => ({
  sentFriendRequests: many(friends, { relationName: "sentFriendRequests" }),
  receivedFriendRequests: many(friends, { relationName: "receivedFriendRequests" }),
  friendCategories: many(friendCategories),
  conversationParticipants: many(conversationParticipants),
  messages: many(messages),
  sentTips: many(tips, { relationName: "sentTips" }),
  receivedTips: many(tips, { relationName: "receivedTips" }),
}));

export const friendCategoriesRelations = relations(friendCategories, ({ one, many }) => ({
  user: one(users, { fields: [friendCategories.userId], references: [users.id] }),
  friends: many(friends),
}));

export const friendsRelations = relations(friends, ({ one }) => ({
  user: one(users, { fields: [friends.userId], references: [users.id], relationName: "sentFriendRequests" }),
  friend: one(users, { fields: [friends.friendId], references: [users.id], relationName: "receivedFriendRequests" }),
  category: one(friendCategories, { fields: [friends.categoryId], references: [friendCategories.id] }),
}));

export const conversationsRelations = relations(conversations, ({ one, many }) => ({
  creator: one(users, { fields: [conversations.createdBy], references: [users.id] }),
  participants: many(conversationParticipants),
  messages: many(messages),
  tokenGate: one(conversationTokenGates),
}));

export const conversationTokenGatesRelations = relations(conversationTokenGates, ({ one }) => ({
  conversation: one(conversations, { fields: [conversationTokenGates.conversationId], references: [conversations.id] }),
}));

export const conversationParticipantsRelations = relations(conversationParticipants, ({ one }) => ({
  conversation: one(conversations, { fields: [conversationParticipants.conversationId], references: [conversations.id] }),
  user: one(users, { fields: [conversationParticipants.userId], references: [users.id] }),
}));

export const messagesRelations = relations(messages, ({ one, many }) => ({
  conversation: one(conversations, { fields: [messages.conversationId], references: [conversations.id] }),
  sender: one(users, { fields: [messages.senderId], references: [users.id] }),
  tips: many(tips),
  reactions: many(reactions),
}));

export const reactionsRelations = relations(reactions, ({ one }) => ({
  message: one(messages, { fields: [reactions.messageId], references: [messages.id] }),
  user: one(users, { fields: [reactions.userId], references: [users.id] }),
}));

export const tipsRelations = relations(tips, ({ one }) => ({
  message: one(messages, { fields: [tips.messageId], references: [messages.id] }),
  sender: one(users, { fields: [tips.senderId], references: [users.id], relationName: "sentTips" }),
  recipient: one(users, { fields: [tips.recipientId], references: [users.id], relationName: "receivedTips" }),
}));

// Insert schemas
export const insertUserSchema = createInsertSchema(users).omit({ id: true, createdAt: true });
export const insertFriendCategorySchema = createInsertSchema(friendCategories).omit({ id: true });
export const insertFriendSchema = createInsertSchema(friends).omit({ id: true, createdAt: true });
export const insertConversationSchema = createInsertSchema(conversations).omit({ id: true, createdAt: true, lastMessageAt: true });
export const insertConversationTokenGateSchema = createInsertSchema(conversationTokenGates).omit({ id: true, createdAt: true });
export const insertConversationParticipantSchema = createInsertSchema(conversationParticipants).omit({ joinedAt: true });
export const insertMessageSchema = createInsertSchema(messages).omit({ id: true, createdAt: true });
export const insertReactionSchema = createInsertSchema(reactions).omit({ id: true, createdAt: true });
export const insertTipSchema = createInsertSchema(tips).omit({ id: true, createdAt: true });
export const insertUserPreferencesSchema = createInsertSchema(userPreferences).omit({ updatedAt: true });
export const insertConversationPreferencesSchema = createInsertSchema(conversationPreferences).omit({ id: true });
export const insertMessageReadReceiptSchema = createInsertSchema(messageReadReceipts).omit({ id: true, readAt: true });
export const insertVoiceMessageSchema = createInsertSchema(voiceMessages).omit({ id: true, createdAt: true });
export const insertPollSchema = createInsertSchema(polls).omit({ id: true, createdAt: true });
export const insertPollOptionSchema = createInsertSchema(pollOptions).omit({ id: true });
export const insertPollVoteSchema = createInsertSchema(pollVotes).omit({ id: true, createdAt: true });
export const insertScheduledMessageSchema = createInsertSchema(scheduledMessages).omit({ id: true, createdAt: true });

// Types
export type User = typeof users.$inferSelect;
export type InsertUser = z.infer<typeof insertUserSchema>;
export type FriendCategory = typeof friendCategories.$inferSelect;
export type InsertFriendCategory = z.infer<typeof insertFriendCategorySchema>;
export type Friend = typeof friends.$inferSelect;
export type InsertFriend = z.infer<typeof insertFriendSchema>;
export type Conversation = typeof conversations.$inferSelect;
export type InsertConversation = z.infer<typeof insertConversationSchema>;
export type ConversationTokenGate = typeof conversationTokenGates.$inferSelect;
export type InsertConversationTokenGate = z.infer<typeof insertConversationTokenGateSchema>;
export type ConversationParticipant = typeof conversationParticipants.$inferSelect;
export type InsertConversationParticipant = z.infer<typeof insertConversationParticipantSchema>;
export type Message = typeof messages.$inferSelect;
export type InsertMessage = z.infer<typeof insertMessageSchema>;
export type Tip = typeof tips.$inferSelect;
export type InsertTip = z.infer<typeof insertTipSchema>;
export type Reaction = typeof reactions.$inferSelect;
export type InsertReaction = z.infer<typeof insertReactionSchema>;
export type UserPreferences = typeof userPreferences.$inferSelect;
export type InsertUserPreferences = z.infer<typeof insertUserPreferencesSchema>;
export type ConversationPreferences = typeof conversationPreferences.$inferSelect;
export type InsertConversationPreferences = z.infer<typeof insertConversationPreferencesSchema>;
export type MessageReadReceipt = typeof messageReadReceipts.$inferSelect;
export type InsertMessageReadReceipt = z.infer<typeof insertMessageReadReceiptSchema>;
export type VoiceMessage = typeof voiceMessages.$inferSelect;
export type InsertVoiceMessage = z.infer<typeof insertVoiceMessageSchema>;
export type Poll = typeof polls.$inferSelect;
export type InsertPoll = z.infer<typeof insertPollSchema>;
export type PollOption = typeof pollOptions.$inferSelect;
export type InsertPollOption = z.infer<typeof insertPollOptionSchema>;
export type PollVote = typeof pollVotes.$inferSelect;
export type InsertPollVote = z.infer<typeof insertPollVoteSchema>;
export type ScheduledMessage = typeof scheduledMessages.$inferSelect;
export type InsertScheduledMessage = z.infer<typeof insertScheduledMessageSchema>;

// Extended types for API responses
export type UserWithStatus = User & { isOnline?: boolean };
export type FriendWithUser = Friend & { friend: User };
export type ReactionWithUser = Reaction & { user: User };
export type MessageWithSender = Message & { 
  sender: User; 
  tips?: Tip[]; 
  reactions?: ReactionWithUser[];
  voiceMessage?: VoiceMessage;
  poll?: Poll & { options: (PollOption & { votes: number; votedByMe?: boolean })[] };
  readReceipts?: (MessageReadReceipt & { user: User })[];
};
export type ConversationWithDetails = Conversation & { 
  participants: (ConversationParticipant & { user: User })[]; 
  lastMessage?: MessageWithSender;
  unreadCount?: number;
  tokenGate?: ConversationTokenGate;
};
export type PollWithDetails = Poll & {
  options: (PollOption & { votes: PollVote[]; voteCount: number })[];
  totalVotes: number;
};
