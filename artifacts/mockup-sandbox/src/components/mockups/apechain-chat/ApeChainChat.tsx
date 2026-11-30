import { useEffect, useMemo, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import {
  ArrowLeft,
  ArrowUpRight,
  AtSign,
  BadgeCheck,
  Bell,
  Check,
  FileText,
  Hash,
  Image,
  Link2,
  MessageCircle,
  MoreHorizontal,
  Paperclip,
  Plus,
  Search,
  Send,
  ShieldCheck,
  Users,
  WalletCards,
} from "lucide-react";
import "./_apechain-chat.css";

type Message = {
  id: string;
  text: string;
  time: string;
  mine?: boolean;
  attachment?: { title: string; detail: string };
};

type Conversation = {
  id: string;
  name: string;
  handle: string;
  kind: "dm" | "group" | "gated";
  avatar: string;
  avatarTone: string;
  status: "online" | "away" | "offline";
  preview: string;
  time: string;
  unread?: number;
  title?: string;
  subtitle: string;
  bio: string;
  tags: string[];
  origin: string;
  originDetail: string;
  communities: { name: string; count: string }[];
  members?: string;
  messages: Message[];
};

const initialConversations: Conversation[] = [
  {
    id: "mira",
    name: "Mira Sol",
    handle: "@mira.builds",
    kind: "dm",
    avatar: "MS",
    avatarTone: "blue",
    status: "online",
    preview: "The renderer is live on testnet now.",
    time: "2m",
    unread: 2,
    subtitle: "Builder · online now",
    bio: "Shipping small, strange things for the onchain world. Product at Noodle Labs.",
    tags: ["Builder", "NFTs", "Noodle Labs"],
    origin: "ApeChain Builder House",
    originDetail: "Met at New York Demo Night · 3 weeks ago",
    communities: [
      { name: "ApeChain Builders", count: "1.2k members" },
      { name: "Noodle Labs", count: "Project team" },
    ],
    messages: [
      { id: "m1", text: "Hey! Saw your little pixel gallery at the Builder House. The way it reads wallet history as a place is such a good idea.", time: "10:18 AM" },
      { id: "m2", text: "Thank you. We are trying to make a wallet feel more like a home screen than a receipt folder.", time: "10:21 AM", mine: true },
      { id: "m3", text: "Exactly. I have been prototyping a collectible renderer that could fit that direction. Want to take a look?", time: "10:24 AM" },
      { id: "m4", text: "Absolutely. Send it over when you have a link.", time: "10:26 AM", mine: true },
      { id: "m5", text: "The renderer is live on testnet now. It has the generative layer and a first pass at the collection view.", time: "11:42 AM" },
      { id: "m6", text: "Here is the build note with the preview contract and what is still rough around the edges.", time: "11:43 AM", attachment: { title: "Gallery renderer · build note", detail: "PDF · 1.8 MB" } },
    ],
  },
  {
    id: "apes-lab",
    name: "Apes Lab",
    handle: "@apeslab",
    kind: "group",
    avatar: "AL",
    avatarTone: "pink",
    status: "online",
    preview: "Kiko: who is testing the claim flow?",
    time: "18m",
    unread: 4,
    title: "Apes Lab",
    subtitle: "Group chat · 8 members",
    bio: "A small circle building playful tools and experiments on ApeChain.",
    tags: ["Community", "Builders", "ApeChain"],
    origin: "ApeChain community",
    originDetail: "A shared build room for the Apes Lab crew",
    communities: [
      { name: "Apes Lab", count: "8 members" },
      { name: "ApeChain Builders", count: "1.2k members" },
    ],
    members: "8 members",
    messages: [
      { id: "a1", text: "Morning everyone. I pushed the claim flow to the staging branch.", time: "11:02 AM" },
      { id: "a2", text: "Kiko: nice. I will check it on mobile before lunch.", time: "11:16 AM" },
      { id: "a3", text: "Kiko: who is testing the claim flow?", time: "11:24 AM" },
    ],
  },
  {
    id: "orbit",
    name: "Orbit Guild",
    handle: "@orbitguild",
    kind: "gated",
    avatar: "OG",
    avatarTone: "lavender",
    status: "online",
    preview: "New proposal: community mint window",
    time: "1h",
    title: "Orbit Guild",
    subtitle: "Token-gated · 36 members",
    bio: "Collectors and artists making room for the next generation of onchain worlds.",
    tags: ["Collectors", "Art", "Token-gated"],
    origin: "Orbit Guild collection",
    originDetail: "Access concept: hold an Orbit Pass",
    communities: [
      { name: "Orbit Guild", count: "36 members" },
      { name: "ApeChain Collectors", count: "Community" },
    ],
    members: "36 members",
    messages: [
      { id: "o1", text: "New proposal: community mint window", time: "10:30 AM" },
      { id: "o2", text: "I have added a few launch windows to the thread. Drop your preference before Friday.", time: "10:35 AM" },
    ],
  },
  {
    id: "devon",
    name: "Devon K.",
    handle: "@devon_onchain",
    kind: "dm",
    avatar: "DK",
    avatarTone: "mint",
    status: "away",
    preview: "That indexing approach makes sense.",
    time: "Yesterday",
    subtitle: "Protocol engineer · away",
    bio: "Indexing onchain activity and making it useful for people, not just dashboards.",
    tags: ["Protocol", "Indexing", "Data"],
    origin: "Rolodex connection",
    originDetail: "Concept context · shared ApeChain interests",
    communities: [
      { name: "ApeChain Builders", count: "1.2k members" },
      { name: "Open Indexers", count: "Builders room" },
    ],
    messages: [
      { id: "d1", text: "That indexing approach makes sense. Keeping the event history close to the client makes the first interaction feel instant.", time: "Yesterday" },
      { id: "d2", text: "Right, and we can backfill the richer metadata after the initial render.", time: "Yesterday", mine: true },
    ],
  },
  {
    id: "juniper",
    name: "Juniper",
    handle: "@juniper.art",
    kind: "dm",
    avatar: "JU",
    avatarTone: "orange",
    status: "offline",
    preview: "I will share the collection after the drop.",
    time: "Tue",
    subtitle: "Artist · last seen yesterday",
    bio: "Digital artist exploring memory, objects, and the spaces between wallets.",
    tags: ["Artist", "Collectibles", "Worldbuilding"],
    origin: "ApeChain Art Club",
    originDetail: "Met through a shared collection showcase",
    communities: [
      { name: "ApeChain Art Club", count: "Community" },
      { name: "ApeChain Collectors", count: "Community" },
    ],
    messages: [
      { id: "j1", text: "I will share the collection after the drop. The reveal has one more little surprise in it.", time: "Tue" },
      { id: "j2", text: "Keeping an eye out. The previews have been beautiful so far.", time: "Tue", mine: true },
    ],
  },
];

const timeNow = () => new Intl.DateTimeFormat("en", { hour: "numeric", minute: "2-digit" }).format(new Date());

function Avatar({ conversation, small = false }: { conversation: Conversation; small?: boolean }) {
  return (
    <div className={`ape-chat__avatar ${small ? "ape-chat__avatar--small" : ""} ape-chat__avatar--${conversation.avatarTone}`} aria-hidden="true">
      {conversation.avatar}
    </div>
  );
}

export function ApeChainChat() {
  const [conversations, setConversations] = useState(initialConversations);
  const [selectedId, setSelectedId] = useState("mira");
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<"all" | "dm" | "group">("all");
  const [draft, setDraft] = useState("");
  const [mobileThreadOpen, setMobileThreadOpen] = useState(false);
  const [toast, setToast] = useState("");
  const messagesRef = useRef<HTMLDivElement>(null);

  const selected = conversations.find((conversation) => conversation.id === selectedId) ?? conversations[0];
  const visibleConversations = useMemo(() => {
    const normalized = query.trim().toLowerCase();
    return conversations.filter((conversation) => {
      const matchesFilter = filter === "all" || (filter === "dm" ? conversation.kind === "dm" : conversation.kind !== "dm");
      const matchesQuery = !normalized || [conversation.name, conversation.handle, conversation.preview, ...conversation.tags].join(" ").toLowerCase().includes(normalized);
      return matchesFilter && matchesQuery;
    });
  }, [conversations, filter, query]);

  useEffect(() => {
    const messages = messagesRef.current;
    if (messages) messages.scrollTop = messages.scrollHeight;
  }, [selected.id, selected.messages.length]);

  const showToast = (message: string) => {
    setToast(message);
    window.setTimeout(() => setToast(""), 2600);
  };

  const selectConversation = (id: string) => {
    setSelectedId(id);
    setMobileThreadOpen(true);
    setConversations((current) => current.map((conversation) => conversation.id === id ? { ...conversation, unread: undefined } : conversation));
  };

  const sendMessage = (event?: FormEvent) => {
    event?.preventDefault();
    const text = draft.trim();
    if (!text) return;
    const message: Message = { id: `local-${Date.now()}`, text, time: timeNow(), mine: true };
    setConversations((current) => current.map((conversation) => conversation.id === selected.id
      ? { ...conversation, messages: [...conversation.messages, message], preview: text, time: "now" }
      : conversation));
    setDraft("");
  };

  const handleComposerKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      sendMessage();
    }
  };

  const addLocalGroup = () => {
    const existing = conversations.find((conversation) => conversation.id === "new-room");
    if (existing) {
      selectConversation(existing.id);
      showToast("Your local demo room is ready.");
      return;
    }
    const room: Conversation = {
      id: "new-room",
      name: "Build room",
      handle: "@local-demo",
      kind: "group",
      avatar: "BR",
      avatarTone: "orange",
      status: "online",
      preview: "A fresh room for ideas.",
      time: "now",
      title: "Build room",
      subtitle: "Group chat · 1 member",
      bio: "A local sample room for your next build conversation.",
      tags: ["Group", "Local demo"],
      origin: "Created in this demo",
      originDetail: "This room and its messages stay in this preview",
      communities: [{ name: "Build room", count: "1 member" }],
      members: "1 member",
      messages: [{ id: "nr1", text: "A fresh room for ideas. Add a message to get started.", time: timeNow() }],
    };
    setConversations((current) => [room, ...current]);
    setFilter("all");
    setQuery("");
    selectConversation(room.id);
    showToast("A local demo room was created.");
  };

  const onComposerTool = (label: string) => showToast(`${label} is a visual preview here; nothing is sent to a service.`);

  return (
    <main className={`ape-chat ${mobileThreadOpen ? "is-thread-open" : ""}`}>
      <div className="ape-chat__shell">
        <header className="ape-chat__topbar">
          <div className="ape-chat__brand">
            <img className="ape-chat__brand-mark" src="/__mockup/apechain-reference/brand/ape-mark.svg" alt="" />
            <div className="ape-chat__brand-lockup">
              <span className="ape-chat__brand-name">ApeChain</span>
              <span className="ape-chat__brand-sub">Chat</span>
            </div>
          </div>
          <div className="ape-chat__top-middle">
            <span className="ape-chat__demo-pill"><i className="ape-chat__demo-dot" /> Demo · local only</span>
            <span className="ape-chat__chain-pill"><span className="ape-chat__network-dot" /> ApeChain</span>
          </div>
          <div className="ape-chat__top-actions">
            <div className="ape-chat__network"><span className="ape-chat__network-dot" /> Sample network</div>
            <button className="ape-chat__icon-button" type="button" aria-label="Notifications" onClick={() => showToast("Notifications are sample-only in this prototype.")}>
              <Bell size={17} />
            </button>
            <div className="ape-chat__self">
              <div className="ape-chat__avatar ape-chat__avatar--small ape-chat__avatar--lavender">YO</div>
              <div className="ape-chat__self-copy"><strong>you.build</strong><span>Builder</span></div>
            </div>
          </div>
        </header>

        <div className="ape-chat__workspace">
          <aside className="ape-chat__sidebar" aria-label="Inbox and buddies">
            <div className="ape-chat__sidebar-head">
              <div className="ape-chat__eyebrow">Your corner of the chain</div>
              <h1 className="ape-chat__section-title">Messages</h1>
              <label className="ape-chat__search">
                <Search className="ape-chat__search-icon" size={16} aria-hidden="true" />
                <input aria-label="Search conversations" placeholder="Search people, groups..." value={query} onChange={(event) => setQuery(event.target.value)} />
              </label>
            </div>
            <div className="ape-chat__tabs" role="tablist" aria-label="Conversation filters">
              {(["all", "dm", "group"] as const).map((tab) => (
                <button key={tab} type="button" role="tab" aria-selected={filter === tab} className={`ape-chat__tab ${filter === tab ? "is-active" : ""}`} onClick={() => setFilter(tab)}>
                  {tab === "all" ? "All" : tab === "dm" ? "People" : "Groups"}
                </button>
              ))}
            </div>
            <div className="ape-chat__list-label"><span>Recent conversations</span><strong>{visibleConversations.length} chats</strong></div>
            <div className="ape-chat__conversation-list">
              {visibleConversations.length ? visibleConversations.map((conversation) => (
                <button key={conversation.id} type="button" className={`ape-chat__conversation ${selectedId === conversation.id ? "is-selected" : ""}`} onClick={() => selectConversation(conversation.id)} aria-current={selectedId === conversation.id ? "true" : undefined}>
                  <div className="ape-chat__avatar-wrap">
                    <Avatar conversation={conversation} small />
                    <i className={`ape-chat__presence ${conversation.status === "away" ? "ape-chat__presence--away" : conversation.status === "offline" ? "ape-chat__presence--offline" : ""}`} />
                  </div>
                  <div className="ape-chat__conversation-main">
                    <div className="ape-chat__conversation-top">
                      <span className="ape-chat__conversation-name">{conversation.title ?? conversation.name}</span>
                      <span className="ape-chat__conversation-time">{conversation.time}</span>
                    </div>
                    <div className="ape-chat__conversation-bottom">
                      <span className="ape-chat__conversation-preview">{conversation.preview}</span>
                      {!!conversation.unread && <span className="ape-chat__unread">{conversation.unread}</span>}
                    </div>
                  </div>
                </button>
              )) : <div className="ape-chat__empty">No conversations match that search.<br />Try another name or group.</div>}
            </div>
            <div className="ape-chat__sidebar-foot">
              <span><i className="ape-chat__presence" /> 4 builders around</span>
              <button className="ape-chat__foot-action" type="button" onClick={addLocalGroup}><Plus size={13} /> New group</button>
            </div>
          </aside>

          <section className="ape-chat__thread" aria-label={`Conversation with ${selected.title ?? selected.name}`}>
            <header className="ape-chat__thread-head">
              <button type="button" className="ape-chat__mobile-back" aria-label="Back to inbox" onClick={() => setMobileThreadOpen(false)}><ArrowLeft size={20} /></button>
              <div className="ape-chat__thread-person">
                <Avatar conversation={selected} />
                <div>
                  <div className="ape-chat__thread-name">
                    {selected.title ?? selected.name}
                    {selected.kind === "dm" && <span className="ape-chat__verified" title="ApeChain community profile"><BadgeCheck size={11} /></span>}
                  </div>
                  <div className="ape-chat__thread-status"><i className={`ape-chat__presence ${selected.status === "away" ? "ape-chat__presence--away" : selected.status === "offline" ? "ape-chat__presence--offline" : ""}`} />{selected.subtitle}</div>
                </div>
              </div>
              <div className="ape-chat__thread-tools">
                <button className="ape-chat__icon-button" type="button" aria-label="View shared profile context" onClick={() => showToast("Profile context is sample data in this prototype.")}><AtSign size={17} /></button>
                <button className="ape-chat__icon-button" type="button" aria-label="Search this conversation" onClick={() => showToast("Conversation search is a future product affordance.")}><Search size={17} /></button>
                <button className="ape-chat__icon-button" type="button" aria-label="More conversation options" onClick={() => showToast("More conversation options are not connected in this demo.")}><MoreHorizontal size={19} /></button>
              </div>
            </header>

            <div className="ape-chat__messages" aria-live="polite" ref={messagesRef}>
              <div className="ape-chat__day-divider">Today · June 18</div>
              {selected.messages.map((message) => (
                <div key={message.id} className={`ape-chat__message-row ${message.mine ? "ape-chat__message-row--mine" : ""}`}>
                  {!message.mine && <Avatar conversation={selected} small />}
                  <div className="ape-chat__message-content">
                    <div className="ape-chat__message-meta"><strong>{message.mine ? "you.build" : selected.name}</strong><span>{message.time}</span></div>
                    <div className="ape-chat__bubble">
                      {message.text}
                      {message.attachment && (
                        <div className="ape-chat__attachment">
                          <span className="ape-chat__attachment-icon"><FileText size={16} /></span>
                          <span className="ape-chat__attachment-copy"><strong>{message.attachment.title}</strong><span>{message.attachment.detail}</span></span>
                          <ArrowUpRight size={14} />
                        </div>
                      )}
                    </div>
                  </div>
                  {message.mine && <div className="ape-chat__avatar ape-chat__avatar--tiny ape-chat__avatar--lavender" aria-hidden="true">YO</div>}
                </div>
              ))}
            </div>

            <div className="ape-chat__composer-wrap">
              <div className="ape-chat__demo-notice"><ShieldCheck size={13} /> Demo message only · stays in this preview, not delivered to a person</div>
              <form className="ape-chat__composer" onSubmit={sendMessage}>
                <textarea value={draft} onChange={(event) => setDraft(event.target.value)} onKeyDown={handleComposerKeyDown} placeholder={`Message ${selected.title ?? selected.name}...`} aria-label="Write a demo message" rows={1} />
                <div className="ape-chat__composer-bottom">
                  <div className="ape-chat__composer-tools">
                    <button className="ape-chat__composer-tool" type="button" aria-label="Attach a file" onClick={() => onComposerTool("Attachments")}><Paperclip size={16} /></button>
                    <button className="ape-chat__composer-tool" type="button" aria-label="Add an image" onClick={() => onComposerTool("Images")}><Image size={16} /></button>
                    <button className="ape-chat__composer-tool" type="button" aria-label="Share a link" onClick={() => onComposerTool("Link sharing")}><Link2 size={15} /></button>
                    <button className="ape-chat__composer-tool" type="button" aria-label="Add a poll" onClick={() => onComposerTool("Polls")}><MessageCircle size={15} /></button>
                  </div>
                  <span className="ape-chat__keyboard-hint">Enter to send · Shift + Enter for a new line</span>
                  <button type="submit" className="ape-chat__composer-submit" disabled={!draft.trim()}><Send size={14} /><span>Send demo</span></button>
                </div>
              </form>
            </div>
          </section>

          <aside className="ape-chat__context" aria-label="Conversation contact context">
            <div className="ape-chat__context-label">Ecosystem context</div>
            <div className="ape-chat__profile-card">
              <Avatar conversation={selected} />
              <h2 className="ape-chat__profile-name">{selected.name}</h2>
              <div className="ape-chat__profile-handle">{selected.handle}</div>
              <p className="ape-chat__profile-bio">{selected.bio}</p>
              <div className="ape-chat__profile-tags">{selected.tags.map((tag) => <span className="ape-chat__tag" key={tag}>{tag}</span>)}</div>
              <button className="ape-chat__profile-action" type="button" onClick={() => showToast("Profile opening is a future Rolodex integration concept.")}>
                <ArrowUpRight size={13} /> View profile concept
              </button>
            </div>
            <section className="ape-chat__context-section">
              <div className="ape-chat__context-heading">How you connected</div>
              <div className="ape-chat__origin">
                <div className="ape-chat__origin-icon"><Users size={14} /></div>
                <div><strong>{selected.origin}</strong>{selected.originDetail && <small>{selected.originDetail}</small>}</div>
              </div>
            </section>
            <section className="ape-chat__context-section">
              <div className="ape-chat__context-heading">Shared spaces</div>
              {selected.communities.map((community, index) => (
                <div className="ape-chat__shared-community" key={community.name}>
                  <span><i className="ape-chat__community-mark">{index === 0 ? <Hash size={12} /> : <Users size={12} />}</i>{community.name}</span>
                  <small>{community.count}</small>
                </div>
              ))}
            </section>
            <section className="ape-chat__context-section">
              <div className="ape-chat__context-heading">Connection note</div>
              <p className="ape-chat__integration-note"><strong>Built for the whole ecosystem.</strong> Conversations can begin from a community, collection, or builder profile. Rolodex context shown here is a concept, not a live connection.</p>
            </section>
          </aside>

          <nav className="ape-chat__mobile-bottom" aria-label="Mobile navigation">
            <button type="button" className={!mobileThreadOpen ? "is-active" : ""} onClick={() => setMobileThreadOpen(false)}><MessageCircle /><span>Inbox</span></button>
            <button type="button" onClick={addLocalGroup}><Users /><span>Groups</span></button>
            <button type="button" onClick={() => showToast("Community discovery is a future product affordance.")}><WalletCards /><span>Explore</span></button>
          </nav>
        </div>
      </div>
      {toast && <div className="ape-chat__toast" role="status">{toast}</div>}
    </main>
  );
}
