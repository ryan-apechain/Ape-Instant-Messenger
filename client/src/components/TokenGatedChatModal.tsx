import { useState, useEffect } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { Shield, Copy, Check, Lock, Coins, Loader2 } from "lucide-react";
import { parseUnits } from "viem";
import { useToast } from "@/hooks/use-toast";
import { RetroWindow } from "@/components/retro/RetroWindow";
import { RetroButton } from "@/components/retro/RetroButton";
import { RetroInput } from "@/components/retro/RetroInput";
import { useAuth } from "@/contexts/AuthContext";
import { useTheme } from "@/contexts/ThemeContext";
import { cn } from "@/lib/utils";
import { apiRequest, queryClient, getQueryFn } from "@/lib/queryClient";
import type { ConversationWithDetails } from "@shared/schema";

interface TokenGatedChatModalProps {
  isOpen: boolean;
  onClose: () => void;
  onCreated: (conversation: ConversationWithDetails & { inviteLink: string }) => void;
}

type TokenStandard = "erc20" | "erc721" | "erc1155";

interface TokenInfo {
  name: string;
  symbol: string;
  decimals?: number;
}

export function TokenGatedChatModal({ isOpen, onClose, onCreated }: TokenGatedChatModalProps) {
  const { user, sessionToken } = useAuth();
  const { theme } = useTheme();
  const { toast } = useToast();
  const isDark = theme === "dark";
  
  const [chatName, setChatName] = useState("");
  const [contractAddress, setContractAddress] = useState("");
  const [tokenStandard, setTokenStandard] = useState<TokenStandard>("erc20");
  const [tokenId, setTokenId] = useState("");
  const [minBalanceHuman, setMinBalanceHuman] = useState("1");
  const [copied, setCopied] = useState(false);
  const [createdInviteLink, setCreatedInviteLink] = useState<string | null>(null);

  const isValidAddress = /^0x[a-fA-F0-9]{40}$/.test(contractAddress.trim());

  const { data: tokenInfo, isLoading: tokenInfoLoading, error: tokenInfoError } = useQuery<TokenInfo>({
    queryKey: ["/api/tokens/info", contractAddress, tokenStandard],
    queryFn: async () => {
      const response = await fetch(`/api/tokens/info?address=${contractAddress.trim()}&standard=${tokenStandard}`);
      if (!response.ok) {
        throw new Error("Failed to fetch token info");
      }
      return response.json();
    },
    enabled: isOpen && isValidAddress && !!contractAddress,
    retry: 1,
    staleTime: 60000,
  });

  const convertToRawUnits = (humanAmount: string, decimals: number): string => {
    try {
      return parseUnits(humanAmount, decimals).toString();
    } catch {
      return "0";
    }
  };

  const createMutation = useMutation({
    mutationFn: async () => {
      let minBalanceRaw = minBalanceHuman;
      
      if (tokenStandard === "erc20" && tokenInfo?.decimals !== undefined) {
        minBalanceRaw = convertToRawUnits(minBalanceHuman, tokenInfo.decimals);
      }
      
      const response = await apiRequest("POST", "/api/conversations/token-gated", {
        name: chatName.trim(),
        contractAddress: contractAddress.trim(),
        tokenStandard,
        tokenId: tokenStandard !== "erc20" ? tokenId.trim() || undefined : undefined,
        minBalance: minBalanceRaw,
      });
      
      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || "Failed to create token-gated chat");
      }
      return response.json();
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ["/api/conversations"] });
      setCreatedInviteLink(data.inviteLink);
      toast({
        title: "Token-gated chat created",
        description: "Share the invite link with your community!",
      });
      onCreated(data);
    },
    onError: (error: Error) => {
      toast({
        title: "Failed to create chat",
        description: error.message,
        variant: "destructive",
      });
    },
  });

  const handleCopyLink = async () => {
    if (!createdInviteLink) return;
    const fullLink = `${window.location.origin}${createdInviteLink}`;
    await navigator.clipboard.writeText(fullLink);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
    toast({
      title: "Link copied!",
      description: "Share it with token holders to join",
    });
  };

  const handleClose = () => {
    setChatName("");
    setContractAddress("");
    setTokenStandard("erc20");
    setTokenId("");
    setMinBalanceHuman("1");
    setCreatedInviteLink(null);
    onClose();
  };

  const canCreate = chatName.trim() && isValidAddress && (tokenStandard !== "erc20" || tokenInfo);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50">
      <RetroWindow
        title="Create Token-Gated Chat"
        icon={<Shield className="w-4 h-4" />}
        className="w-[420px] max-h-[600px]"
        onClose={handleClose}
      >
        {createdInviteLink ? (
          <div className="flex flex-col gap-4 p-4">
            <div className="flex items-center justify-center">
              <div className={cn(
                "w-16 h-16 rounded-full flex items-center justify-center",
                "bg-green-500/20 text-green-500"
              )}>
                <Check className="w-8 h-8" />
              </div>
            </div>
            <div className="text-center">
              <h3 className="font-bold text-lg mb-1">Chat Created!</h3>
              <p className="text-sm text-muted-foreground">
                Share this link with token holders to join
              </p>
            </div>
            <div className={cn(
              "flex items-center gap-2 p-3 border-2 rounded",
              isDark ? "border-[#404040] bg-[#1a1a1a]" : "border-[#808080] bg-white"
            )}>
              <Lock className="w-4 h-4 flex-shrink-0 text-muted-foreground" />
              <code className="flex-1 text-xs overflow-x-auto whitespace-nowrap">
                {window.location.origin}{createdInviteLink}
              </code>
              <RetroButton
                size="sm"
                variant="ghost"
                onClick={handleCopyLink}
                data-testid="button-copy-invite"
              >
                {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
              </RetroButton>
            </div>
            <div className="flex justify-center pt-2">
              <RetroButton onClick={handleClose} data-testid="button-done">
                Done
              </RetroButton>
            </div>
          </div>
        ) : (
          <div className="flex flex-col gap-3 p-3">
            <div className={cn(
              "p-3 rounded border-2 text-center",
              isDark ? "border-aim-blue/30 bg-aim-blue/10" : "border-aim-blue/30 bg-aim-blue/5"
            )}>
              <Shield className="w-6 h-6 mx-auto mb-2 text-aim-blue" />
              <p className="text-xs text-muted-foreground">
                Create a group chat that requires token ownership to join. 
                Members lose access when they no longer hold the token.
              </p>
            </div>

            <div>
              <label className="text-xs font-medium mb-1 block">Chat Name *</label>
              <RetroInput
                placeholder="e.g., BAYC Holders Only"
                value={chatName}
                onChange={(e) => setChatName(e.target.value)}
                className="w-full"
                data-testid="input-chat-name"
              />
            </div>

            <div>
              <label className="text-xs font-medium mb-1 block">Token Type</label>
              <div className="flex gap-2">
                {(["erc20", "erc721", "erc1155"] as TokenStandard[]).map((standard) => (
                  <button
                    key={standard}
                    onClick={() => setTokenStandard(standard)}
                    className={cn(
                      "flex-1 py-2 px-3 text-xs font-medium border-2 transition-colors rounded",
                      tokenStandard === standard
                        ? "bg-aim-blue text-white border-aim-blue"
                        : isDark
                          ? "border-[#404040] hover:border-[#606060]"
                          : "border-[#808080] hover:border-[#606060]"
                    )}
                    data-testid={`button-token-${standard}`}
                  >
                    <Coins className="w-3 h-3 mx-auto mb-1" />
                    {standard.toUpperCase()}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="text-xs font-medium mb-1 block">Token Contract Address *</label>
              <RetroInput
                placeholder="0x..."
                value={contractAddress}
                onChange={(e) => setContractAddress(e.target.value)}
                className="w-full font-mono text-xs"
                data-testid="input-contract-address"
              />
              {contractAddress && !isValidAddress && (
                <p className="text-xs text-destructive mt-1">Invalid address format</p>
              )}
              {isValidAddress && tokenInfoLoading && (
                <div className="flex items-center gap-2 mt-1 text-xs text-muted-foreground">
                  <Loader2 className="w-3 h-3 animate-spin" />
                  Fetching token info...
                </div>
              )}
              {isValidAddress && tokenInfo && (
                <div className={cn(
                  "mt-2 p-2 rounded border text-xs",
                  isDark ? "border-green-500/30 bg-green-500/10" : "border-green-500/30 bg-green-500/5"
                )}>
                  <span className="text-green-600 dark:text-green-400 font-medium">
                    {tokenInfo.name} ({tokenInfo.symbol})
                  </span>
                  {tokenInfo.decimals !== undefined && (
                    <span className="text-muted-foreground ml-2">
                      {tokenInfo.decimals} decimals
                    </span>
                  )}
                </div>
              )}
              {isValidAddress && tokenInfoError && (
                <p className="text-xs text-yellow-600 dark:text-yellow-400 mt-1">
                  Could not fetch token info - using manual input
                </p>
              )}
            </div>

            {tokenStandard !== "erc20" && (
              <div>
                <label className="text-xs font-medium mb-1 block">
                  Token ID {tokenStandard === "erc1155" ? "*" : "(optional)"}
                </label>
                <RetroInput
                  placeholder="e.g., 1234"
                  value={tokenId}
                  onChange={(e) => setTokenId(e.target.value)}
                  className="w-full"
                  data-testid="input-token-id"
                />
                <p className="text-xs text-muted-foreground mt-1">
                  {tokenStandard === "erc721" 
                    ? "Leave empty to require any NFT from this collection"
                    : "Required for ERC1155 tokens"}
                </p>
              </div>
            )}

            <div>
              <label className="text-xs font-medium mb-1 block">
                Minimum {tokenStandard === "erc20" ? "Tokens" : "NFT Count"}
              </label>
              <RetroInput
                type="text"
                inputMode="decimal"
                placeholder="1"
                value={minBalanceHuman}
                onChange={(e) => setMinBalanceHuman(e.target.value)}
                className="w-full"
                data-testid="input-min-balance"
              />
              {tokenStandard === "erc20" && tokenInfo?.symbol && (
                <p className="text-xs text-muted-foreground mt-1">
                  Minimum {minBalanceHuman || "0"} {tokenInfo.symbol} required to join
                </p>
              )}
              {tokenStandard !== "erc20" && (
                <p className="text-xs text-muted-foreground mt-1">
                  Minimum number of NFTs required
                </p>
              )}
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <RetroButton variant="ghost" onClick={handleClose} data-testid="button-cancel">
                Cancel
              </RetroButton>
              <RetroButton
                onClick={() => createMutation.mutate()}
                disabled={!canCreate || createMutation.isPending}
                data-testid="button-create-gated-chat"
              >
                {createMutation.isPending ? "Creating..." : "Create Gated Chat"}
              </RetroButton>
            </div>
          </div>
        )}
      </RetroWindow>
    </div>
  );
}
