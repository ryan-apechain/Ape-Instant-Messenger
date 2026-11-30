import { ArrowUpRight, Copy, Hash, Shield, Users, X } from "lucide-react";
import { MemberAvatar } from "./MemberAvatar";
import { conversationName, displayName, sharedGroups, shortAddress } from "@/lib/chatPresentation";
import { useToast } from "@/hooks/use-toast";
import type { ConversationWithDetails, User } from "@shared/schema";

interface Props {
  currentUser: User;
  recipient: User | null;
  conversation: ConversationWithDetails | null;
  conversations: ConversationWithDetails[];
  onSelectConversation: (conversation: ConversationWithDetails) => void;
  onSelectUser: (user: User) => void;
  onClose: () => void;
  isOpen: boolean;
}

export function ConversationContext({ currentUser, recipient, conversation, conversations, onSelectConversation, onSelectUser, onClose, isOpen }: Props) {
  const { toast } = useToast();
  const isGroup = conversation?.isGroup;
  const groups = recipient ? sharedGroups(conversations, currentUser.id, recipient.id) : [];
  const name = isGroup ? conversationName(conversation, currentUser.id) : displayName(recipient);
  const copyWallet = async () => {
    if (!recipient?.walletAddress) return;
    try {
      await navigator.clipboard.writeText(recipient.walletAddress);
      toast({ title: "Wallet address copied" });
    } catch {
      toast({ title: "Could not copy address", description: "You can select and copy the address below.", variant: "destructive" });
    }
  };

  return <aside className={`ape-chat__context ${isOpen ? "is-open" : ""}`} aria-label="Conversation details">
    <div className="ape-chat__context-top">
      <h2 className="ape-chat__context-label">Conversation details</h2>
      <button className="ape-chat__icon-button context-close" aria-label="Close conversation details" onClick={onClose}><X size={18} /></button>
    </div>
    {!recipient && !isGroup ? <div className="ape-chat__empty">Select a conversation to see member details and shared groups.</div> : <>
      <div className="ape-chat__profile-card">
        {isGroup ? <div className="ape-chat__avatar"><Users size={24} /></div> : <MemberAvatar user={recipient} />}
        <h3 className="ape-chat__profile-name">{name}</h3>
        <p className="ape-chat__profile-handle">{isGroup ? `${conversation.participants.length} members` : recipient?.status || "offline"}</p>
        {recipient?.awayMessage && <p className="ape-chat__profile-bio">{recipient.awayMessage}</p>}
        <div className="ape-chat__profile-tags">
          {recipient?.nftPfpContract && <span className="ape-chat__tag">NFT profile picture</span>}
          {conversation?.isTokenGated && <span className="ape-chat__tag"><Shield size={12} /> Token-gated</span>}
        </div>
        {recipient?.walletAddress && <button className="ape-chat__profile-action" onClick={copyWallet} aria-label="Copy wallet address">
          <Copy size={14} /> {shortAddress(recipient.walletAddress)}
        </button>}
      </div>
      {recipient && <section className="ape-chat__context-section">
        <h3 className="ape-chat__context-heading">Profile</h3>
        <p className="ape-chat__wallet-address">{recipient.walletAddress}</p>
        {recipient.xUsername && <a className="ape-chat__social" href={`https://x.com/${encodeURIComponent(recipient.xUsername.replace(/^@/, ""))}`} target="_blank" rel="noopener noreferrer">X · @{recipient.xUsername.replace(/^@/, "")} <ArrowUpRight size={14} /></a>}
        {recipient.telegramUsername && <a className="ape-chat__social" href={`https://t.me/${encodeURIComponent(recipient.telegramUsername.replace(/^@/, ""))}`} target="_blank" rel="noopener noreferrer">Telegram <ArrowUpRight size={14} /></a>}
      </section>}
      {conversation?.tokenGate && <section className="ape-chat__context-section">
        <h3 className="ape-chat__context-heading">Token requirement</h3>
        <p className="ape-chat__profile-bio">{conversation.tokenGate.tokenName || conversation.tokenGate.tokenSymbol || conversation.tokenGate.tokenStandard}</p>
        <p className="ape-chat__wallet-address">{conversation.tokenGate.contractAddress}</p>
      </section>}
      {isGroup ? <section className="ape-chat__context-section">
        <h3 className="ape-chat__context-heading">Members</h3>
        {conversation.participants.map(({ user }) => <button key={user.id} className="ape-chat__member-row" onClick={() => user.id !== currentUser.id && onSelectUser(user)} disabled={user.id === currentUser.id}>
          <MemberAvatar user={user} className="ape-chat__avatar--tiny" />
          <span>{displayName(user)}{user.id === currentUser.id ? " (you)" : ""}</span>
        </button>)}
      </section> : <section className="ape-chat__context-section">
        <h3 className="ape-chat__context-heading">Shared groups</h3>
        {groups.length ? groups.map(group => <button key={group.id} className="ape-chat__shared-community" onClick={() => onSelectConversation(group)}>
          <span><Hash size={15} />{conversationName(group, currentUser.id)}</span><small>{group.participants.length}</small>
        </button>) : <p className="ape-chat__integration-note">No shared groups yet.</p>}
      </section>}
      <section className="ape-chat__context-section"><p className="ape-chat__integration-note">Your people, across the ecosystem. Profile and group details come from ApeChain Chat.</p></section>
    </>}
  </aside>;
}
