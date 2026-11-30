import { WebSocket } from "ws";
import { getSession, type AuthSession } from "./auth";
import { partnerSessionAllowed } from "./partnerPolicy";
import { storage } from "./storage";
import { toPublicUser } from "../shared/userProfile";

// Apply the same public-user boundary to nested participants, senders, friend
// rows, receipts, and event payloads. Auth/account responses opt out explicitly.
export function publicGraph(value: any): any {
  if (Array.isArray(value)) return value.map(publicGraph);
  if (!value || typeof value !== "object" || value instanceof Date || Buffer.isBuffer(value)) return value;
  if (typeof value.id === "string" && typeof value.walletAddress === "string") return toPublicUser(value);
  const fields = Object.entries(value).filter(([key]) => !(
    typeof value.conversationId === "string" && typeof value.userId === "string" &&
    ["hiddenAt", "lastReadAt", "lastTokenValidatedAt"].includes(key)
  ));
  return Object.fromEntries(fields.map(([key, item]) => [key, publicGraph(item)]));
}

type Connection = { ws: WebSocket; session: AuthSession; token: string };
export class PartnerRealtime {
  private rooms = new Map<string, Set<Connection>>();
  add(ws: WebSocket, session: AuthSession, token: string) {
    const connections = this.rooms.get(session.userId) || new Set<Connection>();
    if (connections.size >= 10) { ws.close(1008, "Connection limit"); return false; }
    connections.add({ ws, session, token });
    this.rooms.set(session.userId, connections);
    return true;
  }
  remove(ws: WebSocket) {
    for (const [id, room] of this.rooms) {
      for (const connection of room) if (connection.ws === ws) room.delete(connection);
      if (!room.size) this.rooms.delete(id);
    }
  }
  has(userId: string) { return !!this.rooms.get(userId)?.size; }
  private async allowed(connection: Connection) {
    try {
      if (getSession(connection.token) === connection.session && await partnerSessionAllowed(connection.session)) return true;
    } catch { /* A policy outage must fail closed. */ }
    connection.ws.close(1008, "Session or partner access revoked");
    return false;
  }
  // Compatibility facade: existing handlers now fan out to every device and
  // check expiry, logout and partner grants before delivering private data.
  get(userId: string) {
    if (!this.has(userId)) return;
    return { ws: { readyState: WebSocket.OPEN, send: (payload: string) => {
      let sanitized: string;
      try { sanitized = JSON.stringify(publicGraph(JSON.parse(payload))); } catch { return; }
      for (const connection of this.rooms.get(userId) || []) {
        void this.allowed(connection).then(async allowed => {
          const event = JSON.parse(sanitized);
          const conversationId = event.data?.conversationId || event.data?.conversation?.id;
          const removal = event.type === "membership_revoked" ||
            (event.type === "conversation_removed" && event.data?.userId === userId);
          if (allowed && conversationId && !removal) {
            const conversation = await storage.getConversationWithDetails(conversationId);
            if (!conversation?.participants?.some((participant: { userId: string }) => participant.userId === userId)) return;
          }
          if (allowed && connection.ws.readyState === WebSocket.OPEN) connection.ws.send(sanitized);
        }).catch(() => connection.ws.close(1011, "Access check failed"));
      }
    } } };
  }
  forEach(callback: (client: NonNullable<ReturnType<PartnerRealtime["get"]>>) => void) {
    for (const id of this.rooms.keys()) { const client = this.get(id); if (client) callback(client); }
  }
  send(userId: string, type: string, data: unknown) {
    this.get(userId)?.ws.send(JSON.stringify({ type, data }));
  }
  recheck(partnerId?: string) {
    for (const room of this.rooms.values()) for (const connection of room) {
      if (!partnerId || connection.session.partnerId === partnerId) void this.allowed(connection);
    }
  }
  revokePartner(partnerId: string) {
    // Close immediately, including already-authenticated idle sockets. Eligible
    // clients reconnect and resynchronize after any policy change.
    for (const room of this.rooms.values()) for (const connection of room) {
      if (connection.session.partnerId === partnerId) connection.ws.close(1008, "Partner policy changed");
    }
  }
}
