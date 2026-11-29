import { useState } from "react";
import { Coins, Wallet, ArrowRight, Check } from "lucide-react";
import { useAccount, useBalance, useSendTransaction, usePublicClient } from "wagmi";
import { parseEther, formatEther } from "viem";
import { apeChain } from "@/lib/wagmi";
import { useMutation } from "@tanstack/react-query";
import { RetroWindow } from "@/components/retro/RetroWindow";
import { RetroButton } from "@/components/retro/RetroButton";
import { RetroInput } from "@/components/retro/RetroInput";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { useAuth } from "@/contexts/AuthContext";
import { useTheme } from "@/contexts/ThemeContext";
import { useToast } from "@/hooks/use-toast";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { cn } from "@/lib/utils";
import type { User } from "@shared/schema";

interface TipModalProps {
  isOpen: boolean;
  onClose: () => void;
  recipient: User | null;
  conversationId?: string;
}

const presetAmounts = ["0.001", "0.01", "0.1", "1"];

export function TipModal({ isOpen, onClose, recipient, conversationId }: TipModalProps) {
  const { user } = useAuth();
  const { theme } = useTheme();
  const { toast } = useToast();
  const isDark = theme === "dark";
  const { address } = useAccount();
  const publicClient = usePublicClient({ chainId: apeChain.id });
  const [amount, setAmount] = useState("0.01");
  const [txStatus, setTxStatus] = useState<"idle" | "pending" | "success" | "error">("idle");

  const { data: balance } = useBalance({
    address,
    chainId: apeChain.id,
  });

  const { sendTransaction, isPending: isSending } = useSendTransaction();

  const recordTipMutation = useMutation({
    mutationFn: async (txHash: string) => {
      const res = await apiRequest("POST", "/api/tips", {
        recipientId: recipient?.id,
        tokenType: "native",
        amount,
        txHash,
        conversationId,
      });
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/conversations"] });
    },
  });

  const handleSendTip = async () => {
    if (!recipient?.walletAddress || !amount) return;

    try {
      setTxStatus("pending");
      sendTransaction(
        {
          chainId: apeChain.id,
          to: recipient.walletAddress as `0x${string}`,
          value: parseEther(amount),
        },
        {
          onSuccess: async (hash) => {
            try {
              if (!publicClient) throw new Error("ApeChain connection unavailable");
              await publicClient.waitForTransactionReceipt({ hash, confirmations: 2 });
              await recordTipMutation.mutateAsync(hash);
              setTxStatus("success");
              toast({
                title: "Tip confirmed!",
                description: `You sent ${amount} APE to ${recipient.username}`,
              });
              setTimeout(() => {
                onClose();
                setTxStatus("idle");
              }, 2000);
            } catch {
              setTxStatus("error");
              toast({
                title: "Tip not recorded",
                description: `Your transaction was submitted (${hash}). Confirmation could not be recorded. Check the explorer before sending again.`,
                variant: "destructive",
              });
            }
          },
          onError: (error) => {
            setTxStatus("error");
            toast({
              title: "Transaction failed",
              description: error.message || "Failed to send tip",
              variant: "destructive",
            });
          },
        }
      );
    } catch (error: any) {
      setTxStatus("error");
      toast({
        title: "Error",
        description: error.message || "Failed to send tip",
        variant: "destructive",
      });
    }
  };

  const getInitials = (username?: string | null) => {
    if (!username) return "?";
    return username.slice(0, 2).toUpperCase();
  };

  if (!isOpen || !recipient) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50">
      <RetroWindow
        title="Send Crypto Tip"
        onClose={onClose}
        className="w-full max-w-sm animate-pop-in"
      >
        <div className={cn(
          "p-4 space-y-4",
          isDark ? "bg-[#2a2a2a]" : "bg-[#f5f5f5]"
        )}>
          <div className="flex items-center justify-center gap-4">
            <div className="text-center">
              <Avatar 
                className="w-12 h-12 mx-auto border-2 border-border"
                isNftVerified={!!user?.nftPfpContract}
              >
                <AvatarImage src={user?.profilePicture || undefined} />
                <AvatarFallback className="text-sm bg-muted">
                  {getInitials(user?.username)}
                </AvatarFallback>
              </Avatar>
              <div className="text-[10px] mt-1 font-bold truncate max-w-[80px]">
                {user?.username}
              </div>
            </div>
            <ArrowRight className="w-6 h-6 text-aim-yellow" />
            <div className="text-center">
              <Avatar 
                className="w-12 h-12 mx-auto border-2 border-aim-yellow"
                isNftVerified={!!recipient.nftPfpContract}
              >
                <AvatarImage src={recipient.profilePicture || undefined} />
                <AvatarFallback className="text-sm bg-muted">
                  {getInitials(recipient.username)}
                </AvatarFallback>
              </Avatar>
              <div className="text-[10px] mt-1 font-bold truncate max-w-[80px]">
                {recipient.username}
              </div>
            </div>
          </div>

          {txStatus === "success" ? (
            <div className="flex flex-col items-center py-6">
              <div className="w-16 h-16 rounded-full bg-status-online/20 flex items-center justify-center mb-3 animate-coin-flip">
                <Coins className="w-8 h-8 text-aim-yellow" />
              </div>
              <div className="text-sm font-bold text-status-online">Tip Sent!</div>
              <div className="text-xs text-muted-foreground">
                {amount} APE sent to {recipient.username}
              </div>
            </div>
          ) : (
            <>
              <div className={cn(
                "p-3 border-2 space-y-2",
                isDark ? "bg-[#1a1a1a] border-[#404040]" : "bg-white border-[#c0c0c0]"
              )}>
                <div className="flex items-center justify-between text-xs">
                  <span className="text-muted-foreground">Your Balance</span>
                  <span className="font-bold flex items-center gap-1">
                    <Wallet className="w-3 h-3" />
                    {balance ? formatEther(balance.value).slice(0, 8) : "0"} APE
                  </span>
                </div>
              </div>

              <div>
                <label className="text-[10px] font-bold uppercase text-muted-foreground mb-1 block">
                  Amount (APE)
                </label>
                <RetroInput
                  type="number"
                  step="0.001"
                  min="0"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  placeholder="0.01"
                  data-testid="input-tip-amount"
                />
                <div className="flex gap-1 mt-2">
                  {presetAmounts.map((preset) => (
                    <RetroButton
                      key={preset}
                      size="sm"
                      variant={amount === preset ? "primary" : "default"}
                      onClick={() => setAmount(preset)}
                      className="flex-1"
                      data-testid={`button-preset-${preset}`}
                    >
                      {preset}
                    </RetroButton>
                  ))}
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <RetroButton variant="default" onClick={onClose} data-testid="button-cancel-tip">
                  Cancel
                </RetroButton>
                <RetroButton
                  variant="primary"
                  onClick={handleSendTip}
                  disabled={isSending || txStatus === "pending" || !amount || parseFloat(amount) <= 0}
                  data-testid="button-send-tip"
                >
                  {isSending || txStatus === "pending" ? (
                    "Sending..."
                  ) : (
                    <>
                      <Coins className="w-4 h-4" />
                      Send Tip
                    </>
                  )}
                </RetroButton>
              </div>
            </>
          )}
        </div>
      </RetroWindow>
    </div>
  );
}
