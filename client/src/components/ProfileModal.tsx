import { useState } from "react";
import { Camera, X, Check, Twitter, Send as Telegram, Mail } from "lucide-react";
import { useMutation } from "@tanstack/react-query";
import { RetroWindow } from "@/components/retro/RetroWindow";
import { RetroButton } from "@/components/retro/RetroButton";
import { RetroInput } from "@/components/retro/RetroInput";
import { RetroTextarea } from "@/components/retro/RetroTextarea";
import { StatusIndicator } from "@/components/retro/StatusIndicator";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { useAuth } from "@/contexts/AuthContext";
import { useTheme } from "@/contexts/ThemeContext";
import { useToast } from "@/hooks/use-toast";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { cn } from "@/lib/utils";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

interface ProfileModalProps {
  isOpen: boolean;
  onClose: () => void;
  isInitialSetup?: boolean;
}

type Status = "online" | "away" | "busy" | "offline";

export function ProfileModal({ isOpen, onClose, isInitialSetup = false }: ProfileModalProps) {
  const { user, updateUser } = useAuth();
  const { theme } = useTheme();
  const { toast } = useToast();
  const isDark = theme === "dark";

  const [username, setUsername] = useState(user?.username || "");
  const [email, setEmail] = useState(user?.email || "");
  const [xUsername, setXUsername] = useState(user?.xUsername || "");
  const [telegramUsername, setTelegramUsername] = useState(user?.telegramUsername || "");
  const [awayMessage, setAwayMessage] = useState(user?.awayMessage || "");
  const [status, setStatus] = useState<Status>((user?.status as Status) || "online");
  const [profilePicture, setProfilePicture] = useState(user?.profilePicture || "");

  const saveMutation = useMutation({
    mutationFn: async () => {
      const updates = {
        username,
        email,
        xUsername,
        telegramUsername,
        awayMessage,
        status,
        profilePicture,
        isProfileComplete: true,
      };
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
        className="w-full max-w-md animate-pop-in"
      >
        <div className={cn(
          "p-4 space-y-4",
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

          <div className="flex items-center gap-4">
            <div className="relative">
              <Avatar className="w-20 h-20 border-2 border-border">
                <AvatarImage src={profilePicture || undefined} />
                <AvatarFallback className="text-xl bg-muted">
                  {getInitials(username)}
                </AvatarFallback>
              </Avatar>
              <label className="absolute -bottom-1 -right-1 cursor-pointer">
                <div className={cn(
                  "w-7 h-7 rounded-full flex items-center justify-center border-2",
                  isDark
                    ? "bg-[#404040] border-[#606060]"
                    : "bg-[#e0e0e0] border-white"
                )}>
                  <Camera className="w-3.5 h-3.5" />
                </div>
                <input
                  type="text"
                  className="hidden"
                  placeholder="Enter image URL"
                />
              </label>
            </div>
            <div className="flex-1 space-y-2">
              <RetroInput
                placeholder="Profile picture URL"
                value={profilePicture}
                onChange={(e) => setProfilePicture(e.target.value)}
                data-testid="input-profile-picture"
              />
              <div className="text-[10px] text-muted-foreground">
                Enter a URL for your profile picture, or connect an NFT PFP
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
                      <span>Online</span>
                    </div>
                  </SelectItem>
                  <SelectItem value="away">
                    <div className="flex items-center gap-2">
                      <StatusIndicator status="away" size="sm" />
                      <span>Away</span>
                    </div>
                  </SelectItem>
                  <SelectItem value="busy">
                    <div className="flex items-center gap-2">
                      <StatusIndicator status="busy" size="sm" />
                      <span>Busy</span>
                    </div>
                  </SelectItem>
                  <SelectItem value="offline">
                    <div className="flex items-center gap-2">
                      <StatusIndicator status="offline" size="sm" />
                      <span>Appear Offline</span>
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
                rows={2}
                className="font-comic"
                data-testid="input-away-message"
              />
              <div className="text-[10px] text-muted-foreground mt-1">
                Displayed when your status is set to Away
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-[10px] font-bold uppercase text-muted-foreground mb-1 flex items-center gap-1">
                  <Mail className="w-3 h-3" /> Email
                </label>
                <RetroInput
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  data-testid="input-email"
                />
              </div>
              <div>
                <label className="text-[10px] font-bold uppercase text-muted-foreground mb-1 flex items-center gap-1">
                  <Twitter className="w-3 h-3" /> X Username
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
                <Telegram className="w-3 h-3" /> Telegram Username
              </label>
              <RetroInput
                value={telegramUsername}
                onChange={(e) => setTelegramUsername(e.target.value)}
                placeholder="@username"
                data-testid="input-telegram-username"
              />
            </div>

            <div className={cn(
              "p-3 border-2 text-xs",
              isDark ? "bg-[#1a1a1a] border-[#404040]" : "bg-white border-[#c0c0c0]"
            )}>
              <div className="flex items-center gap-2 mb-1">
                <span className="font-bold">Wallet Address</span>
              </div>
              <code className="text-[10px] text-muted-foreground break-all">
                {user?.walletAddress || "Not connected"}
              </code>
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            {!isInitialSetup && (
              <RetroButton variant="default" onClick={onClose} data-testid="button-cancel">
                Cancel
              </RetroButton>
            )}
            <RetroButton
              variant="primary"
              onClick={handleSave}
              disabled={saveMutation.isPending}
              data-testid="button-save-profile"
            >
              {saveMutation.isPending ? "Saving..." : isInitialSetup ? "Get Started" : "Save"}
            </RetroButton>
          </div>
        </div>
      </RetroWindow>
    </div>
  );
}
