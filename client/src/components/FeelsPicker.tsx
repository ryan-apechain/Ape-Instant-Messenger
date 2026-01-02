import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { X, Sparkles, ExternalLink } from "lucide-react";
import { RetroWindow } from "@/components/retro/RetroWindow";
import { RetroButton } from "@/components/retro/RetroButton";
import { useTheme } from "@/contexts/ThemeContext";
import { cn } from "@/lib/utils";
import { getQueryFn } from "@/lib/queryClient";

interface Feel {
  tokenId: number;
  name: string;
  description?: string;
  imageUrl: string;
  animationUrl?: string;
  balance: number;
}

interface FeelsResponse {
  owned: Feel[];
  available: Feel[];
  contractAddress: string;
}

interface FeelsPickerProps {
  isOpen: boolean;
  onClose: () => void;
  onSelectFeel: (feel: Feel) => void;
}

export function FeelsPicker({ isOpen, onClose, onSelectFeel }: FeelsPickerProps) {
  const { theme } = useTheme();
  const isDark = theme === "dark";
  const [activeTab, setActiveTab] = useState<"owned" | "all">("owned");

  const { data: feelsData, isLoading } = useQuery<FeelsResponse>({
    queryKey: ["/api/feels"],
    queryFn: getQueryFn({ on401: "returnNull" }),
    enabled: isOpen,
    staleTime: 60000, // 1 minute
  });

  const owned = feelsData?.owned || [];
  const available = feelsData?.available || [];

  const handleSelectFeel = (feel: Feel) => {
    onSelectFeel(feel);
    onClose();
  };

  if (!isOpen) return null;

  return (
    <div className="absolute bottom-full left-0 mb-2 z-50 animate-pop-in">
      <RetroWindow
        title="Feels Stickers"
        onClose={onClose}
        className="w-72"
      >
        <div className={cn(
          "p-2",
          isDark ? "bg-[#2a2a2a]" : "bg-[#f5f5f5]"
        )}>
          <div className="flex gap-1 mb-2">
            <RetroButton
              size="sm"
              onClick={() => setActiveTab("owned")}
              className={cn(
                "flex-1 text-xs",
                activeTab === "owned" && "bg-aim-blue text-white"
              )}
              data-testid="button-feels-owned"
            >
              <Sparkles className="w-3 h-3 mr-1" />
              My Feels ({owned.length})
            </RetroButton>
            <RetroButton
              size="sm"
              onClick={() => setActiveTab("all")}
              className={cn(
                "flex-1 text-xs",
                activeTab === "all" && "bg-aim-blue text-white"
              )}
              data-testid="button-feels-all"
            >
              All Feels
            </RetroButton>
          </div>

          <div className={cn(
            "min-h-[150px] max-h-[200px] overflow-y-auto border-2 retro-scrollbar p-2",
            isDark
              ? "bg-[#1a1a1a] border-t-[#1a1a1a] border-l-[#1a1a1a] border-b-[#404040] border-r-[#404040]"
              : "bg-white border-t-[#808080] border-l-[#808080] border-b-white border-r-white"
          )}>
            {isLoading ? (
              <div className="flex items-center justify-center h-[150px] text-xs text-muted-foreground">
                Loading Feels...
              </div>
            ) : activeTab === "owned" ? (
              owned.length === 0 ? (
                <div className="flex flex-col items-center justify-center h-[150px] text-xs text-muted-foreground gap-2 text-center p-2">
                  <Sparkles className="w-8 h-8 opacity-50" />
                  <span>You don't own any Feels yet!</span>
                  <a
                    href="https://docs.otherside.xyz/documentation/odk-plugin/emotes/feels"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-aim-blue hover:underline flex items-center gap-1"
                  >
                    Learn how to get Feels
                    <ExternalLink className="w-3 h-3" />
                  </a>
                </div>
              ) : (
                <div className="grid grid-cols-3 gap-2">
                  {owned.map((feel) => (
                    <button
                      key={feel.tokenId}
                      onClick={() => handleSelectFeel(feel)}
                      className={cn(
                        "p-1 rounded border-2 transition-all",
                        isDark
                          ? "border-transparent hover:border-aim-blue bg-[#2a2a2a]"
                          : "border-transparent hover:border-aim-blue bg-gray-100"
                      )}
                      title={feel.name}
                      data-testid={`button-feel-${feel.tokenId}`}
                    >
                      <img
                        src={feel.imageUrl}
                        alt={feel.name}
                        className="w-full aspect-square object-contain"
                        loading="lazy"
                      />
                    </button>
                  ))}
                </div>
              )
            ) : (
              <div className="grid grid-cols-3 gap-2">
                {available.map((feel) => {
                  const isOwned = owned.some((o) => o.tokenId === feel.tokenId);
                  return (
                    <button
                      key={feel.tokenId}
                      onClick={() => isOwned && handleSelectFeel(feel)}
                      disabled={!isOwned}
                      className={cn(
                        "p-1 rounded border-2 transition-all relative",
                        isOwned
                          ? isDark
                            ? "border-transparent hover:border-aim-blue bg-[#2a2a2a]"
                            : "border-transparent hover:border-aim-blue bg-gray-100"
                          : "opacity-50 cursor-not-allowed border-transparent",
                        isDark ? "bg-[#2a2a2a]" : "bg-gray-100"
                      )}
                      title={isOwned ? feel.name : `${feel.name} (Not Owned)`}
                      data-testid={`button-feel-preview-${feel.tokenId}`}
                    >
                      <img
                        src={feel.imageUrl}
                        alt={feel.name}
                        className="w-full aspect-square object-contain"
                        loading="lazy"
                      />
                      {!isOwned && (
                        <div className="absolute inset-0 flex items-center justify-center bg-black/30 rounded text-[8px] text-white">
                          Locked
                        </div>
                      )}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          <div className="mt-2 text-[10px] text-muted-foreground text-center">
            Feels are ERC1155 tokens on ApeChain
          </div>
        </div>
      </RetroWindow>
    </div>
  );
}

export type { Feel };
