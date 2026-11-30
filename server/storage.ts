import { eq, or, and, ilike, desc, sql, inArray, lt, ne, asc, count, isNull } from "drizzle-orm";
import { db } from "./db";
import { updateProfileSchema, type ProfileUpdate, type PublicUser } from "@shared/userProfile";
import {
  users,
  friends,
  friendCategories,
  conversations,
  conversationParticipants,
  conversationTokenGates,
  messages,
  reactions,
  tips,
  userPreferences,
  conversationPreferences,
  messageReadReceipts,
  voiceMessages,
  polls,
  pollOptions,
  pollVotes,
  scheduledMessages,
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
  type ConversationTokenGate,
  type Message,
  type InsertMessage,
  type Reaction,
  type InsertReaction,
  type Tip,
  type InsertTip,
  type UserPreferences,
  type InsertUserPreferences,
  type ConversationPreferences,
  type InsertConversationPreferences,
  type MessageReadReceipt,
  type VoiceMessage,
  type InsertVoiceMessage,
  type Poll,
  type InsertPoll,
  type PollOption,
  type InsertPollOption,
  type PollVote,
  type ScheduledMessage,
  type InsertScheduledMessage,
} from "@shared/schema";
import { storageEvents } from "./storageEvents";

export interface IStorage {
  // Users
  getUser(id: string): Promise<User | undefined>;
  getPublicUser(id: string): Promise<PublicUser | undefined>;
  getUserByWallet(walletAddress: string): Promise<User | undefined>;
  getUserByUsername(username: string): Promise<User | undefined>;
  createUser(user: InsertUser): Promise<User>;
  updateUser(id: string, updates: Partial<User>): Promise<User | undefined>;
  updateUserProfile(id: string, updates: ProfileUpdate): Promise<User | undefined>;
  searchUsers(query: string): Promise<PublicUser[]>;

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
  getMessages(conversationId: string, limit?: number, cursor?: string): Promise<{ messages: (Message & { sender: User; tips?: Tip[]; reactions?: (Reaction & { user: User })[]; readReceipts?: (MessageReadReceipt & { user: User })[] })[]; nextCursor: string | null }>;
  createMessage(message: InsertMessage): Promise<Message>;
  markMessagesAsRead(conversationId: string, userId: string): Promise<number>;
  deleteExpiredEphemeralMessages(): Promise<number>;

  // Tips
  getTips(userId: string): Promise<Tip[]>;
  createTip(tip: InsertTip, message?: InsertMessage): Promise<Tip>;

  // Reactions
  getReactions(messageId: string): Promise<(Reaction & { user: User })[]>;
  addReaction(reaction: InsertReaction): Promise<Reaction>;
  removeReaction(messageId: string, userId: string, emoji: string): Promise<void>;

  // User Preferences
  getUserPreferences(userId: string): Promise<UserPreferences | undefined>;
  upsertUserPreferences(prefs: InsertUserPreferences): Promise<UserPreferences>;

  // Conversation Preferences
  getConversationPreferences(conversationId: string, userId: string): Promise<ConversationPreferences | undefined>;
  upsertConversationPreferences(prefs: InsertConversationPreferences): Promise<ConversationPreferences>;

  // Message Read Receipts
  getMessageReadReceipts(messageId: string): Promise<(MessageReadReceipt & { user: User })[]>;
  addMessageReadReceipt(messageId: string, userId: string): Promise<MessageReadReceipt>;

  // Voice Messages
  getVoiceMessage(messageId: string): Promise<VoiceMessage | undefined>;
  getLegacyObjectConversations(objectPath: string): Promise<string[]>;
  isProfileImage(objectPath: string): Promise<boolean>;
  createVoiceMessage(voiceMsg: InsertVoiceMessage): Promise<VoiceMessage>;
  updateVoiceMessageTranscription(id: string, transcription: string): Promise<VoiceMessage | undefined>;
  updateVoiceMessageMessageId(id: string, messageId: string): Promise<VoiceMessage | undefined>;

  // Polls
  getPoll(messageId: string): Promise<Poll | undefined>;
  getPollMessageByOption(optionId: string): Promise<Message | undefined>;
  getPollWithDetails(messageId: string, userId?: string): Promise<any>;
  createPoll(poll: InsertPoll, options: string[]): Promise<Poll>;
  votePoll(optionId: string, userId: string): Promise<PollVote>;
  removeVote(optionId: string, userId: string): Promise<void>;

  // Scheduled Messages
  getScheduledMessages(userId: string): Promise<ScheduledMessage[]>;
  getPendingScheduledMessages(): Promise<ScheduledMessage[]>;
  createScheduledMessage(msg: InsertScheduledMessage): Promise<ScheduledMessage>;
  updateScheduledMessageStatus(id: string, status: string): Promise<ScheduledMessage | undefined>;
  deleteScheduledMessage(id: string): Promise<void>;

  // Suggested Buddies
  getSuggestedBuddies(userId: string, limit?: number): Promise<User[]>;

  // Unread Counts
  getUnreadCounts(userId: string): Promise<{ conversationId: string; unreadCount: number }[]>;

  // User Directory
  listAllUsers(options: { search?: string; limit?: number; cursor?: string; excludeUserId?: string }): Promise<{ users: User[]; nextCursor?: string }>;

  // Token-Gated Chats
  createTokenGatedConversation(params: {
    name: string;
    createdBy: string;
    inviteCode: string;
    contractAddress: string;
    tokenStandard: string;
    tokenId?: string;
    minBalance: string;
    tokenName?: string;
    tokenSymbol?: string;
  }): Promise<Conversation>;
  getConversationByInviteCode(inviteCode: string): Promise<Conversation | undefined>;
  getTokenGate(conversationId: string): Promise<ConversationTokenGate | undefined>;
  getTokenGatedConversations(userId: string): Promise<any[]>;
  getAllTokenGatedConversations(): Promise<Conversation[]>;
  getConversationParticipants(conversationId: string): Promise<ConversationParticipant[]>;
  addConversationParticipant(conversationId: string, userId: string): Promise<void>;
  removeConversationParticipant(conversationId: string, userId: string): Promise<void>;
  updateParticipantValidation(conversationId: string, userId: string): Promise<void>;

  // Pinned Messages
  pinMessage(conversationId: string, messageId: string): Promise<Conversation>;
  unpinMessage(conversationId: string): Promise<Conversation>;
  getPinnedMessage(conversationId: string): Promise<(Message & { sender: User }) | undefined>;

  // Message Threading
  getThreadReplies(parentMessageId: string): Promise<(Message & { sender: User })[]>;
  incrementReplyCount(messageId: string): Promise<void>;
}

export class DatabaseStorage implements IStorage {
  // Users
  async getUser(id: string): Promise<User | undefined> {
    const [user] = await db.select().from(users).where(eq(users.id, id));
    return user;
  }

  async getPublicUser(id: string): Promise<PublicUser | undefined> {
    const [user] = await db.select({
      id: users.id, username: users.username,
      profilePicture: users.profilePicture, status: users.status,
    }).from(users).where(eq(users.id, id));
    return user;
  }

  async getUserByWallet(walletAddress: string): Promise<User | undefined> {
    const [user] = await db.select().from(users).where(sql`lower(${users.walletAddress}) = ${walletAddress.toLowerCase()}`);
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

  async updateUserProfile(id: string, updates: ProfileUpdate): Promise<User | undefined> {
    // Validate here as well as at the HTTP boundary. Never forward raw client
    // input to the internal updateUser method used for server-owned attributes.
    const profile = updateProfileSchema.parse(updates);
    const [user] = await db.update(users).set({
      ...profile,
      ...(profile.username !== undefined ? { isProfileComplete: true } : {}),
    }).where(eq(users.id, id)).returning();
    return user;
  }

  async searchUsers(query: string): Promise<PublicUser[]> {
    if (!query || query.length < 2) return [];
    return db.select({
      id: users.id, username: users.username,
      profilePicture: users.profilePicture, status: users.status,
    }).from(users).where(ilike(users.username, `%${query}%`)).limit(20);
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
      .where(and(eq(conversationParticipants.userId, userId), isNull(conversationParticipants.hiddenAt)))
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
    const allParticipants = Array.from(new Set([conversation.createdBy, ...participantIds]));
    return db.transaction(async tx => {
      // Serialize creation for the same pair, including concurrent requests.
      if (!conversation.isGroup && allParticipants.length === 2) {
        const pair = [...allParticipants].sort().join(":");
        await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtextextended(${pair}, 0))`);
        const existing = await tx.execute(sql`
          SELECT c.id FROM conversations c
          WHERE c.is_group = false
          AND (SELECT count(*) FROM conversation_participants cp WHERE cp.conversation_id = c.id) = 2
          AND EXISTS (SELECT 1 FROM conversation_participants cp WHERE cp.conversation_id = c.id AND cp.user_id = ${allParticipants[0]})
          AND EXISTS (SELECT 1 FROM conversation_participants cp WHERE cp.conversation_id = c.id AND cp.user_id = ${allParticipants[1]})
          LIMIT 1`);
        if (existing.rows[0]) {
          const [conv] = await tx.select().from(conversations).where(eq(conversations.id, String(existing.rows[0].id)));
          return conv;
        }
      }
      const [conv] = await tx.insert(conversations).values(conversation).returning();
      await tx.insert(conversationParticipants).values(allParticipants.map(userId => ({ conversationId: conv.id, userId })));
      return conv;
    });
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
  async getMessage(id: string): Promise<Message & { voiceMessage?: any } | undefined> {
    const [msg] = await db.select().from(messages).where(eq(messages.id, id));
    if (!msg) return undefined;
    
    // If it's a voice message, include voice message data
    if (msg.messageType === "voice") {
      const [vm] = await db.select().from(voiceMessages).where(eq(voiceMessages.messageId, id));
      return { ...msg, voiceMessage: vm };
    }
    return msg;
  }

  async getMessages(conversationId: string, limit = 50, cursor?: string): Promise<{ messages: (Message & { sender: User; tips?: Tip[]; reactions?: (Reaction & { user: User })[]; readReceipts?: (MessageReadReceipt & { user: User })[] })[]; nextCursor: string | null }> {
    // Build where conditions
    const whereConditions = [
      eq(messages.conversationId, conversationId),
      or(
        isNull(messages.parentMessageId),
        eq(messages.parentMessageId, "")
      )
    ];
    
    // If cursor provided, get messages older than the cursor timestamp
    if (cursor) {
      whereConditions.push(lt(messages.createdAt, new Date(cursor)));
    }
    
    // Order by DESC to get the most recent messages first, fetch limit + 1 to check for more
    const result = await db
      .select({
        message: messages,
        sender: users,
      })
      .from(messages)
      .innerJoin(users, eq(messages.senderId, users.id))
      .where(and(...whereConditions))
      .orderBy(desc(messages.createdAt))
      .limit(limit + 1);
    
    // Check if there are more messages
    const hasMore = result.length > limit;
    if (hasMore) {
      result.pop(); // Remove the extra item
    }
    
    // Determine next cursor (oldest message's createdAt in this batch)
    const nextCursor = hasMore && result.length > 0 
      ? result[result.length - 1].message.createdAt.toISOString() 
      : null;
    
    // Reverse to get chronological order (oldest first) for display
    result.reverse();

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

    // Get read receipts for these messages (for group chat "seen by")
    const allReadReceipts =
      messageIds.length > 0
        ? await db
            .select({
              receipt: messageReadReceipts,
              user: users,
            })
            .from(messageReadReceipts)
            .innerJoin(users, eq(messageReadReceipts.userId, users.id))
            .where(inArray(messageReadReceipts.messageId, messageIds))
        : [];

    // Get voice messages for voice type messages
    const voiceMessageIds = result
      .filter((r) => r.message.messageType === "voice")
      .map((r) => r.message.id);
    const allVoiceMessages =
      voiceMessageIds.length > 0
        ? await db.select().from(voiceMessages).where(inArray(voiceMessages.messageId, voiceMessageIds))
        : [];

    const messagesWithDetails = result.map((r) => ({
      ...r.message,
      sender: r.sender,
      tips: allTips.filter((t) => t.messageId === r.message.id),
      reactions: allReactions
        .filter((ar) => ar.reaction.messageId === r.message.id)
        .map((ar) => ({ ...ar.reaction, user: ar.user })),
      readReceipts: allReadReceipts
        .filter((rr) => rr.receipt.messageId === r.message.id)
        .map((rr) => ({ ...rr.receipt, user: rr.user })),
      voiceMessage: allVoiceMessages.find((vm) => vm.messageId === r.message.id),
    }));
    
    return { messages: messagesWithDetails, nextCursor };
  }

  async createMessage(message: InsertMessage): Promise<Message> {
    const { authorizeMessageAttachments } = await import("./replit_integrations/object_storage/messageAttachments");
    await authorizeMessageAttachments(message);
    const [msg] = await db.insert(messages).values(message).returning();

    // Update conversation's lastMessageAt
    await db
      .update(conversations)
      .set({ lastMessageAt: new Date() })
      .where(eq(conversations.id, message.conversationId));

    await db.update(conversationParticipants).set({ hiddenAt: null })
      .where(eq(conversationParticipants.conversationId, message.conversationId));
    storageEvents.emit("conversation", message.conversationId);
    return msg;
  }

  async markMessagesAsRead(conversationId: string, userId: string): Promise<number> {
    // Unread state belongs to a participant, not to the shared message row.
    await db.update(conversationParticipants).set({ lastReadAt: new Date() }).where(and(
      eq(conversationParticipants.conversationId, conversationId), eq(conversationParticipants.userId, userId)));
    if (!(await this.getUser(userId))?.readReceiptsEnabled) return 0;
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

  async createTip(tip: InsertTip, message?: InsertMessage): Promise<Tip> {
    if (!tip.txHash || tip.status !== "completed") throw new Error("Verified transaction required");
    const txHash = tip.txHash.toLowerCase();
    return db.transaction(async (tx) => {
      // A transaction-scoped database lock serializes concurrent replay attempts,
      // including requests handled by different server processes.
      await tx.execute(sql`select pg_advisory_xact_lock(hashtextextended(${txHash}, 0))`);
      const [existing] = await tx.select({ id: tips.id }).from(tips)
        .where(sql`lower(${tips.txHash}) = ${txHash}`).limit(1);
      if (existing) throw new Error("Transaction already recorded");
      let messageId: string | undefined;
      if (message) {
        const [createdMessage] = await tx.insert(messages).values(message).returning();
        messageId = createdMessage.id;
        await tx.update(conversations).set({ lastMessageAt: new Date() })
          .where(eq(conversations.id, message.conversationId));
      }
      const [created] = await tx.insert(tips).values({ ...tip, txHash, messageId }).returning();
      return created;
    });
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
    // Check if reaction already exists first (toggle behavior)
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
    
    if (existing) {
      return existing;
    }

    // Insert new reaction
    const [created] = await db
      .insert(reactions)
      .values(reaction)
      .returning();
    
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

  // Delete expired ephemeral messages
  async deleteExpiredEphemeralMessages(): Promise<number> {
    const result = await db
      .delete(messages)
      .where(
        and(
          eq(messages.isEphemeral, true),
          lt(messages.ephemeralExpiresAt, new Date())
        )
      )
      .returning();
    return result.length;
  }

  // User Preferences
  async getUserPreferences(userId: string): Promise<UserPreferences | undefined> {
    const [prefs] = await db.select().from(userPreferences).where(eq(userPreferences.userId, userId));
    return prefs;
  }

  async upsertUserPreferences(prefs: InsertUserPreferences): Promise<UserPreferences> {
    const [result] = await db
      .insert(userPreferences)
      .values({ ...prefs, updatedAt: new Date() })
      .onConflictDoUpdate({
        target: userPreferences.userId,
        set: { ...prefs, updatedAt: new Date() },
      })
      .returning();
    return result;
  }

  // Conversation Preferences
  async getConversationPreferences(conversationId: string, userId: string): Promise<ConversationPreferences | undefined> {
    const [prefs] = await db
      .select()
      .from(conversationPreferences)
      .where(and(eq(conversationPreferences.conversationId, conversationId), eq(conversationPreferences.userId, userId)));
    return prefs;
  }

  async upsertConversationPreferences(prefs: InsertConversationPreferences): Promise<ConversationPreferences> {
    const [result] = await db
      .insert(conversationPreferences)
      .values(prefs)
      .onConflictDoUpdate({
        target: [conversationPreferences.conversationId, conversationPreferences.userId],
        set: prefs,
      })
      .returning();
    return result;
  }

  // Message Read Receipts
  async getMessageReadReceipts(messageId: string): Promise<(MessageReadReceipt & { user: User })[]> {
    const result = await db
      .select({
        receipt: messageReadReceipts,
        user: users,
      })
      .from(messageReadReceipts)
      .innerJoin(users, eq(messageReadReceipts.userId, users.id))
      .where(eq(messageReadReceipts.messageId, messageId));

    return result.map((r) => ({ ...r.receipt, user: r.user }));
  }

  async addMessageReadReceipt(messageId: string, userId: string): Promise<MessageReadReceipt> {
    const [result] = await db
      .insert(messageReadReceipts)
      .values({ messageId, userId })
      .onConflictDoNothing()
      .returning();
    
    if (!result) {
      const [existing] = await db
        .select()
        .from(messageReadReceipts)
        .where(and(eq(messageReadReceipts.messageId, messageId), eq(messageReadReceipts.userId, userId)));
      return existing;
    }
    return result;
  }

  // Voice Messages
  async isProfileImage(objectPath: string): Promise<boolean> {
    const [profile] = await db.select({ id: users.id }).from(users)
      .where(eq(users.profilePicture, objectPath)).limit(1);
    return !!profile;
  }

  async getLegacyObjectConversations(objectPath: string): Promise<string[]> {
    // Only persisted message references grant access to older uploads that
    // predate ACL metadata. An object path alone never grants access.
    const voiceRefs = await db.select({ conversationId: messages.conversationId })
      .from(voiceMessages).innerJoin(messages, eq(messages.id, voiceMessages.messageId))
      .where(and(eq(voiceMessages.audioUrl, objectPath),
        or(isNull(messages.ephemeralExpiresAt), sql`${messages.ephemeralExpiresAt} > NOW()`)));
    const imageRefs = await db.select({ conversationId: messages.conversationId })
      .from(messages).where(and(
        sql`position(${`[img:${objectPath}]`} in ${messages.content}) > 0`,
        or(isNull(messages.ephemeralExpiresAt), sql`${messages.ephemeralExpiresAt} > NOW()`),
      ));
    return Array.from(new Set([...voiceRefs, ...imageRefs].map((row) => row.conversationId)));
  }

  async getVoiceMessage(messageId: string): Promise<VoiceMessage | undefined> {
    const [vm] = await db.select().from(voiceMessages).where(eq(voiceMessages.messageId, messageId));
    return vm;
  }

  async createVoiceMessage(voiceMsg: InsertVoiceMessage): Promise<VoiceMessage> {
    const [created] = await db.insert(voiceMessages).values(voiceMsg).returning();
    return created;
  }

  async updateVoiceMessageTranscription(id: string, transcription: string): Promise<VoiceMessage | undefined> {
    const [updated] = await db
      .update(voiceMessages)
      .set({ transcription, transcriptionStatus: "completed" })
      .where(eq(voiceMessages.id, id))
      .returning();
    return updated;
  }

  async updateVoiceMessageMessageId(id: string, messageId: string): Promise<VoiceMessage | undefined> {
    const [updated] = await db
      .update(voiceMessages)
      .set({ messageId })
      .where(eq(voiceMessages.id, id))
      .returning();
    return updated;
  }

  // Polls
  async getPollMessageByOption(optionId: string): Promise<Message | undefined> {
    const [result] = await db.select({ message: messages })
      .from(pollOptions)
      .innerJoin(polls, eq(pollOptions.pollId, polls.id))
      .innerJoin(messages, eq(polls.messageId, messages.id))
      .where(eq(pollOptions.id, optionId));
    return result?.message;
  }

  async getPoll(messageId: string): Promise<Poll | undefined> {
    const [poll] = await db.select().from(polls).where(eq(polls.messageId, messageId));
    return poll;
  }

  async getPollWithDetails(messageId: string, userId?: string): Promise<any> {
    const poll = await this.getPoll(messageId);
    if (!poll) return undefined;

    const options = await db.select().from(pollOptions).where(eq(pollOptions.pollId, poll.id)).orderBy(asc(pollOptions.sortOrder));
    
    const optionIds = options.map((o) => o.id);
    const votes = optionIds.length > 0 
      ? await db.select().from(pollVotes).where(inArray(pollVotes.optionId, optionIds))
      : [];

    const optionsWithVotes = options.map((opt) => {
      const optVotes = votes.filter((v) => v.optionId === opt.id);
      return {
        ...opt,
        votes: optVotes.length,
        votedByMe: userId ? optVotes.some((v) => v.userId === userId) : false,
      };
    });

    return {
      ...poll,
      options: optionsWithVotes,
      totalVotes: votes.length,
    };
  }

  async createPoll(poll: InsertPoll, optionLabels: string[]): Promise<Poll> {
    const [created] = await db.insert(polls).values(poll).returning();
    
    await db.insert(pollOptions).values(
      optionLabels.map((label, idx) => ({
        pollId: created.id,
        label,
        sortOrder: idx,
      }))
    );

    return created;
  }

  async votePoll(optionId: string, oderId: string): Promise<PollVote> {
    const [vote] = await db
      .insert(pollVotes)
      .values({ optionId, userId: oderId })
      .onConflictDoNothing()
      .returning();
    
    if (!vote) {
      const [existing] = await db
        .select()
        .from(pollVotes)
        .where(and(eq(pollVotes.optionId, optionId), eq(pollVotes.userId, oderId)));
      return existing;
    }
    return vote;
  }

  async removeVote(optionId: string, userId: string): Promise<void> {
    await db
      .delete(pollVotes)
      .where(and(eq(pollVotes.optionId, optionId), eq(pollVotes.userId, userId)));
  }

  // Scheduled Messages
  async getScheduledMessages(userId: string): Promise<ScheduledMessage[]> {
    return db
      .select()
      .from(scheduledMessages)
      .where(and(eq(scheduledMessages.senderId, userId), eq(scheduledMessages.status, "pending")))
      .orderBy(asc(scheduledMessages.sendAt));
  }

  async getPendingScheduledMessages(): Promise<ScheduledMessage[]> {
    return db
      .select()
      .from(scheduledMessages)
      .where(
        and(
          eq(scheduledMessages.status, "pending"),
          lt(scheduledMessages.sendAt, new Date())
        )
      );
  }

  async createScheduledMessage(msg: InsertScheduledMessage): Promise<ScheduledMessage> {
    const [created] = await db.insert(scheduledMessages).values(msg).returning();
    return created;
  }

  async updateScheduledMessageStatus(id: string, status: string): Promise<ScheduledMessage | undefined> {
    const [updated] = await db
      .update(scheduledMessages)
      .set({ status })
      .where(eq(scheduledMessages.id, id))
      .returning();
    return updated;
  }

  async deleteScheduledMessage(id: string): Promise<void> {
    await db.delete(scheduledMessages).where(eq(scheduledMessages.id, id));
  }

  // Suggested Buddies - based on mutual friends, active chatters, and overlap
  // Default featured users to always show when no other suggestions available
  private static readonly DEFAULT_SUGGESTED_USERNAMES = ["ryancsmith2222", "Kingpickle", "Waabam"];

  async getSuggestedBuddies(userId: string, limit = 10): Promise<User[]> {
    // Get user's existing friends
    const existingFriends = await db
      .select({ friendId: friends.friendId })
      .from(friends)
      .where(eq(friends.userId, userId));
    
    const existingFriendIds = existingFriends.map((f) => f.friendId);
    existingFriendIds.push(userId); // Exclude self

    // Find mutual friends (friends of friends)
    let mutualFriendsSuggestions: any = { rows: [] };
    try {
      mutualFriendsSuggestions = await db.execute(sql`
        SELECT DISTINCT u.*, COUNT(*) as mutual_count
        FROM users u
        JOIN friends f1 ON u.id = f1.user_id
        JOIN friends f2 ON f1.friend_id = f2.friend_id
        WHERE f2.user_id = ${userId}
        AND f1.status = 'accepted'
        AND f2.status = 'accepted'
        AND u.id != ${userId}
        AND u.id NOT IN (${sql.join(existingFriendIds, sql`, `)})
        AND u.is_profile_complete = true
        GROUP BY u.id
        ORDER BY mutual_count DESC
        LIMIT ${limit}
      `);
    } catch (e) {
      // If query fails (e.g., no friends yet), continue with empty results
    }

    if (mutualFriendsSuggestions.rows.length >= limit) {
      return mutualFriendsSuggestions.rows as User[];
    }

    // If not enough mutual friends, get active users
    const remaining = limit - mutualFriendsSuggestions.rows.length;
    const activeUsers = await db
      .select()
      .from(users)
      .where(
        and(
          eq(users.isProfileComplete, true),
          ne(users.id, userId),
          existingFriendIds.length > 0 ? sql`${users.id} NOT IN (${sql.join(existingFriendIds, sql`, `)})` : sql`true`
        )
      )
      .orderBy(desc(users.createdAt))
      .limit(remaining);

    const existingIds = new Set((mutualFriendsSuggestions.rows as User[]).map((u) => u.id));
    const uniqueActiveUsers = activeUsers.filter((u) => !existingIds.has(u.id));

    let results = [...(mutualFriendsSuggestions.rows as User[]), ...uniqueActiveUsers];

    // If still no suggestions, add the default featured users
    if (results.length === 0) {
      const defaultUsers = await db
        .select()
        .from(users)
        .where(
          and(
            inArray(users.username, DatabaseStorage.DEFAULT_SUGGESTED_USERNAMES),
            ne(users.id, userId)
          )
        );
      
      // Filter out any that are already friends
      const filteredDefaults = defaultUsers.filter((u) => !existingFriendIds.includes(u.id));
      results = filteredDefaults;
    }

    return results;
  }

  // Unread Counts - count messages per conversation not sent by user and not read
  async getUnreadCounts(userId: string): Promise<{ conversationId: string; unreadCount: number }[]> {
    const result = await db
      .select({
        conversationId: messages.conversationId,
        unreadCount: count(messages.id),
      })
      .from(messages)
      .innerJoin(
        conversationParticipants,
        and(
          eq(messages.conversationId, conversationParticipants.conversationId),
          eq(conversationParticipants.userId, userId)
        )
      )
      .where(
        and(
          ne(messages.senderId, userId),
          or(isNull(conversationParticipants.lastReadAt), sql`${messages.createdAt} > ${conversationParticipants.lastReadAt}`)
        )
      )
      .groupBy(messages.conversationId);

    return result.map((r) => ({
      conversationId: r.conversationId,
      unreadCount: Number(r.unreadCount),
    }));
  }

  // User Directory - list all users alphabetically with pagination
  async listAllUsers(options: { search?: string; limit?: number; cursor?: string; excludeUserId?: string }): Promise<{ users: User[]; nextCursor?: string }> {
    const { search, limit = 50, cursor, excludeUserId } = options;

    const conditions = [];
    
    // Exclude the current user if provided
    if (excludeUserId) {
      conditions.push(ne(users.id, excludeUserId));
    }

    // Search filter
    if (search && search.length >= 1) {
      conditions.push(ilike(users.username, `%${search}%`));
    }

    // Cursor-based pagination (keyset on username)
    if (cursor) {
      conditions.push(sql`${users.username} > ${cursor}`);
    }

    const whereClause = conditions.length > 0 ? and(...conditions) : undefined;

    const userList = await db
      .select()
      .from(users)
      .where(whereClause)
      .orderBy(asc(users.username))
      .limit(limit + 1); // Fetch one extra to check if there's more

    const hasMore = userList.length > limit;
    const resultUsers = hasMore ? userList.slice(0, limit) : userList;
    const nextCursor = hasMore ? resultUsers[resultUsers.length - 1].username : undefined;

    return { users: resultUsers, nextCursor: nextCursor || undefined };
  }

  // Token-Gated Chats
  async createTokenGatedConversation(params: {
    name: string;
    createdBy: string;
    inviteCode: string;
    contractAddress: string;
    tokenStandard: string;
    tokenId?: string;
    minBalance: string;
    tokenName?: string;
    tokenSymbol?: string;
  }): Promise<Conversation> {
    const [conversation] = await db
      .insert(conversations)
      .values({
        name: params.name,
        createdBy: params.createdBy,
        isGroup: true,
        isTokenGated: true,
        inviteCode: params.inviteCode,
      })
      .returning();

    // Add the token gate configuration
    await db.insert(conversationTokenGates).values({
      conversationId: conversation.id,
      contractAddress: params.contractAddress,
      tokenStandard: params.tokenStandard,
      tokenId: params.tokenId,
      minBalance: params.minBalance,
      tokenName: params.tokenName,
      tokenSymbol: params.tokenSymbol,
    });

    // Add creator as first participant
    await db.insert(conversationParticipants).values({
      conversationId: conversation.id,
      userId: params.createdBy,
      lastTokenValidatedAt: new Date(),
    });

    return conversation;
  }

  async getConversationByInviteCode(inviteCode: string): Promise<Conversation | undefined> {
    const [conversation] = await db
      .select()
      .from(conversations)
      .where(eq(conversations.inviteCode, inviteCode));
    return conversation;
  }

  async getTokenGate(conversationId: string): Promise<ConversationTokenGate | undefined> {
    const [gate] = await db
      .select()
      .from(conversationTokenGates)
      .where(eq(conversationTokenGates.conversationId, conversationId));
    return gate;
  }

  async getTokenGatedConversations(userId: string): Promise<any[]> {
    const userConversations = await db
      .select({
        conversation: conversations,
        tokenGate: conversationTokenGates,
      })
      .from(conversations)
      .innerJoin(
        conversationParticipants,
        eq(conversations.id, conversationParticipants.conversationId)
      )
      .leftJoin(
        conversationTokenGates,
        eq(conversations.id, conversationTokenGates.conversationId)
      )
      .where(
        and(
          eq(conversationParticipants.userId, userId),
          eq(conversations.isTokenGated, true)
        )
      );

    return userConversations.map((c) => ({
      ...c.conversation,
      tokenGate: c.tokenGate,
    }));
  }

  async getAllTokenGatedConversations(): Promise<Conversation[]> {
    return db
      .select()
      .from(conversations)
      .where(eq(conversations.isTokenGated, true));
  }

  async getConversationParticipants(conversationId: string): Promise<ConversationParticipant[]> {
    return db
      .select()
      .from(conversationParticipants)
      .where(eq(conversationParticipants.conversationId, conversationId));
  }

  async addConversationParticipant(conversationId: string, usrId: string): Promise<void> {
    await db.insert(conversationParticipants).values({
      conversationId,
      userId: usrId,
      lastTokenValidatedAt: new Date(),
    });
  }

  async removeConversationParticipant(conversationId: string, usrId: string): Promise<void> {
    await db
      .delete(conversationParticipants)
      .where(
        and(
          eq(conversationParticipants.conversationId, conversationId),
          eq(conversationParticipants.userId, usrId)
        )
      );
  }

  async updateParticipantValidation(conversationId: string, usrId: string): Promise<void> {
    await db
      .update(conversationParticipants)
      .set({ lastTokenValidatedAt: new Date() })
      .where(
        and(
          eq(conversationParticipants.conversationId, conversationId),
          eq(conversationParticipants.userId, usrId)
        )
      );
  }

  // Pinned Messages
  async pinMessage(conversationId: string, messageId: string): Promise<Conversation> {
    const [conv] = await db
      .update(conversations)
      .set({ pinnedMessageId: messageId })
      .where(eq(conversations.id, conversationId))
      .returning();
    return conv;
  }

  async unpinMessage(conversationId: string): Promise<Conversation> {
    const [conv] = await db
      .update(conversations)
      .set({ pinnedMessageId: null })
      .where(eq(conversations.id, conversationId))
      .returning();
    return conv;
  }

  async getPinnedMessage(conversationId: string): Promise<(Message & { sender: User }) | undefined> {
    const [conv] = await db.select().from(conversations).where(eq(conversations.id, conversationId));
    if (!conv?.pinnedMessageId) return undefined;

    const [message] = await db
      .select()
      .from(messages)
      .where(eq(messages.id, conv.pinnedMessageId));
    
    if (!message) return undefined;

    const [sender] = await db.select().from(users).where(eq(users.id, message.senderId));
    return { ...message, sender };
  }

  // Message Threading
  async getThreadReplies(parentMessageId: string): Promise<(Message & { sender: User })[]> {
    const replies = await db
      .select()
      .from(messages)
      .where(eq(messages.parentMessageId, parentMessageId))
      .orderBy(asc(messages.createdAt));

    const senderIds = [...new Set(replies.map(r => r.senderId))];
    const senders = senderIds.length > 0
      ? await db.select().from(users).where(inArray(users.id, senderIds))
      : [];
    const senderMap = new Map(senders.map(s => [s.id, s]));

    return replies.map(r => ({
      ...r,
      sender: senderMap.get(r.senderId)!,
    }));
  }

  async incrementReplyCount(messageId: string): Promise<void> {
    await db
      .update(messages)
      .set({ replyCount: sql`${messages.replyCount} + 1` })
      .where(eq(messages.id, messageId));
  }
}

export const storage = new DatabaseStorage();
