import { useEffect, useState } from "react";
import { useLocation } from "wouter";
import { ArrowRight, Code, Coins, MessageCircle, Mic, Shield, Users } from "lucide-react";
import { WalletConnectButton } from "@/components/WalletConnectButton";
import { ProfileModal } from "@/components/ProfileModal";
import { ChatBrand } from "@/components/chat/ChatBrand";
import { useAuth } from "@/contexts/AuthContext";
import "@/styles/apechain-chat.css";

const features = [
  { icon: MessageCircle, title: "Stay in the conversation", description: "Real-time messages, reactions, threads, and the people you want to hear from." },
  { icon: Users, title: "Bring your people", description: "From a one-to-one catch-up to a group chat. Find your community on ApeChain." },
  { icon: Shield, title: "Make space for your holders", description: "Create token-gated conversations for your collection or community." },
  { icon: Coins, title: "Send a little appreciation", description: "Send APE tips directly from a conversation, using your connected wallet." },
  { icon: Mic, title: "Say it your way", description: "Voice messages, images, GIFs, polls, and Feels. More than a text box." },
  { icon: Code, title: "Build chat into your world", description: "Explore the API and SDK for connecting your application to chat." },
];

export default function Landing() {
  const [, navigate] = useLocation();
  const { isAuthenticated, user, loginPending } = useAuth();
  const [showProfileSetup, setShowProfileSetup] = useState(false);
  const [hasNavigated, setHasNavigated] = useState(false);

  useEffect(() => {
    if (hasNavigated) return;
    if (isAuthenticated && user) {
      if (user.isProfileComplete) {
        setHasNavigated(true);
        navigate("/messenger");
      } else setShowProfileSetup(true);
    } else setShowProfileSetup(false);
  }, [isAuthenticated, user, loginPending, navigate, hasNavigated]);

  return <div className="ape-chat ape-chat--landing">
    <header className="ape-chat__topbar">
      <ChatBrand />
      <nav className="landing-nav" aria-label="Main navigation">
        <a href="/docs" data-testid="link-docs">Developers <ArrowRight size={14} /></a>
        <WalletConnectButton testIdSuffix="header" />
      </nav>
    </header>
    <main className="landing-main">
      <section className="landing-hero">
        <div className="ape-chat__eyebrow">ApeChain Chat · Built for connection</div>
        <h1>Your people.<br /><span>One place.</span></h1>
        <p>The conversation doesn’t end when you leave an app. A home for your friends, your communities, and whatever you’re building next.</p>
        <div className="landing-cta">
          <WalletConnectButton testIdSuffix="hero" size="lg" />
          <a href="#features" className="holo-border" data-testid="button-learn-more">Get to know Chat <ArrowRight size={17} /></a>
        </div>
        <p className="landing-signin-note">{loginPending ? "Confirm the request in your wallet to continue." : "Connect your wallet, set up your profile, and start a conversation."}</p>
        <div className="landing-wordmark" aria-hidden="true"><img src="/brand/ape-mark.svg" alt="" /><span>More connection.<br />Less noise.</span></div>
      </section>
      <section id="features" className="landing-features" aria-labelledby="features-heading">
        <div className="ape-chat__eyebrow">Your corner of the chain</div>
        <h2 id="features-heading">Built around your conversations.</h2>
        <div className="landing-feature-grid">
          {features.map(({ icon: Icon, title, description }) => <article key={title}>
            <Icon size={23} aria-hidden="true" /><h3>{title}</h3><p>{description}</p>
          </article>)}
        </div>
      </section>
      <section className="landing-developers">
        <div><span className="ape-chat__eyebrow">For the ecosystem</span><h2>Make the next connection.</h2><p>Building something on ApeChain? Explore the tools for adding conversations to your experience.</p></div>
        <a href="/docs" className="ape-chat__profile-action holo-border" data-testid="button-view-docs">Explore the API <ArrowRight size={17} /></a>
      </section>
    </main>
    <footer className="landing-footer"><ChatBrand /><span>Built on ApeChain. Made for your people.</span><a href="/docs">API documentation</a><a href="https://apechain.com" target="_blank" rel="noreferrer">ApeChain.com <ArrowRight size={13} /></a></footer>
    <ProfileModal isOpen={showProfileSetup} onClose={() => { setShowProfileSetup(false); navigate("/messenger"); }} isInitialSetup />
  </div>;
}
