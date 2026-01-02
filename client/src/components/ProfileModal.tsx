import { useState, useRef, useMemo, useEffect, useCallback } from "react";
import { Camera, X, Check, Twitter, Send as Telegram, Mail, Upload, Loader2, Image as ImageIcon, Eye, EyeOff, Link2 } from "lucide-react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useGlyph, useGlyphOwnershipCheck } from "@use-glyph/sdk-react";
import { KNOWN_COLLECTIONS, getCollectionName } from "@shared/collections";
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
import { useLinkedWalletSync } from "@/hooks/use-linked-wallets";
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
  isDelegated?: boolean;
}

interface VerifiedNFT extends NFTAsset {
  verified: boolean;
}

export function ProfileModal({ isOpen, onClose, isInitialSetup = false }: ProfileModalProps) {
  const { user, updateUser, walletAddress } = useAuth();
  const { theme } = useTheme();
  const { toast } = useToast();
  const isDark = theme === "dark";
  const fileInputRef = useRef<HTMLInputElement>(null);
  
  // Get Glyph user and ownership check hook for linked wallet support
  const { user: glyphUser, ready: glyphReady } = useGlyph();
  
  // useGlyphOwnershipCheck verifies NFT ownership including linked wallets and delegates
  const { checkOwnership, isOwnershipCheckLoading } = useGlyphOwnershipCheck();
  
  // Hook to sync linked wallets to backend for token-gated chat access
  const { syncLinkedWallets } = useLinkedWalletSync();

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
  
  // State for verified NFTs (including from linked wallets via Glyph ownership check)
  const [verifiedNfts, setVerifiedNfts] = useState<VerifiedNFT[]>([]);
  const [isVerifyingOwnership, setIsVerifyingOwnership] = useState(false);
  const [hasLinkedWalletNfts, setHasLinkedWalletNfts] = useState(false);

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

  // Get all wallet addresses from Glyph (primary + linked)
  const allWalletAddresses = useMemo(() => {
    const wallets = new Set<string>();
    if (walletAddress) wallets.add(walletAddress.toLowerCase());
    // Include primary EVM wallet
    if (glyphUser?.evmWallet) wallets.add(glyphUser.evmWallet.toLowerCase());
    // Include linked wallets
    if (glyphUser?.linkedWallets) {
      glyphUser.linkedWallets.forEach((w) => {
        if (w.address) wallets.add(w.address.toLowerCase());
      });
    }
    return Array.from(wallets);
  }, [walletAddress, glyphUser]);

  // Fetch NFTs from all wallets (primary + linked)
  const { data: primaryNfts, isLoading: isLoadingPrimaryNfts } = useQuery<NFTAsset[]>({
    queryKey: ["/api/nfts/multi", allWalletAddresses],
    queryFn: async () => {
      if (allWalletAddresses.length === 0) return [];
      
      const allNfts: NFTAsset[] = [];
      
      // Fetch from each wallet in parallel
      const fetchPromises = allWalletAddresses.map(async (addr, idx) => {
        try {
          const response = await fetch(`/api/nfts/${addr}`, {
            headers: {
              "x-session-token": localStorage.getItem("ape_im_session_token") || "",
            },
          });
          
          if (!response.ok) return [];
          const nfts = await response.json();
          // Mark NFTs from linked wallets
          const isLinkedWallet = idx > 0 || addr.toLowerCase() !== walletAddress?.toLowerCase();
          return nfts.map((nft: NFTAsset) => ({
            ...nft,
            ownerWallet: addr,
            isLinked: isLinkedWallet,
          }));
        } catch {
          return [];
        }
      });
      
      const results = await Promise.all(fetchPromises);
      results.forEach(nfts => allNfts.push(...nfts));
      
      return allNfts;
    },
    enabled: allWalletAddresses.length > 0 && pfpTab === "nft" && glyphReady,
  });

  // Verify ownership through Glyph (includes linked wallets and delegates)
  // Also checks known collections for NFTs in linked wallets
  const verifyOwnershipForContracts = useCallback(async (nfts: NFTAsset[]) => {
    // If checkOwnership is not available, just use the primary wallet NFTs
    if (!checkOwnership) {
      if (nfts && nfts.length > 0) {
        setVerifiedNfts(nfts.map(nft => ({ ...nft, verified: true })));
      } else {
        setVerifiedNfts([]);
      }
      return;
    }

    setIsVerifyingOwnership(true);
    
    // Get unique contract addresses from primary wallet NFTs
    const contractSet = new Set(nfts?.map(nft => nft.contractAddress) || []);
    
    // Also add known collections to check for linked wallet NFTs
    // Limit to first 20 known collections to avoid too many API calls
    const priorityCollections = KNOWN_COLLECTIONS.slice(0, 20);
    priorityCollections.forEach(c => contractSet.add(c.contractAddress));
    
    const uniqueContracts = Array.from(contractSet);
    
    const allVerifiedNfts: VerifiedNFT[] = [];
    let foundLinkedWalletNfts = false;
    
    // For each contract, check ownership via Glyph (includes linked wallets)
    for (const contractAddress of uniqueContracts) {
      // Get primary wallet NFTs for this contract (used as fallback)
      const primaryContractNfts = nfts?.filter(
        nft => nft.contractAddress.toLowerCase() === contractAddress.toLowerCase()
      ) || [];
      
      let glyphCheckSucceeded = false;
      
      try {
        // Include delegates to check all associated wallets (linked wallets included by default)
        const result = await checkOwnership({ 
          contractAddress,
          includeDelegates: true,
        });
        
        console.log(`[NFT] Glyph check for ${contractAddress}:`, result);
        
        if (result.result && result.tokens && result.tokens.length > 0) {
          glyphCheckSucceeded = true;
          // Get NFT metadata for each owned token
          for (const token of result.tokens) {
            // Check if this token is from a linked wallet or delegated
            const isLinked = token.linked || false;
            const isDelegated = token.delegated || false;
            
            if (isLinked || isDelegated) {
              foundLinkedWalletNfts = true;
            }
            
            // Find matching NFT from primary list or create new entry
            const existingNft = nfts?.find(
              nft => nft.contractAddress.toLowerCase() === contractAddress.toLowerCase() && 
                     nft.tokenId === String(token.id)
            );
            
            // Use known collection name if available
            const knownCollectionName = getCollectionName(contractAddress);
            
            if (existingNft) {
              allVerifiedNfts.push({
                ...existingNft,
                collection: knownCollectionName || existingNft.collection,
                verified: true,
                isLinked,
                isDelegated,
                ownerWallet: token.owner,
              });
            } else {
              // NFT from linked wallet or known collection - fetch metadata
              try {
                const metadataResponse = await fetch(`/api/nfts/metadata/${contractAddress}/${token.id}`, {
                  headers: {
                    "x-session-token": localStorage.getItem("ape_im_session_token") || "",
                  },
                });
                
                if (metadataResponse.ok) {
                  const metadata = await metadataResponse.json();
                  allVerifiedNfts.push({
                    contractAddress,
                    tokenId: String(token.id),
                    name: metadata.name || `Token #${token.id}`,
                    image: metadata.image || "",
                    collection: knownCollectionName || metadata.collection || "Unknown Collection",
                    verified: true,
                    isLinked,
                    isDelegated,
                    ownerWallet: token.owner,
                  });
                }
              } catch (e) {
                // Skip NFTs we can't get metadata for
              }
            }
          }
        }
      } catch (e) {
        console.warn(`[NFT] Glyph check failed for ${contractAddress}:`, e);
      }
      
      // Fallback: If Glyph check didn't find any tokens for this contract,
      // but we have primary wallet NFTs, include them as verified
      if (!glyphCheckSucceeded && primaryContractNfts.length > 0) {
        allVerifiedNfts.push(...primaryContractNfts.map(nft => ({ ...nft, verified: true })));
      }
    }
    
    // Deduplicate by contract+tokenId
    const seen = new Set<string>();
    const deduped = allVerifiedNfts.filter(nft => {
      const key = `${nft.contractAddress.toLowerCase()}-${nft.tokenId}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
    
    // Collect unique linked wallet addresses and sync to backend for token-gated access
    const linkedWalletAddresses = new Set<string>();
    deduped.forEach(nft => {
      if ((nft.isLinked || nft.isDelegated) && nft.ownerWallet) {
        linkedWalletAddresses.add(nft.ownerWallet);
      }
    });
    if (linkedWalletAddresses.size > 0) {
      syncLinkedWallets(Array.from(linkedWalletAddresses));
    }
    
    setHasLinkedWalletNfts(foundLinkedWalletNfts);
    setVerifiedNfts(deduped);
    setIsVerifyingOwnership(false);
  }, [checkOwnership, syncLinkedWallets]);

  // When primary NFTs load (or finish loading), verify ownership via Glyph
  // Also checks known collections for linked wallet NFTs even if primary wallet has none
  useEffect(() => {
    if (pfpTab === "nft" && glyphReady && !isLoadingPrimaryNfts) {
      verifyOwnershipForContracts(primaryNfts || []);
    }
  }, [primaryNfts, pfpTab, glyphReady, isLoadingPrimaryNfts, verifyOwnershipForContracts]);

  const isLoadingNfts = isLoadingPrimaryNfts || isVerifyingOwnership || isOwnershipCheckLoading;
  const nfts = verifiedNfts;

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
                    {hasLinkedWalletNfts && (
                      <div className="flex items-center gap-1 mb-2 text-[9px] text-muted-foreground">
                        <Link2 className="w-3 h-3" />
                        <span>Includes NFTs from linked wallets (verified by Glyph)</span>
                      </div>
                    )}
                    {isLoadingNfts ? (
                      <div className="flex items-center justify-center py-4">
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span className="text-xs ml-2">
                          {isVerifyingOwnership ? "Verifying ownership..." : "Loading NFTs..."}
                        </span>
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
                            title={
                              nft.isLinked 
                                ? `From linked wallet: ${nft.ownerWallet?.slice(0, 6)}...${nft.ownerWallet?.slice(-4)}` 
                                : nft.isDelegated 
                                  ? `Delegated: ${nft.ownerWallet?.slice(0, 6)}...${nft.ownerWallet?.slice(-4)}`
                                  : nft.name
                            }
                            data-testid={`button-nft-${nft.tokenId}`}
                          >
                            <img
                              src={nft.image}
                              alt={nft.name}
                              className="w-full h-full object-cover"
                            />
                            {(nft.isLinked || nft.isDelegated) && (
                              <div 
                                className={cn(
                                  "absolute top-0.5 right-0.5 rounded-full p-0.5",
                                  nft.isDelegated ? "bg-amber-500" : "bg-aim-blue"
                                )} 
                                title={nft.isDelegated ? "Delegated NFT" : "From linked wallet"}
                              >
                                <Link2 className="w-2 h-2 text-white" />
                              </div>
                            )}
                          </button>
                        ))}
                      </div>
                    ) : (
                      <div className="text-center py-3">
                        <p className="text-xs text-muted-foreground">
                          No NFTs found in your wallet
                        </p>
                        <p className="text-[9px] text-muted-foreground mt-1">
                          Link wallets in Glyph to use NFTs from other addresses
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
