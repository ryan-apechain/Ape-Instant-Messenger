import { useDisconnect, useAccount } from "wagmi";
import { useNativeGlyphConnection } from "@use-glyph/sdk-react";
import { LogOut, Wallet } from "lucide-react";
import { RetroButton } from "@/components/retro/RetroButton";
import { useAuth } from "@/contexts/AuthContext";
import { cn } from "@/lib/utils";

interface WalletConnectButtonProps {
  className?: string;
  size?: "sm" | "lg";
  testIdSuffix?: string;
}

export function WalletConnectButton({ className, size = "sm", testIdSuffix }: WalletConnectButtonProps) {
  const { address, isConnected, isConnecting: isPending } = useAccount();
  const { connect } = useNativeGlyphConnection();
  const { disconnect } = useDisconnect();
  const { user, logout } = useAuth();

  const handleDisconnect = () => {
    logout();
    disconnect();
  };

  const handleConnect = () => {
    connect();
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
      data-testid={testIdSuffix ? `button-connect-wallet-${testIdSuffix}` : "button-connect-wallet"}
    >
      <Wallet className="w-3 h-3" />
      {isPending ? "Signing in..." : "Sign in to Chat"}
    </RetroButton>
  );
}
