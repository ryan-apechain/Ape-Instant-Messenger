import { useState, useEffect } from "react";
import { useRoute, useLocation } from "wouter";
import { useQuery, useMutation } from "@tanstack/react-query";
import { Shield, Lock, Users, AlertCircle, Check, Wallet } from "lucide-react";
import { RetroWindow } from "@/components/retro/RetroWindow";
import { RetroButton } from "@/components/retro/RetroButton";
import { WalletConnectButton } from "@/components/WalletConnectButton";
import { useAuth } from "@/contexts/AuthContext";
import { useTheme } from "@/contexts/ThemeContext";
import { cn } from "@/lib/utils";
import { apiRequest, queryClient, getQueryFn } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";

interface InviteInfo {
  id: string;
  name: string;
  inviteCode: string;
  memberCount: number;
  tokenGate: {
    contractAddress: string;
    tokenStandard: string;
    tokenId?: string;
    minBalance: string;
    tokenName?: string;
    tokenSymbol?: string;
  };
}

export default function Invite() {
  const [, params] = useRoute("/invite/:code");
  const [, setLocation] = useLocation();
  const { user, isAuthenticated } = useAuth();
  const { theme } = useTheme();
  const { toast } = useToast();
  const isDark = theme === "dark";
  const inviteCode = params?.code;

  const { data: inviteInfo, isLoading, error } = useQuery<InviteInfo>({
    queryKey: ["/api/invite", inviteCode],
    queryFn: async () => {
      const response = await fetch(`/api/invite/${inviteCode}`);
      if (!response.ok) {
        const data = await response.json();
        throw new Error(data.error || "Invalid invite");
      }
      return response.json();
    },
    enabled: !!inviteCode,
    retry: false,
  });

  const joinMutation = useMutation({
    mutationFn: async () => {
      const response = await apiRequest("POST", `/api/invite/${inviteCode}/join`, {});
      if (!response.ok) {
        const data = await response.json();
        throw new Error(data.error || "Failed to join chat");
      }
      return response.json();
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ["/api/conversations"] });
      toast({
        title: "Joined successfully!",
        description: `Welcome to ${inviteInfo?.name}`,
      });
      setLocation(`/messenger?conversation=${data.id}`);
    },
    onError: (error: Error) => {
      toast({
        title: "Cannot join chat",
        description: error.message,
        variant: "destructive",
      });
    },
  });

  const formatAddress = (address: string) => {
    return `${address.slice(0, 6)}...${address.slice(-4)}`;
  };

  const formatBalance = (balance: string, standard: string) => {
    if (standard === "erc20") {
      const num = BigInt(balance);
      if (num >= BigInt("1000000000000000000")) {
        return `${(Number(num) / 1e18).toLocaleString()} tokens`;
      }
      return `${balance} (raw units)`;
    }
    return `${balance} NFT${balance !== "1" ? "s" : ""}`;
  };

  if (isLoading) {
    return (
      <div className={cn(
        "min-h-screen flex items-center justify-center",
        isDark ? "bg-[#0a0a0a]" : "bg-[#c0c0c0]"
      )}>
        <RetroWindow title="Loading..." className="w-[400px]">
          <div className="p-8 text-center">
            <div className="animate-pulse text-muted-foreground">
              Loading invite information...
            </div>
          </div>
        </RetroWindow>
      </div>
    );
  }

  if (error || !inviteInfo) {
    return (
      <div className={cn(
        "min-h-screen flex items-center justify-center",
        isDark ? "bg-[#0a0a0a]" : "bg-[#c0c0c0]"
      )}>
        <RetroWindow 
          title="Invalid Invite" 
          icon={<AlertCircle className="w-4 h-4" />}
          className="w-[400px]"
        >
          <div className="p-6 text-center">
            <AlertCircle className="w-12 h-12 mx-auto mb-4 text-destructive" />
            <h3 className="font-bold text-lg mb-2">Invalid Invite Link</h3>
            <p className="text-sm text-muted-foreground mb-4">
              This invite link is invalid or has expired.
            </p>
            <RetroButton onClick={() => setLocation("/")} data-testid="button-go-home">
              Go to Home
            </RetroButton>
          </div>
        </RetroWindow>
      </div>
    );
  }

  return (
    <div className={cn(
      "min-h-screen flex items-center justify-center p-4",
      isDark ? "bg-[#0a0a0a]" : "bg-[#c0c0c0]"
    )}>
      <RetroWindow 
        title="Join Token-Gated Chat"
        icon={<Shield className="w-4 h-4" />}
        className="w-[450px] max-w-full"
      >
        <div className="flex flex-col gap-4 p-4">
          <div className="text-center">
            <div className={cn(
              "w-16 h-16 mx-auto mb-3 rounded-full flex items-center justify-center",
              "bg-aim-blue/20"
            )}>
              <Lock className="w-8 h-8 text-aim-blue" />
            </div>
            <h2 className="font-bold text-xl mb-1">{inviteInfo.name}</h2>
            <p className="text-sm text-muted-foreground">Token-Gated Group Chat</p>
          </div>

          <div className={cn(
            "p-4 rounded border-2",
            isDark ? "border-[#404040] bg-[#1a1a1a]" : "border-[#808080] bg-white"
          )}>
            <h4 className="text-xs font-bold mb-3 flex items-center gap-2">
              <Shield className="w-4 h-4" />
              Access Requirements
            </h4>
            <div className="space-y-2 text-sm">
              <div className="flex justify-between items-start gap-2">
                <span className="text-muted-foreground">Token:</span>
                <span className="font-mono text-xs text-right">
                  {inviteInfo.tokenGate.tokenName || formatAddress(inviteInfo.tokenGate.contractAddress)}
                  {inviteInfo.tokenGate.tokenSymbol && (
                    <span className="text-muted-foreground ml-1">
                      ({inviteInfo.tokenGate.tokenSymbol})
                    </span>
                  )}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Type:</span>
                <span className="uppercase text-xs font-medium">
                  {inviteInfo.tokenGate.tokenStandard}
                </span>
              </div>
              {inviteInfo.tokenGate.tokenId && (
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Token ID:</span>
                  <span className="font-mono text-xs">{inviteInfo.tokenGate.tokenId}</span>
                </div>
              )}
              <div className="flex justify-between">
                <span className="text-muted-foreground">Required:</span>
                <span>
                  {formatBalance(inviteInfo.tokenGate.minBalance, inviteInfo.tokenGate.tokenStandard)}
                </span>
              </div>
            </div>
          </div>

          {!isAuthenticated ? (
            <div className="text-center">
              <p className="text-sm text-muted-foreground mb-3">
                Connect your wallet to verify token ownership
              </p>
              <WalletConnectButton className="w-full" />
            </div>
          ) : (
            <div className="space-y-3">
              <div className={cn(
                "p-3 rounded border-2 flex items-center gap-3",
                isDark ? "border-green-500/30 bg-green-500/10" : "border-green-500/30 bg-green-500/5"
              )}>
                <Wallet className="w-5 h-5 text-green-500" />
                <div className="flex-1 min-w-0">
                  <div className="text-xs text-muted-foreground">Connected as</div>
                  <div className="font-mono text-xs truncate">
                    {user?.walletAddress}
                  </div>
                </div>
                <Check className="w-5 h-5 text-green-500" />
              </div>

              <RetroButton
                className="w-full"
                onClick={() => joinMutation.mutate()}
                disabled={joinMutation.isPending}
                data-testid="button-join-chat"
              >
                {joinMutation.isPending ? (
                  "Verifying ownership..."
                ) : (
                  <>
                    <Users className="w-4 h-4 mr-2" />
                    Join Chat
                  </>
                )}
              </RetroButton>

              <p className="text-xs text-center text-muted-foreground">
                Your token ownership will be verified on ApeChain
                {" "}(including linked wallets via Glyph)
              </p>
            </div>
          )}
        </div>
      </RetroWindow>
    </div>
  );
}
