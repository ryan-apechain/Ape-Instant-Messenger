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
  createdAt: timestamp("created_at").defaultNow().notNull(),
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
});

// Conversation participants
export const conversationParticipants = pgTable("conversation_participants", {
  conversationId: varchar("conversation_id", { length: 255 }).notNull().references(() => conversations.id, { onDelete: "cascade" }),
  userId: varchar("user_id", { length: 255 }).notNull().references(() => users.id, { onDelete: "cascade" }),
  joinedAt: timestamp("joined_at").defaultNow().notNull(),
  lastReadAt: timestamp("last_read_at"),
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
  readAt: timestamp("read_at"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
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
export const insertConversationParticipantSchema = createInsertSchema(conversationParticipants).omit({ joinedAt: true });
export const insertMessageSchema = createInsertSchema(messages).omit({ id: true, createdAt: true });
export const insertReactionSchema = createInsertSchema(reactions).omit({ id: true, createdAt: true });
export const insertTipSchema = createInsertSchema(tips).omit({ id: true, createdAt: true });

// Types
export type User = typeof users.$inferSelect;
export type InsertUser = z.infer<typeof insertUserSchema>;
export type FriendCategory = typeof friendCategories.$inferSelect;
export type InsertFriendCategory = z.infer<typeof insertFriendCategorySchema>;
export type Friend = typeof friends.$inferSelect;
export type InsertFriend = z.infer<typeof insertFriendSchema>;
export type Conversation = typeof conversations.$inferSelect;
export type InsertConversation = z.infer<typeof insertConversationSchema>;
export type ConversationParticipant = typeof conversationParticipants.$inferSelect;
export type InsertConversationParticipant = z.infer<typeof insertConversationParticipantSchema>;
export type Message = typeof messages.$inferSelect;
export type InsertMessage = z.infer<typeof insertMessageSchema>;
export type Tip = typeof tips.$inferSelect;
export type InsertTip = z.infer<typeof insertTipSchema>;
export type Reaction = typeof reactions.$inferSelect;
export type InsertReaction = z.infer<typeof insertReactionSchema>;

// Extended types for API responses
export type UserWithStatus = User & { isOnline?: boolean };
export type FriendWithUser = Friend & { friend: User };
export type ReactionWithUser = Reaction & { user: User };
export type MessageWithSender = Message & { sender: User; tips?: Tip[]; reactions?: ReactionWithUser[] };
export type ConversationWithDetails = Conversation & { 
  participants: (ConversationParticipant & { user: User })[]; 
  lastMessage?: MessageWithSender;
  unreadCount?: number;
};
