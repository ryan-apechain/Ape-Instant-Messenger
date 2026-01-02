import { useEffect, useState } from "react";
import { useLocation } from "wouter";
import { MessageCircle, Users, Coins, Lock, Code, ChevronRight, Shield, Mic, Timer, BarChart3, Palette, Bell } from "lucide-react";
import { useAccount } from "wagmi";
import { RetroButton } from "@/components/retro/RetroButton";
import { RetroWindow } from "@/components/retro/RetroWindow";
import { ApeIcon, AIMIcon } from "@/components/retro/AIMIcon";
import { ThemeToggle } from "@/components/ThemeToggle";
import { WalletConnectButton } from "@/components/WalletConnectButton";
import { ProfileModal } from "@/components/ProfileModal";
import { useAuth } from "@/contexts/AuthContext";
import { useTheme } from "@/contexts/ThemeContext";
import { cn } from "@/lib/utils";

const features = [
  {
    icon: MessageCircle,
    title: "Instant Messaging",
    description: "Chat with friends in real-time with rich text formatting, emojis, GIFs, and Otherside Feels stickers",
  },
  {
    icon: Users,
    title: "Buddy Lists",
    description: "Organize your friends into custom categories with suggested buddies and user discovery",
  },
  {
    icon: Coins,
    title: "Crypto Tipping",
    description: "Send APE crypto tips directly in your conversations on ApeChain",
  },
  {
    icon: Lock,
    title: "Web3 Native",
    description: "Sign in with your wallet and use NFT profile pictures - no passwords needed",
  },
  {
    icon: Shield,
    title: "Token-Gated Chats",
    description: "Create exclusive group chats requiring ERC20, ERC721, or ERC1155 token ownership",
  },
  {
    icon: Mic,
    title: "Voice Messages",
    description: "Record and send voice notes with waveform visualization",
  },
  {
    icon: Timer,
    title: "Ephemeral Messages",
    description: "Send disappearing messages that auto-delete after a set time",
  },
  {
    icon: BarChart3,
    title: "Polls & Reactions",
    description: "Create polls in chats and react to messages with emoji reactions",
  },
  {
    icon: Palette,
    title: "Custom Themes",
    description: "Personalize your chat with custom colors, bubbles, and notification sounds",
  },
  {
    icon: Bell,
    title: "Scheduled Messages",
    description: "Schedule messages to be sent at a specific time",
  },
];

const testimonials = [
  {
    username: "CryptoKing99",
    message: "This takes me back to 2003! But now I can tip my friends in APE",
    time: "3:42 PM",
  },
  {
    username: "DegenApe",
    message: "The away messages are giving me serious nostalgia vibes",
    time: "5:17 PM",
  },
  {
    username: "NFTCollector",
    message: "Love that I can flex my NFT PFP in the chat window!",
    time: "7:23 PM",
  },
];

export default function Landing() {
  const [, navigate] = useLocation();
  const { isAuthenticated, user, loginPending } = useAuth();
  const { theme } = useTheme();
  const isDark = theme === "dark";
  const [showProfileSetup, setShowProfileSetup] = useState(false);
  const [hasNavigated, setHasNavigated] = useState(false);

  // Navigate to messenger when authenticated with complete profile
  useEffect(() => {
    if (hasNavigated) return;
    
    if (isAuthenticated && user) {
      if (user.isProfileComplete) {
        setHasNavigated(true);
        navigate("/messenger");
      } else {
        setShowProfileSetup(true);
      }
    } else {
      setShowProfileSetup(false);
    }
  }, [isAuthenticated, user, loginPending, navigate, hasNavigated]);

  const handleProfileComplete = () => {
    setShowProfileSetup(false);
    navigate("/messenger");
  };

  return (
    <div className={cn(
      "min-h-screen",
      isDark
        ? "bg-[#002787]"
        : "bg-[#0054FA]"
    )}>
      <header className={cn(
        "fixed top-0 left-0 right-0 z-50 border-b-2",
        isDark
          ? "bg-[#000000]/95 backdrop-blur border-[#142B99]"
          : "bg-[#E2F0FF]/95 backdrop-blur border-[#1D3FE7]"
      )}>
        <div className="max-w-6xl mx-auto px-4 py-2 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            <ApeIcon size="md" />
            <div>
              <h1 className={cn(
                "text-sm font-bold",
                isDark ? "text-white" : "text-black"
              )}>
                Ape Instant Messenger
              </h1>
              <p className={cn(
                "text-[10px]",
                isDark ? "text-white/60" : "text-black/60"
              )}>Ape into Chats with Friends</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <ThemeToggle />
            <RetroButton
              variant="ghost"
              size="sm"
              onClick={() => navigate("/docs")}
              data-testid="link-docs"
            >
              <Code className="w-3 h-3" />
              API Docs
            </RetroButton>
            <WalletConnectButton testIdSuffix="header" />
          </div>
        </div>
      </header>
      <main className="pt-20">
        <section className="max-w-4xl mx-auto px-4 py-16 text-center">
          <div className="mb-8 flex justify-center">
            <div className={cn(
              "relative p-6 rounded-none",
              isDark ? "bg-[#000000]" : "bg-[#E2F0FF]"
            )}>
              <ApeIcon size="xl" className="mx-auto" />
              <div className="absolute -bottom-2 -right-2">
                <AIMIcon size="md" animated />
              </div>
            </div>
          </div>

          <h2 className={cn(
            "text-3xl md:text-5xl font-headline font-black mb-4 tracking-tight",
            "text-white drop-shadow-lg"
          )}>Messaging, Reimagined. Bring Chat Back to the Future</h2>
          <div className={cn(
            "text-lg mb-8 max-w-2xl mx-auto text-center",
            "text-white/80"
          )}>
            <p className="mb-4">Remember the golden era of instant messaging?</p>
            <ul className="space-y-1">
              <li>Just you & your friends - no algos, no ads, no noise.</li>
              <li>Real connection, real conversations.</li>
              <li>Private & secure.</li>
            </ul>
          </div>

          <div className="flex flex-col sm:flex-row items-center justify-center gap-4 mb-12">
            <WalletConnectButton testIdSuffix="hero" size="lg" />
            <RetroButton
              variant="default"
              size="lg"
              className={isDark ? "bg-[#000000] hover:bg-[#000000]/90 border-[#333333]" : "bg-[#E2F0FF] hover:bg-[#E2F0FF]/90 border-[#1D3FE7] text-black"}
              onClick={() => {
                const featuresSection = document.getElementById("features");
                featuresSection?.scrollIntoView({ behavior: "smooth" });
              }}
              data-testid="button-learn-more"
            >
              Learn More
              <ChevronRight className="w-4 h-4" />
            </RetroButton>
          </div>

          <RetroWindow
            title="Demo Chat - 90s Vibes"
            className="max-w-md mx-auto text-left"
            showControls={false}
          >
            <div className="p-4 bg-[#002787]">
              <div className="space-y-3">
                <div className="flex gap-2">
                  <div className="px-3 py-2 rounded-sm max-w-[80%] bg-[#E2F0FF] text-black">
                    <div className="text-[10px] font-bold mb-0.5">CryptoFren</div>
                    <div className="text-xs">yo check out my new NFT!</div>
                  </div>
                </div>
                <div className="flex gap-2 justify-end">
                  <div className={cn("px-3 py-2 rounded-sm max-w-[80%]", isDark ? "bg-[#000000]" : "bg-[#E2F0FF] text-black")}>
                    <div className="text-[10px] font-bold mb-0.5">You</div>
                    <div className="text-xs">that's fire! sending you a tip</div>
                    <div className="flex items-center gap-1 mt-1 text-[10px] bg-gradient-to-r from-[#FF7CF5] via-[#B15DFF] via-[#00D4FF] to-[#00FFC2] bg-clip-text text-transparent">
                      <Coins className="w-3 h-3 text-[#B15DFF]" />
                      <span>10 APE sent</span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </RetroWindow>
        </section>

        <section id="features" className={cn(
          "py-16",
          isDark ? "bg-[#000000]" : "bg-[#E2F0FF]"
        )}>
          <div className="max-w-4xl mx-auto px-4">
            <h3 className={cn("text-2xl md:text-3xl font-headline font-bold text-center mb-12 tracking-tight", isDark ? "text-white" : "text-[#000000]")}>Everything You Love About Messaging, and More</h3>
            <div className="grid md:grid-cols-2 gap-6">
              {features.map((feature) => (
                <RetroWindow
                  key={feature.title}
                  title={feature.title}
                  showControls={false}
                  className="h-full"
                >
                  <div className="p-4 flex gap-4 bg-[#002787] h-full">
                    <div className={cn("w-12 h-12 flex-shrink-0 flex items-center justify-center rounded-none", isDark ? "bg-[#000000]" : "bg-[#E2F0FF]")}>
                      <feature.icon className="w-6 h-6 text-[#B15DFF]" />
                    </div>
                    <div>
                      <h4 className="font-bold text-sm mb-1 text-white">{feature.title}</h4>
                      <p className="text-xs text-white/80">
                        {feature.description}
                      </p>
                    </div>
                  </div>
                </RetroWindow>
              ))}
            </div>
          </div>
        </section>

        <section className="py-16">
          <div className="max-w-4xl mx-auto px-4">
            <h3 className="text-2xl md:text-3xl font-headline font-bold text-center text-white mb-12 tracking-tight">
              What People Are Saying
            </h3>
            <div className="space-y-4 max-w-md mx-auto">
              {testimonials.map((t, i) => (
                <div
                  key={i}
                  className="flex gap-3 p-4 rounded-none bg-[#E2F0FF] text-black"
                >
                  <div className="w-10 h-10 rounded-none flex items-center justify-center flex-shrink-0 bg-[#002787] text-white">
                    <span className="text-sm font-bold">
                      {t.username.slice(0, 2).toUpperCase()}
                    </span>
                  </div>
                  <div className="flex-1">
                    <div className="flex items-center gap-2 mb-1">
                      <span className="text-xs font-bold text-black">{t.username}</span>
                      <span className="text-[10px] text-black/50">{t.time}</span>
                    </div>
                    <p className="text-xs text-black/80">{t.message}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section className={cn(
          "py-16",
          isDark ? "bg-[#000000]" : "bg-[#E2F0FF]"
        )}>
          <div className="max-w-4xl mx-auto px-4 text-center">
            <h3 className={cn("text-2xl md:text-3xl font-headline font-bold text-center mb-12 tracking-tight", isDark ? "text-white" : "text-[#000000]")}>
              For Developers
            </h3>
            <p className={cn("text-lg mb-8 max-w-2xl mx-auto", isDark ? "text-white/80" : "text-[#000000]/80")}>
              Integrate Ape IM into your ApeChain dApp with our simple SDK. 
              Add native chat to your application in minutes.
            </p>
            <RetroButton
              variant="primary"
              size="lg"
              onClick={() => navigate("/docs")}
              data-testid="button-view-docs"
            >
              <Code className="w-4 h-4" />
              View API Documentation
            </RetroButton>
          </div>
        </section>
      </main>
      <footer className={cn(
        "py-8 border-t-2",
        isDark
          ? "bg-[#0a0a0a] border-[#404040]"
          : "bg-[#E2F0FF] border-[#1D3FE7]"
      )}>
        <div className="max-w-4xl mx-auto px-4 text-center">
          <div className="flex items-center justify-center gap-2 mb-4">
            <ApeIcon size="sm" />
            <span className={cn("text-xs font-bold", isDark ? "text-white" : "text-[#000000]")}>Ape Instant Messenger</span>
          </div>
          <p className={cn("text-[10px]", isDark ? "text-white/60" : "text-[#000000]/60")}>
            Built on ApeChain with Web3 Identity
          </p>
          <div className="flex items-center justify-center gap-4 mt-4">
            <a href="#" className={cn("text-[10px] underline", isDark ? "text-white/60 hover:text-white" : "text-[#000000]/60 hover:text-[#000000]")}>
              Terms of Service
            </a>
            <a href="#" className={cn("text-[10px] underline", isDark ? "text-white/60 hover:text-white" : "text-[#000000]/60 hover:text-[#000000]")}>
              Privacy Policy
            </a>
            <a href="/docs" className={cn("text-[10px] underline", isDark ? "text-white/60 hover:text-white" : "text-[#000000]/60 hover:text-[#000000]")}>
              API Documentation
            </a>
          </div>
        </div>
      </footer>
      {/* Profile setup modal for new users */}
      <ProfileModal
        isOpen={showProfileSetup}
        onClose={handleProfileComplete}
        isInitialSetup={true}
      />
    </div>
  );
}
