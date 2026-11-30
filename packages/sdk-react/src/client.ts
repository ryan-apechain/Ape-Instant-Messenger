import type { Account, ApeIMEvent, ConnectionState, Conversation, EventData, FriendCategory, FriendList, Message, MessageFormatting, PendingFriend, Poll, ProfileUpdate, Session, Upload, User } from './types';

export class ApeIMError extends Error {
  constructor(public status: number, public code: string, message: string, public retryAfter?: number) { super(message); this.name = 'ApeIMError'; }
}
export interface ClientOptions {
  apiUrl: string;
  partnerId?: string;
  fetch?: typeof fetch;
  webSocketFactory?: (url: string) => WebSocket;
}
export interface WalletAdapter {
  getAddress(): string | Promise<string>;
  signMessage(message: string): Promise<string>;
  getChainId?(): number | Promise<number>;
}

/** One client per account/provider. Credentials are instance-scoped and memory-only. */
export class ApeIMClient {
  readonly apiUrl: string;
  readonly partnerId?: string;
  private transport: typeof fetch;
  private socketFactory: (url: string) => WebSocket;
  private session: Session | null = null;
  private sessionListeners = new Set<(session: Session | null) => void>();
  private listeners = new Set<(event: ApeIMEvent) => void>();
  private ws?: WebSocket;
  private reconnectTimer?: ReturnType<typeof setTimeout>;
  private expiryTimer?: ReturnType<typeof setTimeout>;
  private attempt = 0;
  private epoch = 0;
  private disposed = false;
  private state: ConnectionState = 'disconnected';
  constructor(options: ClientOptions) {
    const base = typeof location === 'undefined' ? undefined : location.href;
    const url = new URL(options.apiUrl, base);
    if (!['https:', 'http:'].includes(url.protocol) || url.username || url.password || url.search || url.hash) throw new Error('An HTTP(S) API base URL without credentials, query, or fragment is required');
    this.apiUrl = url.href.replace(/\/$/, '');
    this.partnerId = options.partnerId;
    this.transport = options.fetch || globalThis.fetch.bind(globalThis);
    this.socketFactory = options.webSocketFactory || (url => new WebSocket(url));
  }
  getSessionToken = () => this.getSession()?.sessionToken || null;
  getSession = (): Session | null => {
    if (this.session && this.session.expiresAt <= Date.now()) this.clearSession('expired');
    return this.session;
  };
  getConnectionState = () => this.state;
  subscribeSession = (listener: (session: Session | null) => void) => {
    this.sessionListeners.add(listener);
    return () => { this.sessionListeners.delete(listener); };
  };
  subscribe = (listener: (event: ApeIMEvent) => void) => {
    this.listeners.add(listener);
    return () => { this.listeners.delete(listener); };
  };
  on<K extends keyof EventData>(type: K, listener: (data: EventData[K]) => void) {
    return this.subscribe(event => { if (event.type === type) listener(event.data as EventData[K]); });
  }
  private emit(event: ApeIMEvent) {
    for (const listener of this.listeners) {
      try { listener(event); } catch { /* A consumer callback must not interrupt other subscribers. */ }
    }
  }
  private setState(state: ConnectionState) { this.state = state; this.emit({ type: 'connection', data: { state } }); }
  private headers(authenticated: boolean) {
    return {
      ...(this.partnerId ? { 'X-Partner-Id': this.partnerId } : {}),
      ...(authenticated && this.getSessionToken() ? { 'X-Session-Token': this.getSessionToken()! } : {}),
    };
  }
  async request<T>(path: string, init: RequestInit = {}, authenticated = true): Promise<T> {
    if (!path.startsWith('/api/') || path.includes('..') || path.includes('?') && path.split('?')[0].includes('//')) throw new Error('An API-relative path is required');
    const token = this.getSessionToken();
    if (authenticated && !token) throw new ApeIMError(401, 'AUTH_REQUIRED', 'Connect a wallet first');
    const url = `${this.apiUrl}${path.replace(/^\/api\//, '/api/v1/')}`;
    const response = await this.transport(url, {
      ...init, credentials: 'omit',
      headers: { ...this.headers(authenticated), ...(init.body ? { 'Content-Type': 'application/json' } : {}), ...init.headers },
    });
    if (!response.ok) {
      const body = await response.json().catch(() => ({}));
      if (authenticated && response.status === 401 && token === this.session?.sessionToken) this.clearSession('expired');
      throw new ApeIMError(response.status, body.error?.code || `HTTP_${response.status}`,
        body.error?.message || (typeof body.error === 'string' ? body.error : body.message) || response.statusText,
        Number(response.headers.get('Retry-After')) || undefined);
    }
    if (response.status === 204) return undefined as T;
    return response.json();
  }
  private json<T>(path: string, method: string, body?: unknown) {
    return this.request<T>(path, { method, ...(body !== undefined ? { body: JSON.stringify(body) } : {}) });
  }
  async connect(wallet: WalletAdapter): Promise<Account> {
    if (this.disposed) throw new Error('This client has been disposed');
    const epoch = ++this.epoch;
    const walletAddress = await wallet.getAddress();
    if (!/^0x[a-fA-F0-9]{40}$/.test(walletAddress)) throw new Error('Invalid wallet address');
    const { challenge, chainId } = await this.request<{ challenge: string; chainId: number }>('/api/auth/challenge', {
      method: 'POST', body: JSON.stringify({ walletAddress }),
    }, false);
    if (wallet.getChainId && await wallet.getChainId() !== chainId) throw new Error(`Switch wallet to chain ${chainId}`);
    const signature = await wallet.signMessage(challenge);
    if (epoch !== this.epoch || this.disposed) throw new Error('Wallet connection was cancelled');
    const session = await this.request<Session>('/api/auth/verify', {
      method: 'POST', body: JSON.stringify({ walletAddress, signature, chainId }),
    }, false);
    if (epoch !== this.epoch || this.disposed) {
      if (session.sessionToken) void this.revoke(session.sessionToken).catch(() => {});
      throw new Error('Wallet connection was cancelled');
    }
    if (session.user?.walletAddress?.toLowerCase() !== walletAddress.toLowerCase() || !session.sessionToken ||
        !Number.isFinite(session.expiresAt) || session.expiresAt <= Date.now()) throw new Error('Authenticated session does not match the challenged address or has expired');
    this.stopSocket();
    this.session = session;
    clearTimeout(this.expiryTimer);
    this.expiryTimer = setTimeout(() => this.clearSession('expired'), Math.max(0, session.expiresAt - Date.now()));
    this.notifySession();
    try { this.startSocket(); } catch {
      this.clearSession('disconnected');
      void this.revoke(session.sessionToken).catch(() => {});
      throw new Error('Realtime transport could not be started');
    }
    return session.user;
  }
  disconnect = async () => {
    const token = this.session?.sessionToken;
    this.clearSession('disconnected');
    if (token) await this.revoke(token);
  };
  private revoke(token: string) {
    return this.transport(`${this.apiUrl}/api/v1/auth/logout`, {
      method: 'POST', credentials: 'omit', headers: { ...this.headers(false), 'X-Session-Token': token },
    });
  }
  private notifySession() {
    for (const listener of this.sessionListeners) {
      try { listener(this.session); } catch { console.error('ApeIM session subscriber failed'); }
    }
  }
  private clearSession(state: ConnectionState) {
    this.epoch++;
    this.session = null;
    clearTimeout(this.expiryTimer);
    this.stopSocket();
    this.setState(state);
    this.notifySession();
  }
  private stopSocket() {
    clearTimeout(this.reconnectTimer);
    if (this.ws) { const socket = this.ws; this.ws = undefined; socket.onclose = null; socket.close(); }
  }
  private startSocket() {
    if (!this.getSessionToken() || this.disposed) return;
    this.setState(this.attempt ? 'reconnecting' : 'connecting');
    const socket = this.socketFactory(this.apiUrl.replace(/^http/, 'ws') + '/ws');
    this.ws = socket;
    const token = this.getSessionToken();
    socket.onopen = () => socket.send(JSON.stringify({ type: 'auth', sessionToken: token, ...(this.partnerId ? { partnerId: this.partnerId } : {}) }));
    socket.onmessage = event => {
      if (this.ws !== socket || this.session?.sessionToken !== token) return;
      let envelope: any;
      try { envelope = JSON.parse(String(event.data)); } catch { return; }
      if (envelope.type === 'auth_error') { this.clearSession('expired'); return; }
      if (envelope.type === 'auth_success') {
        const reconnected = this.attempt > 0;
        this.attempt = 0;
        this.setState('connected');
        this.emit({ type: 'resync', data: { reason: reconnected ? 'reconnected' : 'connected' } });
      } else if (typeof envelope.type === 'string' && envelope.data && typeof envelope.data === 'object') {
        this.emit(envelope as ApeIMEvent);
      }
    };
    socket.onerror = () => socket.close();
    socket.onclose = event => {
      if (this.ws !== socket) return;
      this.ws = undefined;
      if (event.code === 1008) { this.clearSession('expired'); return; }
      if (!this.getSessionToken() || this.disposed) return;
      this.setState('reconnecting');
      const delay = Math.min(30000, 500 * 2 ** Math.min(this.attempt++, 6));
      this.reconnectTimer = setTimeout(() => this.startSocket(), delay);
    };
  }
  sendTyping(conversationId: string) {
    if (this.ws?.readyState === 1 && this.state === 'connected') this.ws.send(JSON.stringify({ type: 'typing', conversationId }));
  }
  dispose() { this.disposed = true; this.clearSession('disconnected'); this.listeners.clear(); this.sessionListeners.clear(); }

  me = () => this.request<Account>('/api/users/me');
  updateProfile = (id: string, updates: ProfileUpdate) => this.json<Account>(`/api/users/${encodeURIComponent(id)}`, 'PATCH', updates);
  findUserByWallet = (address: string) => this.request<User>(`/api/users/by-wallet/${encodeURIComponent(address)}`);
  searchUsers = (query: string) => this.request<User[]>(`/api/users/search?q=${encodeURIComponent(query)}`);
  suggestedUsers = () => this.request<User[]>('/api/users/suggested');
  listConversations = () => this.request<Conversation[]>('/api/conversations');
  getConversation = (id: string) => this.request<Conversation>(`/api/conversations/${encodeURIComponent(id)}`);
  createConversation = (participantIds: string[], name?: string, isGroup = false) =>
    this.json<Conversation>('/api/conversations', 'POST', { participantIds, isGroup, ...(name ? { name } : {}) });
  startDM = async (address: string) => this.createConversation([(await this.findUserByWallet(address)).id]);
  renameGroup = (id: string, name: string) => this.json<Conversation>(`/api/conversations/${encodeURIComponent(id)}`, 'PATCH', { name });
  removeConversation = (id: string) => this.json<{ success: boolean; action: 'hidden' | 'left' }>(`/api/conversations/${encodeURIComponent(id)}`, 'DELETE');
  messages = (id: string, cursor?: string) => this.request<{ messages: Message[]; nextCursor: string | null }>(`/api/conversations/${encodeURIComponent(id)}/messages${cursor ? `?cursor=${encodeURIComponent(cursor)}` : ''}`);
  sendMessage = (id: string, content: string, formatting?: MessageFormatting) =>
    this.json<Message>(`/api/conversations/${encodeURIComponent(id)}/messages`, 'POST', { content, formatting });
  sendAttachment = (id: string, upload: Pick<Upload, 'objectPath'>) => {
    if (!/^\/objects\/uploads\/[a-f0-9-]{36}$/.test(upload.objectPath)) throw new Error('Invalid attachment reference');
    return this.sendMessage(id, `[img:${upload.objectPath}]`);
  };
  markRead = (id: string) => this.json<{ marked: number }>(`/api/conversations/${encodeURIComponent(id)}/read`, 'POST');
  react = (id: string, emoji: string) => this.json(`/api/messages/${encodeURIComponent(id)}/reactions`, 'POST', { emoji });
  friends = () => this.request<FriendList>('/api/friends');
  pendingFriends = () => this.request<PendingFriend[]>('/api/friends/pending');
  addFriend = (friendId: string) => this.json('/api/friends', 'POST', { friendId });
  acceptFriend = (id: string) => this.json(`/api/friends/${encodeURIComponent(id)}/accept`, 'POST');
  removeFriend = (id: string) => this.json(`/api/friends/${encodeURIComponent(id)}`, 'DELETE');
  categories = () => this.request<FriendCategory[]>('/api/friend-categories');
  createCategory = (name: string) => this.json<FriendCategory>('/api/friend-categories', 'POST', { name });
  updateCategory = (id: string, updates: { name?: string; sortOrder?: number }) => this.json<FriendCategory>(`/api/friend-categories/${encodeURIComponent(id)}`, 'PATCH', updates);
  deleteCategory = (id: string) => this.json(`/api/friend-categories/${encodeURIComponent(id)}`, 'DELETE');
  assignCategory = (friendId: string, categoryId: string | null) => this.json(`/api/friends/${encodeURIComponent(friendId)}/category`, 'PATCH', { categoryId });
  getPoll = (messageId: string) => this.request<Poll>(`/api/messages/${encodeURIComponent(messageId)}/poll`);
  vote = (optionId: string) => this.json(`/api/polls/${encodeURIComponent(optionId)}/vote`, 'POST');

  /** A stable public image URL can be rendered directly. Private objects need fetchMedia. */
  resolveMediaUrl(reference: string) {
    if (/^https?:\/\//.test(reference)) return new URL(reference).href;
    if (!reference.startsWith('/') || reference.startsWith('//') || reference.includes('..')) throw new Error('Invalid media reference');
    return this.apiUrl + reference;
  }
  async fetchMedia(reference: string): Promise<Blob> {
    const url = this.resolveMediaUrl(reference);
    // Never send a session token to an arbitrary external image host.
    if (!url.startsWith(this.apiUrl + '/objects/')) throw new Error('Only API-owned private media can be fetched with credentials');
    const response = await this.transport(url, { credentials: 'omit', headers: this.headers(true) });
    if (!response.ok) throw new ApeIMError(response.status, `HTTP_${response.status}`, 'Media unavailable');
    return response.blob();
  }
  async upload(file: Blob, name: string): Promise<Upload> {
    const result = await this.json<Upload>('/api/uploads/request-url', 'POST', { name, size: file.size, contentType: file.type });
    if (!/^\/api\/uploads\/[a-f0-9-]{36}$/.test(result.uploadURL)) throw new Error('Unsupported upload URL');
    const response = await this.transport(this.apiUrl + result.uploadURL, { method: 'PUT', body: file, credentials: 'omit',
      headers: { ...this.headers(true), 'Content-Type': file.type } });
    if (!response.ok) throw new ApeIMError(response.status, `HTTP_${response.status}`, 'Upload failed');
    return result;
  }
}

export const createApeIMClient = (options: ClientOptions) => new ApeIMClient(options);
