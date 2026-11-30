import React from "react";

export const me: any = { id: "demo-me", username: "ApeBuilder", walletAddress: "0x8a12…4b90", status: "online", isProfileComplete: true, readReceiptsEnabled: true };
export const other: any = { id: "demo-sam", username: "Sam · Rolodex", status: "online", profilePicture: null };
export const teammates: any[] = [other, { id: "demo-maya", username: "Maya", status: "online" }, { id: "demo-kai", username: "Kai", status: "away" }, { id: "demo-ellie", username: "Ellie", status: "offline" }];
export const conversation: any = { id: "demo-dm", isGroup: false, name: null, createdAt: new Date().toISOString(), participants: [me, other].map(user => ({ userId: user.id, user })), unreadCount: 2 };
export const group: any = { id: "demo-group", name: "ApeChain Builders", isGroup: true, participants: [me, ...teammates].map(user => ({ userId: user.id, user })), unreadCount: 4 };
export const messages: any[] = [
  { id: "m1", senderId: other.id, sender: other, content: "Hey! Great connecting through Rolodex. What are you building on ApeChain?", createdAt: "2026-11-29T14:28:00Z", messageType: "text", reactions: [], tips: [], readReceipts: [] },
  { id: "m2", senderId: me.id, sender: me, content: "A better way for everyone in the ecosystem to stay connected. Would love your thoughts.", createdAt: "2026-11-29T14:29:00Z", messageType: "text", reactions: [], tips: [], readReceipts: [] },
  { id: "m3", senderId: other.id, sender: other, content: "Love it. Let's bring the builders together. I'll share the community notes here.", createdAt: "2026-11-29T14:30:00Z", messageType: "text", reactions: [], tips: [], readReceipts: [] },
].map(message => ({ ...message, conversationId: conversation.id }));

export function useAuth(): any { return { user: me, isAuthenticated: true, isLoading: false, hasSession: true, loginPending: false, isConnected: true, logout: () => {} }; }
export function useTheme(): any { return { theme: "light", setTheme: () => {}, toggleTheme: () => {} }; }
export function useLocation(): any { return ["/messenger", () => {}]; }
export function useToast(): any { return { toast: () => {} }; }
export function useWebSocket(): any { return { isConnected: true, on: () => () => {}, send: () => {}, sendMessage: () => {}, sendTyping: () => {}, typingUsers: [] }; }
export function initializeAudioOnUserInteraction() {}
export function usePrivateMedia(src: string) { return { url: src, error: false }; }
export function useQuery<T>(options: any): any {
  const path = options.queryKey.join("/");
  let data: any = [];
  if (path.includes("pending") || path.includes("suggested") || path.includes("pinned") || path.includes("replies") || path.includes("scheduled")) data = [];
  else if (path.includes("friends")) data = { friends: teammates.map(friend => ({ id: friend.id, friend, status: "accepted" })), categories: [] };
  else if (path.includes("preferences")) data = { soundEnabled: false, theme: "default" };
  else if (path.includes("conversations")) data = [conversation, group];
  return { data, isLoading: false, isError: false, refetch: async () => {} };
}
export function useInfiniteQuery<T>(_options: any): any {
  return { data: { pages: [{ messages, nextCursor: null }], pageParams: [null] }, isLoading: false, hasNextPage: false, isFetchingNextPage: false, fetchNextPage: async () => {} };
}
export function useMutation(options: any): any { return { mutate: () => options.onSuccess?.(), mutateAsync: async () => { options.onSuccess?.(); return conversation; }, isPending: false }; }
export const queryClient: any = { invalidateQueries: () => {}, getQueryData: () => undefined, setQueryData: () => {}, cancelQueries: async () => {} };
export const getQueryFn = (_: any) => async () => [];
export const apiRequest = async () => ({ json: async () => conversation, ok: true });

export const THEME_STYLES: any = { default: { bg: "#ffffff", msgBg: "#f3f4f6", text: "#111827", myMsgBg: "#1D3FE7", myMsgText: "#fff" } };
export const data = {};
export type Feel = any;
export const ProfileModal = () => null;
export const UserSearchModal = () => null;
export const UserDirectoryModal = () => null;
export const TipModal = () => null;
export const GroupChatModal = () => null;
export const TokenGatedChatModal = () => null;
export const ThemeSettingsModal = () => null;
export const ThemeToggle = () => <button aria-label="Theme" style={{ padding: 4 }}>☀</button>;
export const FeelsPicker = () => null;
export const VoiceRecorder = () => null;
export const Picker = () => null;
export function PrivateImage({ src, alt, ...props }: any) { return <img src={src} alt={alt || ""} {...props} />; }
export function PrivateAudio(props: any) { return <audio {...props} />; }
