import { eq, or, and, ilike, desc, sql, inArray } from "drizzle-orm";
import { db } from "./db";
import {
  users,
  friends,
  friendCategories,
  conversations,
  conversationParticipants,
  messages,
  reactions,
  tips,
  type User,
  type InsertUser,
  type Friend,
  type InsertFriend,
  type FriendCategory,
  type InsertFriendCategory,
  type Conversation,
  type InsertConversation,
  type ConversationParticipant,
  type InsertConversationParticipant,
  type Message,
  type InsertMessage,
  type Reaction,
  type InsertReaction,
  type Tip,
  type InsertTip,
} from "@shared/schema";

export interface IStorage {
  // Users
  getUser(id: string): Promise<User | undefined>;
  getUserByWallet(walletAddress: string): Promise<User | undefined>;
  getUserByUsername(username: string): Promise<User | undefined>;
  createUser(user: InsertUser): Promise<User>;
  updateUser(id: string, updates: Partial<User>): Promise<User | undefined>;
  searchUsers(query: string): Promise<User[]>;

  // Friends
  getFriends(userId: string): Promise<{ friends: (Friend & { friend: User })[]; categories: FriendCategory[] }>;
  addFriend(userId: string, friendId: string): Promise<Friend>;
  acceptFriend(userId: string, friendId: string): Promise<Friend | undefined>;
  removeFriend(userId: string, friendId: string): Promise<void>;

  // Friend Categories
  getCategories(userId: string): Promise<FriendCategory[]>;
  createCategory(category: InsertFriendCategory): Promise<FriendCategory>;
  updateCategory(id: string, updates: Partial<FriendCategory>): Promise<FriendCategory | undefined>;
  deleteCategory(id: string): Promise<void>;

  // Conversations
  getConversations(userId: string): Promise<Conversation[]>;
  getConversation(id: string): Promise<Conversation | undefined>;
  getConversationWithDetails(id: string): Promise<any>;
  createConversation(conversation: InsertConversation, participantIds: string[]): Promise<Conversation>;
  findDirectConversation(userId1: string, userId2: string): Promise<Conversation | undefined>;

  // Messages
  getMessage(id: string): Promise<Message | undefined>;
  getMessages(conversationId: string, limit?: number): Promise<(Message & { sender: User; tips?: Tip[] })[]>;
  createMessage(message: InsertMessage): Promise<Message>;
  markMessagesAsRead(conversationId: string, userId: string): Promise<number>;

  // Tips
  getTips(userId: string): Promise<Tip[]>;
  createTip(tip: InsertTip): Promise<Tip>;

  // Reactions
  getReactions(messageId: string): Promise<(Reaction & { user: User })[]>;
  addReaction(reaction: InsertReaction): Promise<Reaction>;
  removeReaction(messageId: string, userId: string, emoji: string): Promise<void>;
}

export class DatabaseStorage implements IStorage {
  // Users
  async getUser(id: string): Promise<User | undefined> {
    const [user] = await db.select().from(users).where(eq(users.id, id));
    return user;
  }

  async getUserByWallet(walletAddress: string): Promise<User | undefined> {
    const [user] = await db.select().from(users).where(eq(users.walletAddress, walletAddress));
    return user;
  }

  async getUserByUsername(username: string): Promise<User | undefined> {
    const [user] = await db.select().from(users).where(eq(users.username, username));
    return user;
  }

  async createUser(insertUser: InsertUser): Promise<User> {
    const [user] = await db.insert(users).values(insertUser).returning();
    return user;
  }

  async updateUser(id: string, updates: Partial<User>): Promise<User | undefined> {
    const [user] = await db.update(users).set(updates).where(eq(users.id, id)).returning();
    return user;
  }

  async searchUsers(query: string): Promise<User[]> {
    if (!query || query.length < 2) return [];
    return db.select().from(users).where(ilike(users.username, `%${query}%`)).limit(20);
  }

  // Friends
  async getFriends(userId: string): Promise<{ friends: (Friend & { friend: User })[]; categories: FriendCategory[] }> {
    const friendsList = await db
      .select({
        friend: friends,
        friendUser: users,
      })
      .from(friends)
      .innerJoin(users, eq(friends.friendId, users.id))
      .where(and(eq(friends.userId, userId), eq(friends.status, "accepted")));

    const categoriesList = await db.select().from(friendCategories).where(eq(friendCategories.userId, userId));

    return {
      friends: friendsList.map((f) => ({ ...f.friend, friend: f.friendUser })),
      categories: categoriesList,
    };
  }

  async addFriend(userId: string, friendId: string): Promise<Friend> {
    // Check for existing friend request
    const [existing] = await db
      .select()
      .from(friends)
      .where(
        or(
          and(eq(friends.userId, userId), eq(friends.friendId, friendId)),
          and(eq(friends.userId, friendId), eq(friends.friendId, userId))
        )
      );

    if (existing) {
      throw new Error("Friend request already exists");
    }

    const [friend] = await db
      .insert(friends)
      .values({
        userId,
        friendId,
        status: "pending",
      })
      .returning();

    return friend;
  }

  async getPendingFriendRequests(userId: string): Promise<(Friend & { requester: User })[]> {
    const pendingRequests = await db
      .select({
        friend: friends,
        requester: users,
      })
      .from(friends)
      .innerJoin(users, eq(friends.userId, users.id))
      .where(and(eq(friends.friendId, userId), eq(friends.status, "pending")));

    return pendingRequests.map((r) => ({ ...r.friend, requester: r.requester }));
  }

  async acceptFriend(userId: string, friendId: string): Promise<Friend | undefined> {
    const [friend] = await db
      .update(friends)
      .set({ status: "accepted" })
      .where(and(eq(friends.userId, friendId), eq(friends.friendId, userId)))
      .returning();

    if (friend) {
      // Create the reverse relationship
      await db.insert(friends).values({
        userId,
        friendId,
        status: "accepted",
      });
    }

    return friend;
  }

  async removeFriend(userId: string, friendId: string): Promise<void> {
    await db
      .delete(friends)
      .where(
        or(
          and(eq(friends.userId, userId), eq(friends.friendId, friendId)),
          and(eq(friends.userId, friendId), eq(friends.friendId, userId))
        )
      );
  }

  // Friend Categories
  async getCategories(userId: string): Promise<FriendCategory[]> {
    return db.select().from(friendCategories).where(eq(friendCategories.userId, userId));
  }

  async createCategory(category: InsertFriendCategory): Promise<FriendCategory> {
    const [created] = await db.insert(friendCategories).values(category).returning();
    return created;
  }

  async updateCategory(id: string, updates: Partial<FriendCategory>): Promise<FriendCategory | undefined> {
    const [updated] = await db.update(friendCategories).set(updates).where(eq(friendCategories.id, id)).returning();
    return updated;
  }

  async deleteCategory(id: string): Promise<void> {
    await db.delete(friendCategories).where(eq(friendCategories.id, id));
  }

  // Conversations
  async getConversations(userId: string): Promise<Conversation[]> {
    const result = await db
      .select({
        conversation: conversations,
      })
      .from(conversationParticipants)
      .innerJoin(conversations, eq(conversationParticipants.conversationId, conversations.id))
      .where(eq(conversationParticipants.userId, userId))
      .orderBy(desc(conversations.lastMessageAt));

    return result.map((r) => r.conversation);
  }

  async getConversation(id: string): Promise<Conversation | undefined> {
    const [conv] = await db.select().from(conversations).where(eq(conversations.id, id));
    return conv;
  }

  async getConversationWithDetails(id: string): Promise<any> {
    const [conv] = await db.select().from(conversations).where(eq(conversations.id, id));
    if (!conv) return undefined;

    const participants = await db
      .select({
        participant: conversationParticipants,
        user: users,
      })
      .from(conversationParticipants)
      .innerJoin(users, eq(conversationParticipants.userId, users.id))
      .where(eq(conversationParticipants.conversationId, id));

    const lastMessages = await db
      .select()
      .from(messages)
      .where(eq(messages.conversationId, id))
      .orderBy(desc(messages.createdAt))
      .limit(1);

    return {
      ...conv,
      participants: participants.map((p) => ({ ...p.participant, user: p.user })),
      lastMessage: lastMessages[0],
    };
  }

  async createConversation(conversation: InsertConversation, participantIds: string[]): Promise<Conversation> {
    const [conv] = await db.insert(conversations).values(conversation).returning();

    // Add all participants including the creator
    const allParticipants = [...new Set([conversation.createdBy, ...participantIds])];
    await db.insert(conversationParticipants).values(
      allParticipants.map((userId) => ({
        conversationId: conv.id,
        userId,
      }))
    );

    return conv;
  }

  async findDirectConversation(userId1: string, userId2: string): Promise<Conversation | undefined> {
    // Find a non-group conversation where both users are participants
    const result = await db.execute(sql`
      SELECT c.* FROM conversations c
      JOIN conversation_participants cp1 ON c.id = cp1.conversation_id
      JOIN conversation_participants cp2 ON c.id = cp2.conversation_id
      WHERE c.is_group = false
      AND cp1.user_id = ${userId1}
      AND cp2.user_id = ${userId2}
      LIMIT 1
    `);

    return result.rows[0] as Conversation | undefined;
  }

  // Messages
  async getMessage(id: string): Promise<Message | undefined> {
    const [msg] = await db.select().from(messages).where(eq(messages.id, id));
    return msg;
  }

  async getMessages(conversationId: string, limit = 50): Promise<(Message & { sender: User; tips?: Tip[]; reactions?: (Reaction & { user: User })[] })[]> {
    const result = await db
      .select({
        message: messages,
        sender: users,
      })
      .from(messages)
      .innerJoin(users, eq(messages.senderId, users.id))
      .where(eq(messages.conversationId, conversationId))
      .orderBy(messages.createdAt)
      .limit(limit);

    // Get tips for these messages
    const messageIds = result.map((r) => r.message.id);
    const allTips =
      messageIds.length > 0
        ? await db.select().from(tips).where(inArray(tips.messageId, messageIds))
        : [];

    // Get reactions for these messages with user info
    const allReactions =
      messageIds.length > 0
        ? await db
            .select({
              reaction: reactions,
              user: users,
            })
            .from(reactions)
            .innerJoin(users, eq(reactions.userId, users.id))
            .where(inArray(reactions.messageId, messageIds))
        : [];

    return result.map((r) => ({
      ...r.message,
      sender: r.sender,
      tips: allTips.filter((t) => t.messageId === r.message.id),
      reactions: allReactions
        .filter((ar) => ar.reaction.messageId === r.message.id)
        .map((ar) => ({ ...ar.reaction, user: ar.user })),
    }));
  }

  async createMessage(message: InsertMessage): Promise<Message> {
    const [msg] = await db.insert(messages).values(message).returning();

    // Update conversation's lastMessageAt
    await db
      .update(conversations)
      .set({ lastMessageAt: new Date() })
      .where(eq(conversations.id, message.conversationId));

    return msg;
  }

  async markMessagesAsRead(conversationId: string, userId: string): Promise<number> {
    // Mark all messages in the conversation as read (except ones sent by this user)
    const result = await db
      .update(messages)
      .set({ readAt: new Date() })
      .where(
        and(
          eq(messages.conversationId, conversationId),
          sql`${messages.senderId} != ${userId}`,
          sql`${messages.readAt} IS NULL`
        )
      )
      .returning();

    return result.length;
  }

  // Tips
  async getTips(userId: string): Promise<Tip[]> {
    return db
      .select()
      .from(tips)
      .where(or(eq(tips.senderId, userId), eq(tips.recipientId, userId)))
      .orderBy(desc(tips.createdAt));
  }

  async createTip(tip: InsertTip): Promise<Tip> {
    const [created] = await db.insert(tips).values(tip).returning();
    return created;
  }

  // Reactions
  async getReactions(messageId: string): Promise<(Reaction & { user: User })[]> {
    const result = await db
      .select({
        reaction: reactions,
        user: users,
      })
      .from(reactions)
      .innerJoin(users, eq(reactions.userId, users.id))
      .where(eq(reactions.messageId, messageId));

    return result.map((r) => ({
      ...r.reaction,
      user: r.user,
    }));
  }

  async addReaction(reaction: InsertReaction): Promise<Reaction> {
    // Use upsert to handle duplicate reactions gracefully
    const [created] = await db
      .insert(reactions)
      .values(reaction)
      .onConflictDoNothing()
      .returning();
    
    // If no reaction was created (already exists), fetch the existing one
    if (!created) {
      const [existing] = await db
        .select()
        .from(reactions)
        .where(
          and(
            eq(reactions.messageId, reaction.messageId),
            eq(reactions.userId, reaction.userId),
            eq(reactions.emoji, reaction.emoji)
          )
        );
      return existing;
    }
    return created;
  }

  async removeReaction(messageId: string, userId: string, emoji: string): Promise<void> {
    await db
      .delete(reactions)
      .where(
        and(
          eq(reactions.messageId, messageId),
          eq(reactions.userId, userId),
          eq(reactions.emoji, emoji)
        )
      );
  }
}

export const storage = new DatabaseStorage();
