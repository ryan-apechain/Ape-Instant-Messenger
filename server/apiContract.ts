import type { Express } from "express";
import path from "node:path";

const string = { type: "string" };
const nullableString = { type: ["string", "null"] };
const bool = { type: "boolean" };
const integer = { type: "integer" };
const date = { type: "string", format: "date-time" };
const ref = (name: string) => ({ $ref: `#/components/schemas/${name}` });
const array = (items: object) => ({ type: "array", items });
const object = (properties: Record<string, object>, required = Object.keys(properties), additionalProperties = true) =>
  ({ type: "object", properties, required, additionalProperties });
const user = { id: string, username: nullableString, profilePicture: nullableString, status: { enum: ["online", "away", "busy", "offline"] } };
const profile = {
  username: string, email: nullableString, profilePicture: nullableString, xUsername: nullableString,
  telegramUsername: nullableString, awayMessage: nullableString, status: user.status,
  nftPfpContract: nullableString, nftPfpTokenId: nullableString, readReceiptsEnabled: bool,
};
const schemas: Record<string, object> = {
  PublicUser: object(user, undefined, false),
  Account: object({ ...user, ...profile, walletAddress: string, isProfileComplete: bool, linkedWallets: { type: ["array", "null"], items: string }, createdAt: date }),
  ProfileUpdate: object(profile, [], false),
  Error: object({ error: object({ code: string, message: string }) }),
  Success: object({ success: bool }),
  AuthChallenge: object({ walletAddress: { type: "string", pattern: "^0x[a-fA-F0-9]{40}$" } }),
  Challenge: object({ challenge: string, chainId: { const: 33139 } }),
  AuthVerify: object({ walletAddress: string, signature: string, chainId: { const: 33139 } }, ["walletAddress", "signature"]),
  Session: object({ user: ref("Account"), sessionToken: string, expiresAt: { type: "number" } }),
  Formatting: object({ bold: bool, italic: bool, underline: bool, color: string, fontSize: string }, []),
  Participant: object({ userId: string, conversationId: string, joinedAt: date, user: ref("PublicUser") }),
  Message: object({ id: string, conversationId: string, senderId: string, content: string, sender: ref("PublicUser"), messageType: string, createdAt: date, formatting: { anyOf: [ref("Formatting"), { type: "null" }] }, parentMessageId: nullableString, replyCount: integer, isEphemeral: bool }, ["id", "conversationId", "senderId", "content", "createdAt"]),
  Conversation: object({ id: string, name: nullableString, isGroup: bool, participants: array(ref("Participant")), createdAt: date, lastMessageAt: date, lastMessage: ref("Message"), unreadCount: integer, isTokenGated: bool, inviteCode: nullableString }, ["id", "name", "isGroup", "participants", "createdAt", "lastMessageAt"]),
  CreateConversation: object({ participantIds: { type: "array", items: string, minItems: 1, maxItems: 100, uniqueItems: true }, isGroup: bool, name: string }, ["participantIds"], false),
  SendMessage: object({ content: { type: "string", minLength: 1, maxLength: 10000 }, formatting: ref("Formatting"), messageType: string, parentMessageId: string, isEphemeral: bool, ephemeralDurationMs: integer }, ["content"]),
  MessagePage: object({ messages: array(ref("Message")), nextCursor: nullableString }),
  Category: object({ id: string, userId: string, name: string, sortOrder: integer }),
  CategoryInput: object({ name: { type: "string", minLength: 1, maxLength: 50 }, sortOrder: integer }, ["name"], false),
  Friend: object({ id: string, userId: string, friendId: string, categoryId: nullableString, status: string, createdAt: date, friend: ref("PublicUser") }, ["id", "userId", "friendId", "categoryId", "status"]),
  PendingFriend: object({ id: string, userId: string, friendId: string, requester: ref("PublicUser"), status: string }),
  Friends: object({ friends: array(ref("Friend")), categories: array(ref("Category")) }),
  Poll: object({ id: string, question: string, allowMultiple: bool, creatorId: string, totalVotes: integer, options: array(object({ id: string, label: string, votes: integer, votedByMe: bool })) }),
  PollInput: object({ conversationId: string, question: string, options: array(string), allowMultiple: bool }, ["conversationId", "question", "options"]),
  Vote: object({ id: string, optionId: string, userId: string, createdAt: date }),
  Preferences: object({ userId: string, theme: nullableString, bubbleColor: nullableString, notificationSound: nullableString, soundEnabled: bool }, []),
  ConversationPreferences: object({ conversationId: string, userId: string, customBubbleColor: nullableString, customTheme: nullableString, notificationSound: nullableString, muted: bool }, []),
  Scheduled: object({ id: string, conversationId: string, senderId: string, content: string, sendAt: date, status: string, formatting: ref("Formatting"), createdAt: date }, ["id", "conversationId", "senderId", "content", "sendAt", "status", "createdAt"]),
  ScheduledInput: object({ conversationId: string, content: string, sendAt: date, formatting: ref("Formatting") }, ["conversationId", "content", "sendAt"]),
  UploadInput: object({ name: string, size: { type: "integer", minimum: 1, maximum: 10485760 }, contentType: string }),
  Upload: object({ uploadURL: string, objectPath: string, metadata: ref("UploadInput") }),
  VoiceInput: object({ conversationId: string, audioUrl: string, duration: integer, waveform: array({ type: "number" }) }, ["conversationId", "audioUrl", "duration"]),
  TokenGateInput: object({ name: string, contractAddress: string, tokenStandard: { enum: ["erc20", "erc721", "erc1155"] }, tokenId: string, minBalance: string }, ["name", "contractAddress", "tokenStandard"]),
  Invite: object({ id: string, name: nullableString, inviteCode: string, memberCount: integer, tokenGate: object({ contractAddress: string, tokenStandard: string, minBalance: string, tokenName: nullableString, tokenSymbol: nullableString }, ["contractAddress", "tokenStandard", "minBalance"]) }),
  NFT: object({ contractAddress: string, tokenId: string, name: string, image: string, collection: string }),
  GIF: object({ id: string, url: string, preview: string }),
  Feel: object({ tokenId: integer, contractAddress: string, collectionName: string, name: string, description: string, imageUrl: string, animationUrl: string, balance: integer }, ["tokenId", "contractAddress", "collectionName", "name", "imageUrl", "balance"]),
  TipInput: object({ recipientId: string, conversationId: string, tokenType: { const: "native" }, amount: string, txHash: string }, ["recipientId", "tokenType", "amount", "txHash"], false),
  Tip: object({ id: string, senderId: string, recipientId: string, tokenType: string, amount: nullableString, txHash: nullableString, status: string, createdAt: date }),
};
type Endpoint = [method: string, path: string, response: object, body?: object, isPublic?: boolean];
const endpoints: Endpoint[] = [
  ["post", "/auth/challenge", ref("Challenge"), ref("AuthChallenge"), true],
  ["post", "/auth/verify", ref("Session"), ref("AuthVerify"), true],
  ["post", "/auth/logout", ref("Success")],
  ["get", "/users/me", ref("Account")], ["patch", "/users/{id}", ref("Account"), ref("ProfileUpdate")],
  ["get", "/users/search", array(ref("PublicUser"))], ["get", "/users/suggested", array(ref("PublicUser"))],
  ["get", "/users/by-wallet/{address}", ref("PublicUser")], ["get", "/users/me/nfts", array(ref("NFT"))],
  ["get", "/conversations", array(ref("Conversation"))], ["post", "/conversations", ref("Conversation"), ref("CreateConversation")],
  ["get", "/conversations/{id}", ref("Conversation")], ["patch", "/conversations/{id}", ref("Conversation"), object({ name: string })],
  ["delete", "/conversations/{id}", object({ success: bool, action: { enum: ["hidden", "left"] } })],
  ["post", "/conversations/{id}/leave", object({ success: bool, action: { enum: ["hidden", "left"] } })],
  ["post", "/conversations/{id}/read", object({ marked: integer })],
  ["post", "/conversations/token-gated", ref("Conversation"), ref("TokenGateInput")],
  ["get", "/conversations/{id}/preferences", ref("ConversationPreferences")],
  ["patch", "/conversations/{id}/preferences", ref("ConversationPreferences"), ref("ConversationPreferences")],
  ["get", "/conversations/{id}/messages", ref("MessagePage")],
  ["post", "/conversations/{id}/messages", ref("Message"), ref("SendMessage")],
  ["get", "/friends", ref("Friends")], ["post", "/friends", ref("Friend"), object({ friendId: string })],
  ["get", "/friends/pending", array(ref("PendingFriend"))], ["post", "/friends/{id}/accept", ref("Friend")],
  ["delete", "/friends/{id}", ref("Success")], ["patch", "/friends/{id}/category", ref("Friend"), object({ categoryId: nullableString })],
  ["get", "/friend-categories", array(ref("Category"))], ["post", "/friend-categories", ref("Category"), ref("CategoryInput")],
  ["patch", "/friend-categories/{id}", ref("Category"), object({ name: string, sortOrder: integer }, [], false)], ["delete", "/friend-categories/{id}", ref("Success")],
  ["get", "/invite/{code}", ref("Invite"), undefined, true], ["post", "/invite/{code}/join", ref("Conversation")],
  ["post", "/polls", object({ message: ref("Message"), poll: ref("Poll") }), ref("PollInput")], ["post", "/polls/{id}/vote", ref("Vote")], ["delete", "/polls/{id}/vote", ref("Success")],
  ["get", "/messages/{id}/poll", ref("Poll")],
  ["get", "/scheduled", array(ref("Scheduled"))], ["post", "/scheduled", ref("Scheduled"), ref("ScheduledInput")], ["delete", "/scheduled/{id}", ref("Success")],
  ["post", "/uploads/request-url", ref("Upload"), ref("UploadInput")],
  ["post", "/voice-messages/request-url", object({ uploadURL: string, objectPath: string, conversationId: string, duration: integer }), object({ conversationId: string, duration: integer, size: integer, contentType: string }, ["conversationId", "size", "contentType"])],
  ["post", "/voice-messages", ref("Message"), ref("VoiceInput")],
  ["get", "/gifs/search", array(ref("GIF"))], ["get", "/feels", object({ owned: array(ref("Feel")), available: array(ref("Feel")), contractAddress: string })],
  ["post", "/tips", ref("Tip"), ref("TipInput")],
  ["get", "/preferences", ref("Preferences")], ["patch", "/preferences", ref("Preferences"), ref("Preferences")],
];
const paths: Record<string, Record<string, unknown>> = {};
for (const [method, path, response, body, isPublic] of endpoints) {
  const parameters: object[] = [...path.matchAll(/\{(\w+)\}/g)].map(match => ({ name: match[1], in: "path", required: true, schema: string }));
  if (path.endsWith("/search")) parameters.push({ name: "q", in: "query", schema: string });
  if (path.endsWith("/messages") && method === "get") {
    parameters.push({ name: "cursor", in: "query", schema: date }, { name: "limit", in: "query", schema: { type: "integer", minimum: 1, maximum: 100 } });
  }
  (paths[path] ||= {})[method] = {
    operationId: `${method}_${path.replace(/[^a-zA-Z0-9]+/g, "_")}`,
    security: isPublic ? [] : [{ SessionToken: [] }], parameters,
    ...(body ? { requestBody: { required: true, content: { "application/json": { schema: body } } } } : {}),
    responses: {
      [method === "post" && path === "/friend-categories" ? "201" : "200"]: { description: "Success", content: { "application/json": { schema: response } } },
      default: { description: "Request failed", content: { "application/json": { schema: ref("Error") } } },
    },
  };
}
export const openApiV1 = {
  openapi: "3.1.0",
  info: { title: "Ape IM Partner API", version: "1.0.0", description: "Dates are ISO 8601 strings. PublicUser intentionally omits private account fields. CORS is not authorization. See partner integration guide for /ws and server-only partner management." },
  servers: [{ url: "/api/v1" }],
  security: [{ SessionToken: [] }],
  components: { schemas, securitySchemes: { SessionToken: { type: "apiKey", in: "header", name: "X-Session-Token" } } },
  paths,
};

export function registerApiContract(app: Express) {
  app.get("/api/contracts/v1/openapi.json", (_req, res) => res.json(openApiV1));
  app.get("/api/contracts/v1/guide", (_req, res) => {
    res.type("text/plain").sendFile(path.resolve("docs/partner-integration.md"));
  });
  // Version 1 is additive. Existing /api responses retain their legacy error
  // shape; only opt-in /api/v1 consumers receive the stable nested error schema.
  app.use((req, res, next) => {
    if (!/^\/api\/v1(?:\/|$)/.test(req.url)) return next();
    req.url = req.url.replace(/^\/api\/v1/, "/api");
    const json = res.json.bind(res);
    const send = res.send.bind(res);
    let encodingJson = false;
    res.json = ((body: any) => {
      if (res.statusCode >= 400) body = {
        error: {
          code: body?.error?.code || body?.code || `HTTP_${res.statusCode}`,
          message: res.statusCode >= 500 ? "Internal server error" : body?.error?.message ||
            (typeof body?.error === "string" ? body.error : body?.message) || "Request rejected",
        },
      };
      encodingJson = true;
      try { return json(body); } finally { encodingJson = false; }
    }) as typeof res.json;
    res.send = ((body: any) => {
      if (res.statusCode >= 400 && !encodingJson) return res.json({});
      return send(body);
    }) as typeof res.send;
    next();
  });
}
