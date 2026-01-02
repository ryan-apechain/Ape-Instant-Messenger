import { useState, useRef, useMemo } from "react";
import { Camera, X, Check, Twitter, Send as Telegram, Mail, Upload, Loader2, Image as ImageIcon, Eye, EyeOff, Link2 } from "lucide-react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useGlyph } from "@use-glyph/sdk-react";
import { RetroWindow } from "@/components/retro/RetroWindow";
import { RetroButton } from "@/components/retro/RetroButton";
import { RetroInput } from "@/components/retro/RetroInput";
import { RetroTextarea } from "@/components/retro/RetroTextarea";
import { StatusIndicator } from "@/components/retro/StatusIndicator";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { useAuth } from "@/contexts/AuthContext";
import { useTheme } from "@/contexts/ThemeContext";
import { useToast } from "@/hooks/use-toast";
import { useUpload } from "@/hooks/use-upload";
import { apiRequest, queryClient, getQueryFn } from "@/lib/queryClient";
import { cn } from "@/lib/utils";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@/components/ui/tabs";

interface ProfileModalProps {
  isOpen: boolean;
  onClose: () => void;
  isInitialSetup?: boolean;
}

type Status = "online" | "away" | "busy" | "offline";

interface NFTAsset {
  contractAddress: string;
  tokenId: string;
  name: string;
  image: string;
  collection: string;
  ownerWallet?: string;
  isLinked?: boolean;
}

export function ProfileModal({ isOpen, onClose, isInitialSetup = false }: ProfileModalProps) {
  const { user, updateUser, walletAddress } = useAuth();
  const { theme } = useTheme();
  const { toast } = useToast();
  const isDark = theme === "dark";
  const fileInputRef = useRef<HTMLInputElement>(null);
  
  // Get Glyph user to access linked accounts
  const { user: glyphUser, ready: glyphReady } = useGlyph();

  const [username, setUsername] = useState(user?.username || "");
  const [email, setEmail] = useState(user?.email || "");
  const [xUsername, setXUsername] = useState(user?.xUsername || "");
  const [telegramUsername, setTelegramUsername] = useState(user?.telegramUsername || "");
  const [awayMessage, setAwayMessage] = useState(user?.awayMessage || "");
  const [status, setStatus] = useState<Status>((user?.status as Status) || "online");
  const [profilePicture, setProfilePicture] = useState(user?.profilePicture || "");
  const [selectedNft, setSelectedNft] = useState<NFTAsset | null>(null);
  const [pfpTab, setPfpTab] = useState<string>("upload");
  const [readReceiptsEnabled, setReadReceiptsEnabled] = useState(user?.readReceiptsEnabled !== false);
  const [manualLinkedWallet, setManualLinkedWallet] = useState<string>("");

  // Extract all wallet addresses from Glyph (main + linked wallets)
  const allWalletAddresses = useMemo(() => {
    const addresses: string[] = [];
    
    // Add main wallet
    if (walletAddress) {
      addresses.push(walletAddress);
    }
    
    // Try to add linked wallets from Glyph user (Glyph is built on Privy which provides linkedAccounts)
    if (glyphReady && glyphUser) {
      // Check various possible locations for linked accounts
      const linkedAccounts = (glyphUser as any).linkedAccounts || (glyphUser as any).wallets || [];
      if (Array.isArray(linkedAccounts)) {
        linkedAccounts.forEach((account: any) => {
          const accountAddress = account.address || account.wallet || account;
          if (typeof accountAddress === 'string' && accountAddress.startsWith('0x')) {
            const addr = accountAddress.toLowerCase();
            if (!addresses.some(a => a.toLowerCase() === addr)) {
              addresses.push(accountAddress);
            }
          } else if ((account.type === 'wallet' || account.type === 'smart_wallet') && account.address) {
            const addr = account.address.toLowerCase();
            if (!addresses.some(a => a.toLowerCase() === addr)) {
              addresses.push(account.address);
            }
          }
        });
      }
    }
    
    // Add manually entered linked wallet if provided
    if (manualLinkedWallet && manualLinkedWallet.startsWith('0x') && manualLinkedWallet.length === 42) {
      const addr = manualLinkedWallet.toLowerCase();
      if (!addresses.some(a => a.toLowerCase() === addr)) {
        addresses.push(manualLinkedWallet);
      }
    }
    
    return addresses;
  }, [walletAddress, glyphUser, glyphReady, manualLinkedWallet]);

  const hasLinkedWallets = allWalletAddresses.length > 1;

  const { uploadFile, isUploading } = useUpload({
    onSuccess: (response) => {
      // Use the objectPath directly - it will be served from the same origin
      setProfilePicture(response.objectPath);
      toast({
        title: "Image uploaded",
        description: "Your profile picture has been uploaded successfully.",
      });
    },
    onError: (error) => {
      toast({
        title: "Upload failed",
        description: error.message,
        variant: "destructive",
      });
    },
  });

  // Fetch NFTs from all wallets (main + linked)
  const { data: nfts, isLoading: isLoadingNfts } = useQuery<NFTAsset[]>({
    queryKey: ["/api/nfts/multi", allWalletAddresses],
    queryFn: async () => {
      if (allWalletAddresses.length === 0) return [];
      
      const response = await fetch("/api/nfts/multi", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-session-token": localStorage.getItem("ape_im_session_token") || "",
        },
        body: JSON.stringify({ walletAddresses: allWalletAddresses }),
      });
      
      if (!response.ok) return [];
      
      const data = await response.json();
      
      // Mark which NFTs are from linked wallets
      return data.map((nft: NFTAsset) => ({
        ...nft,
        isLinked: nft.ownerWallet?.toLowerCase() !== walletAddress?.toLowerCase(),
      }));
    },
    enabled: allWalletAddresses.length > 0 && pfpTab === "nft",
  });

  const handleFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    // Validate file type
    if (!file.type.startsWith("image/")) {
      toast({
        title: "Invalid file type",
        description: "Please select an image file (PNG, JPG, GIF, etc.)",
        variant: "destructive",
      });
      return;
    }

    // Validate file size (max 5MB)
    if (file.size > 5 * 1024 * 1024) {
      toast({
        title: "File too large",
        description: "Please select an image under 5MB",
        variant: "destructive",
      });
      return;
    }

    await uploadFile(file);
  };

  const handleNftSelect = (nft: NFTAsset) => {
    setSelectedNft(nft);
    setProfilePicture(nft.image);
  };

  const saveMutation = useMutation({
    mutationFn: async () => {
      const updates: any = {
        username,
        email,
        xUsername,
        telegramUsername,
        awayMessage,
        status,
        profilePicture,
        readReceiptsEnabled,
        isProfileComplete: true,
      };

      // If using NFT as PFP, save the contract info
      if (selectedNft) {
        updates.nftPfpContract = selectedNft.contractAddress;
        updates.nftPfpTokenId = selectedNft.tokenId;
      } else {
        updates.nftPfpContract = null;
        updates.nftPfpTokenId = null;
      }

      return updateUser(updates);
    },
    onSuccess: () => {
      toast({
        title: "Profile saved",
        description: isInitialSetup ? "Welcome to Ape Instant Messenger!" : "Your profile has been updated successfully.",
      });
      queryClient.invalidateQueries({ queryKey: ["/api/users/me"] });
      onClose();
    },
    onError: (error: any) => {
      toast({
        title: "Error",
        description: error.message || "Failed to save profile",
        variant: "destructive",
      });
    },
  });

  const handleSave = () => {
    if (!username.trim()) {
      toast({
        title: "Username required",
        description: "Please enter a username for Ape Instant Messenger",
        variant: "destructive",
      });
      return;
    }
    saveMutation.mutate();
  };

  const getInitials = (name?: string | null) => {
    if (!name) return "?";
    return name.slice(0, 2).toUpperCase();
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50">
      <RetroWindow
        title={isInitialSetup ? "Complete Your Profile" : "Edit Profile"}
        onClose={isInitialSetup ? undefined : onClose}
        showControls={!isInitialSetup}
        className="w-full max-w-md animate-pop-in max-h-[90vh] overflow-hidden"
      >
        <div className={cn(
          "p-4 space-y-4 overflow-y-auto max-h-[70vh]",
          isDark ? "bg-[#2a2a2a]" : "bg-[#f5f5f5]"
        )}>
          {isInitialSetup && (
            <div className={cn(
              "p-3 border-2 text-xs",
              isDark ? "bg-[#1a3a4a] border-aim-blue/50" : "bg-aim-lightBlue border-aim-blue/30"
            )}>
              Welcome to Ape Instant Messenger! Complete your profile to start chatting with your buddies.
            </div>
          )}

          {/* Profile Picture Section */}
          <div className="space-y-3">
            <label className="text-[10px] font-bold uppercase text-muted-foreground block">
              Profile Picture
            </label>
            
            <div className="flex items-start gap-4">
              <Avatar 
                className="w-20 h-20 border-2 border-border shrink-0"
                isNftVerified={!!selectedNft}
              >
                <AvatarImage src={profilePicture || undefined} />
                <AvatarFallback className="text-xl bg-muted">
                  {getInitials(username)}
                </AvatarFallback>
              </Avatar>

              <div className="flex-1">
                <Tabs value={pfpTab} onValueChange={setPfpTab} className="w-full">
                  <TabsList className="w-full h-7 mb-2">
                    <TabsTrigger value="upload" className="text-[10px] flex-1 gap-1">
                      <Upload className="w-3 h-3" />
                      Upload
                    </TabsTrigger>
                    <TabsTrigger value="nft" className="text-[10px] flex-1 gap-1">
                      <ImageIcon className="w-3 h-3" />
                      NFT
                    </TabsTrigger>
                  </TabsList>

                  <TabsContent value="upload" className="mt-0">
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept="image/*"
                      onChange={handleFileSelect}
                      className="hidden"
                      data-testid="input-file-upload"
                    />
                    <RetroButton
                      variant="default"
                      size="sm"
                      onClick={() => fileInputRef.current?.click()}
                      disabled={isUploading}
                      className="w-full"
                      data-testid="button-upload-image"
                    >
                      {isUploading ? (
                        <>
                          <Loader2 className="w-3 h-3 animate-spin" />
                          Uploading...
                        </>
                      ) : (
                        <>
                          <Camera className="w-3 h-3" />
                          Choose Image
                        </>
                      )}
                    </RetroButton>
                    <p className="text-[9px] text-muted-foreground mt-1">
                      PNG, JPG or GIF. Max 5MB.
                    </p>
                  </TabsContent>

                  <TabsContent value="nft" className="mt-0">
                    <div className="space-y-2 mb-2">
                      <div className="flex items-center gap-2">
                        <input
                          type="text"
                          value={manualLinkedWallet}
                          onChange={(e) => setManualLinkedWallet(e.target.value)}
                          placeholder="Add linked wallet address (0x...)"
                          className={cn(
                            "flex-1 text-[10px] px-2 py-1 border rounded-sm",
                            isDark ? "bg-[#2a2a2a] border-[#404040]" : "bg-white border-[#c0c0c0]"
                          )}
                          data-testid="input-linked-wallet"
                        />
                      </div>
                      {hasLinkedWallets && (
                        <div className="flex items-center gap-1 text-[9px] text-muted-foreground">
                          <Link2 className="w-3 h-3" />
                          <span>Showing NFTs from {allWalletAddresses.length} wallet{allWalletAddresses.length > 1 ? 's' : ''}</span>
                        </div>
                      )}
                    </div>
                    {isLoadingNfts ? (
                      <div className="flex items-center justify-center py-4">
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span className="text-xs ml-2">Loading NFTs{hasLinkedWallets ? " from all wallets" : ""}...</span>
                      </div>
                    ) : nfts && nfts.length > 0 ? (
                      <div className="grid grid-cols-4 gap-1 max-h-24 overflow-y-auto">
                        {nfts.map((nft) => (
                          <button
                            key={`${nft.contractAddress}-${nft.tokenId}`}
                            onClick={() => handleNftSelect(nft)}
                            className={cn(
                              "aspect-square rounded-sm overflow-hidden border-2 transition-all relative",
                              selectedNft?.tokenId === nft.tokenId && selectedNft?.contractAddress === nft.contractAddress
                                ? "border-aim-blue ring-1 ring-aim-blue"
                                : "border-transparent hover:border-muted-foreground/50"
                            )}
                            title={nft.isLinked ? `From linked wallet: ${nft.ownerWallet?.slice(0, 6)}...${nft.ownerWallet?.slice(-4)}` : nft.name}
                            data-testid={`button-nft-${nft.tokenId}`}
                          >
                            <img
                              src={nft.image}
                              alt={nft.name}
                              className="w-full h-full object-cover"
                            />
                            {nft.isLinked && (
                              <div className="absolute top-0.5 right-0.5 bg-aim-blue rounded-full p-0.5" title="From linked wallet">
                                <Link2 className="w-2 h-2 text-white" />
                              </div>
                            )}
                          </button>
                        ))}
                      </div>
                    ) : (
                      <div className="text-center py-3">
                        <p className="text-xs text-muted-foreground">
                          No NFTs found{hasLinkedWallets ? " in any of your wallets" : " in your wallet"}
                        </p>
                        <p className="text-[9px] text-muted-foreground mt-1">
                          {hasLinkedWallets 
                            ? "None of your linked wallets contain NFTs with images"
                            : "Connect your wallet with NFTs to use them as your profile picture"
                          }
                        </p>
                      </div>
                    )}
                  </TabsContent>
                </Tabs>
              </div>
            </div>
          </div>

          <div className="space-y-3">
            <div>
              <label className="text-[10px] font-bold uppercase text-muted-foreground mb-1 block">
                Username *
              </label>
              <RetroInput
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="YourScreenName"
                maxLength={50}
                data-testid="input-username"
              />
            </div>

            <div>
              <label className="text-[10px] font-bold uppercase text-muted-foreground mb-1 block">
                Status
              </label>
              <Select value={status} onValueChange={(val) => setStatus(val as Status)}>
                <SelectTrigger className="w-full h-8 text-xs" data-testid="select-status">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="online">
                    <div className="flex items-center gap-2">
                      <StatusIndicator status="online" size="sm" />
                      Online
                    </div>
                  </SelectItem>
                  <SelectItem value="away">
                    <div className="flex items-center gap-2">
                      <StatusIndicator status="away" size="sm" />
                      Away
                    </div>
                  </SelectItem>
                  <SelectItem value="busy">
                    <div className="flex items-center gap-2">
                      <StatusIndicator status="busy" size="sm" />
                      Busy
                    </div>
                  </SelectItem>
                  <SelectItem value="offline">
                    <div className="flex items-center gap-2">
                      <StatusIndicator status="offline" size="sm" />
                      Invisible
                    </div>
                  </SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div>
              <label className="text-[10px] font-bold uppercase text-muted-foreground mb-1 block">
                Away Message
              </label>
              <RetroTextarea
                value={awayMessage}
                onChange={(e) => setAwayMessage(e.target.value)}
                placeholder="brb getting snacks..."
                maxLength={200}
                className="h-16 resize-none"
                data-testid="input-away-message"
              />
              <div className="text-[9px] text-muted-foreground mt-0.5">
                Displayed when your status is set to Away
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-[10px] font-bold uppercase text-muted-foreground mb-1 flex items-center gap-1">
                  <Mail className="w-3 h-3" />
                  Email
                </label>
                <RetroInput
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  type="email"
                  data-testid="input-email"
                />
              </div>
              <div>
                <label className="text-[10px] font-bold uppercase text-muted-foreground mb-1 flex items-center gap-1">
                  <Twitter className="w-3 h-3" />
                  X Username
                </label>
                <RetroInput
                  value={xUsername}
                  onChange={(e) => setXUsername(e.target.value)}
                  placeholder="@username"
                  data-testid="input-x-username"
                />
              </div>
            </div>

            <div>
              <label className="text-[10px] font-bold uppercase text-muted-foreground mb-1 flex items-center gap-1">
                <Telegram className="w-3 h-3" />
                Telegram Username
              </label>
              <RetroInput
                value={telegramUsername}
                onChange={(e) => setTelegramUsername(e.target.value)}
                placeholder="@username"
                data-testid="input-telegram"
              />
            </div>

            {/* Privacy Settings */}
            <div className={cn(
              "p-3 border-2 space-y-2",
              isDark ? "bg-[#1a3a4a] border-aim-blue/50" : "bg-aim-lightBlue border-aim-blue/30"
            )}>
              <div className="text-[10px] font-bold uppercase text-muted-foreground flex items-center gap-1">
                {readReceiptsEnabled ? <Eye className="w-3 h-3" /> : <EyeOff className="w-3 h-3" />}
                Privacy Settings
              </div>
              <div className="flex items-center justify-between">
                <div className="flex-1">
                  <div className="text-xs font-medium">Read Receipts</div>
                  <div className="text-[9px] text-muted-foreground">
                    Let others know when you've read their messages
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setReadReceiptsEnabled(!readReceiptsEnabled)}
                  className={cn(
                    "w-10 h-5 rounded-full transition-colors relative shrink-0",
                    readReceiptsEnabled 
                      ? "bg-aim-blue" 
                      : isDark ? "bg-[#404040]" : "bg-[#c0c0c0]"
                  )}
                  data-testid="toggle-read-receipts"
                >
                  <div
                    className={cn(
                      "absolute w-4 h-4 rounded-full bg-white top-0.5 transition-transform shadow-sm",
                      readReceiptsEnabled ? "translate-x-5" : "translate-x-0.5"
                    )}
                  />
                </button>
              </div>
            </div>

            <div className={cn(
              "p-3 border-2 rounded-none",
              isDark ? "bg-[#1a1a1a] border-[#404040]" : "bg-[#e8e8e8] border-[#c0c0c0]"
            )}>
              <div className="text-[10px] font-bold uppercase text-muted-foreground mb-1">
                Wallet Address
              </div>
              <div className="text-xs font-mono break-all">
                {user?.walletAddress}
              </div>
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            {!isInitialSetup && (
              <RetroButton
                variant="default"
                onClick={onClose}
                data-testid="button-cancel"
              >
                Cancel
              </RetroButton>
            )}
            <RetroButton
              variant="primary"
              onClick={handleSave}
              disabled={saveMutation.isPending || isUploading}
              data-testid="button-save-profile"
            >
              {saveMutation.isPending ? (
                <>
                  <Loader2 className="w-3 h-3 animate-spin" />
                  Saving...
                </>
              ) : (
                <>
                  <Check className="w-3 h-3" />
                  {isInitialSetup ? "Get Started" : "Save Changes"}
                </>
              )}
            </RetroButton>
          </div>
        </div>
      </RetroWindow>
    </div>
  );
}
