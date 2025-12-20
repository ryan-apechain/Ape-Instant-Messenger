import { useDisconnect, useAccount, useConnect } from "wagmi";
import { LogOut, Wallet, AlertCircle } from "lucide-react";
import { RetroButton } from "@/components/retro/RetroButton";
import { useAuth } from "@/contexts/AuthContext";
import { cn } from "@/lib/utils";
import { useToast } from "@/hooks/use-toast";

interface WalletConnectButtonProps {
  className?: string;
  size?: "sm" | "lg";
  testIdSuffix?: string;
}

export function WalletConnectButton({ className, size = "sm", testIdSuffix }: WalletConnectButtonProps) {
  const { address, isConnected } = useAccount();
  const { connectors, connect, isPending, error } = useConnect();
  const { disconnect } = useDisconnect();
  const { user, logout } = useAuth();
  const { toast } = useToast();

  const handleDisconnect = () => {
    logout();
    disconnect();
  };

  const hasInjectedWallet = typeof window !== 'undefined' && (window as any).ethereum;

  const handleConnect = () => {
    if (!hasInjectedWallet) {
      toast({
        title: "No Wallet Detected",
        description: "Please install MetaMask or another Web3 wallet to connect.",
        variant: "destructive",
      });
      return;
    }

    const connector = connectors[0];
    if (connector) {
      connect({ connector }, {
        onError: (err) => {
          toast({
            title: "Connection Failed",
            description: err.message || "Failed to connect wallet. Please try again.",
            variant: "destructive",
          });
        }
      });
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
      data-testid={testIdSuffix ? `button-connect-wallet-${testIdSuffix}` : "button-connect-wallet"}
    >
      <Wallet className="w-3 h-3" />
      {isPending ? "Connecting..." : "Connect Wallet"}
    </RetroButton>
  );
}
