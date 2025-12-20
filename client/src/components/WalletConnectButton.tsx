import { useDisconnect, useAccount, useConnect } from "wagmi";
import { LogOut, Wallet } from "lucide-react";
import { RetroButton } from "@/components/retro/RetroButton";
import { useAuth } from "@/contexts/AuthContext";
import { useTheme } from "@/contexts/ThemeContext";
import { cn } from "@/lib/utils";

interface WalletConnectButtonProps {
  className?: string;
  variant?: "default" | "landing";
  size?: "sm" | "lg";
}

export function WalletConnectButton({ className, variant = "default", size = "sm" }: WalletConnectButtonProps) {
  const { address, isConnected } = useAccount();
  const { connectors, connect, isPending } = useConnect();
  const { disconnect } = useDisconnect();
  const { user, logout } = useAuth();
  const { theme } = useTheme();

  const handleDisconnect = () => {
    logout();
    disconnect();
  };

  const handleConnect = () => {
    // Get the glyph connector (should be the first one configured)
    const glyphConnector = connectors[0];
    if (glyphConnector) {
      connect({ connector: glyphConnector });
    }
  };

  if (isConnected && address) {
    return (
      <div className={cn("flex items-center gap-2", className)}>
        <span className="text-xs text-muted-foreground hidden sm:inline">
          {user?.username || `${address.slice(0, 6)}...${address.slice(-4)}`}
        </span>
        <RetroButton
          variant="default"
          size="sm"
          onClick={handleDisconnect}
          data-testid="button-disconnect"
        >
          <LogOut className="w-3 h-3" />
          <span className="hidden sm:inline">Disconnect</span>
        </RetroButton>
      </div>
    );
  }

  return (
    <RetroButton
      variant="primary"
      size={size === "lg" ? "lg" : "sm"}
      onClick={handleConnect}
      disabled={isPending}
      className={className}
      data-testid="button-connect-glyph"
    >
      <Wallet className="w-3 h-3" />
      {isPending ? "Connecting..." : "Connect with Glyph"}
    </RetroButton>
  );
}
