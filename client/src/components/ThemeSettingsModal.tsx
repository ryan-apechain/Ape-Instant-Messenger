import { useState, useEffect } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { useAuth } from "@/contexts/AuthContext";
import { Palette, Volume2, VolumeX } from "lucide-react";

interface ThemeSettingsModalProps {
  open: boolean;
  onClose: () => void;
  conversationId?: string;
}

interface UserPreferencesData {
  userId: string;
  theme?: string;
  bubbleColor?: string;
  soundEnabled?: boolean;
  notificationSound?: string;
}

interface ConversationPreferencesData {
  conversationId: string;
  userId: string;
  customTheme?: string | null;
  customBubbleColor?: string | null;
  notificationSound?: string | null;
  muted?: boolean;
}

const BUBBLE_COLORS = [
  { name: "ApeChain Blue", value: "#1D3FE7" },
  { name: "GN Blue", value: "#002787" },
  { name: "ApeCoin Blue", value: "#0054FA" },
  { name: "Classic Yellow", value: "#FFD700" },
  { name: "Retro Red", value: "#C41E3A" },
  { name: "Forest Green", value: "#228B22" },
  { name: "Royal Purple", value: "#7851A9" },
  { name: "Sunset Orange", value: "#FF6B35" },
  { name: "Neon Pink", value: "#FF69B4" },
  { name: "Teal", value: "#008080" },
];

const THEMES = [
  { name: "Default", value: "default" },
  { name: "Dark Mode", value: "dark" },
  { name: "90s Classic", value: "classic" },
  { name: "Matrix", value: "matrix" },
  { name: "Ocean", value: "ocean" },
];

const NOTIFICATION_SOUNDS = [
  { name: "AIM Classic", value: "aim-classic" },
  { name: "Door Open", value: "door-open" },
  { name: "Ding", value: "ding" },
  { name: "Bubble", value: "bubble" },
  { name: "Chime", value: "chime" },
  { name: "Silent", value: "silent" },
];

export function ThemeSettingsModal({ open, onClose, conversationId }: ThemeSettingsModalProps) {
  const { sessionToken } = useAuth();
  const { toast } = useToast();
  const isConversationSpecific = !!conversationId;

  const [bubbleColor, setBubbleColor] = useState("#1D3FE7");
  const [theme, setTheme] = useState("default");
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [notificationSound, setNotificationSound] = useState("aim-classic");
  const [muted, setMuted] = useState(false);

  const { data: userPrefs } = useQuery<UserPreferencesData>({
    queryKey: ["/api/preferences"],
    enabled: open && !!sessionToken,
  });

  const { data: convPrefs } = useQuery<ConversationPreferencesData>({
    queryKey: ["/api/conversations", conversationId, "preferences"],
    enabled: open && isConversationSpecific && !!sessionToken && !!conversationId,
  });

  useEffect(() => {
    if (isConversationSpecific && convPrefs) {
      setBubbleColor(convPrefs.customBubbleColor || userPrefs?.bubbleColor || "#1D3FE7");
      setTheme(convPrefs.customTheme || userPrefs?.theme || "default");
      setNotificationSound(convPrefs.notificationSound || userPrefs?.notificationSound || "aim-classic");
      setMuted(convPrefs.muted || false);
    } else if (userPrefs) {
      setBubbleColor(userPrefs.bubbleColor || "#1D3FE7");
      setTheme(userPrefs.theme || "default");
      setSoundEnabled(userPrefs.soundEnabled !== false);
      setNotificationSound(userPrefs.notificationSound || "aim-classic");
    }
  }, [userPrefs, convPrefs, isConversationSpecific]);

  const saveUserPrefs = useMutation({
    mutationFn: async (data: any) => {
      return apiRequest("PATCH", "/api/preferences", data);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/preferences"] });
      toast({ title: "Preferences saved", description: "Your theme settings have been updated." });
      onClose();
    },
    onError: () => {
      toast({ title: "Error", description: "Failed to save preferences", variant: "destructive" });
    },
  });

  const saveConvPrefs = useMutation({
    mutationFn: async (data: any) => {
      return apiRequest("PATCH", `/api/conversations/${conversationId}/preferences`, data);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/conversations", conversationId, "preferences"] });
      toast({ title: "Chat settings saved", description: "This conversation's theme has been updated." });
      onClose();
    },
    onError: () => {
      toast({ title: "Error", description: "Failed to save chat settings", variant: "destructive" });
    },
  });

  const handleSave = () => {
    if (isConversationSpecific) {
      saveConvPrefs.mutate({
        customBubbleColor: bubbleColor,
        customTheme: theme,
        notificationSound,
        muted,
      });
    } else {
      saveUserPrefs.mutate({
        bubbleColor,
        theme,
        soundEnabled,
        notificationSound,
      });
    }
  };

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-lg font-bold">
            <Palette className="w-5 h-5" />
            {isConversationSpecific ? "Chat Theme Settings" : "Theme Preferences"}
          </DialogTitle>
        </DialogHeader>

        <div className="space-y-6 py-4">
          <div className="space-y-3">
            <Label className="text-sm font-medium">Chat Bubble Color</Label>
            <div className="grid grid-cols-5 gap-2">
              {BUBBLE_COLORS.map((color) => (
                <button
                  key={color.value}
                  onClick={() => setBubbleColor(color.value)}
                  className={`w-10 h-10 rounded-md border-2 transition-transform ${
                    bubbleColor === color.value ? "border-foreground scale-110" : "border-transparent"
                  }`}
                  style={{ backgroundColor: color.value }}
                  title={color.name}
                  data-testid={`color-${color.value}`}
                />
              ))}
            </div>
            <div className="flex items-center gap-2">
              <Label className="text-xs text-muted-foreground">Custom:</Label>
              <input
                type="color"
                value={bubbleColor}
                onChange={(e) => setBubbleColor(e.target.value)}
                className="w-8 h-8 rounded cursor-pointer"
                data-testid="input-custom-color"
              />
              <span className="text-xs font-mono text-muted-foreground">{bubbleColor}</span>
            </div>
          </div>

          <div className="space-y-3">
            <Label className="text-sm font-medium">Theme</Label>
            <Select value={theme} onValueChange={setTheme}>
              <SelectTrigger data-testid="select-theme">
                <SelectValue placeholder="Select theme" />
              </SelectTrigger>
              <SelectContent>
                {THEMES.map((t) => (
                  <SelectItem key={t.value} value={t.value}>
                    {t.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-3">
            <Label className="text-sm font-medium">Notification Sound</Label>
            <Select value={notificationSound} onValueChange={setNotificationSound}>
              <SelectTrigger data-testid="select-notification-sound">
                <SelectValue placeholder="Select sound" />
              </SelectTrigger>
              <SelectContent>
                {NOTIFICATION_SOUNDS.map((s) => (
                  <SelectItem key={s.value} value={s.value}>
                    {s.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {isConversationSpecific ? (
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
                <Label className="text-sm">Mute this conversation</Label>
              </div>
              <Switch
                checked={muted}
                onCheckedChange={setMuted}
                data-testid="switch-mute"
              />
            </div>
          ) : (
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                {soundEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
                <Label className="text-sm">Enable notification sounds</Label>
              </div>
              <Switch
                checked={soundEnabled}
                onCheckedChange={setSoundEnabled}
                data-testid="switch-sound"
              />
            </div>
          )}

          <div className="p-3 rounded-lg border bg-muted/50">
            <Label className="text-xs font-medium mb-2 block">Preview</Label>
            <div className="space-y-2">
              <div className="flex justify-end">
                <div
                  className="px-3 py-2 rounded-lg text-white text-sm max-w-[200px]"
                  style={{ backgroundColor: bubbleColor }}
                >
                  Hey, how's it going?
                </div>
              </div>
              <div className="flex justify-start">
                <div className="px-3 py-2 rounded-lg bg-secondary text-secondary-foreground text-sm max-w-[200px]">
                  Great, thanks for asking!
                </div>
              </div>
            </div>
          </div>
        </div>

        <div className="flex justify-end gap-2">
          <Button variant="outline" onClick={onClose} data-testid="button-cancel-theme">
            Cancel
          </Button>
          <Button 
            onClick={handleSave} 
            disabled={saveUserPrefs.isPending || saveConvPrefs.isPending}
            data-testid="button-save-theme"
          >
            {saveUserPrefs.isPending || saveConvPrefs.isPending ? "Saving..." : "Save"}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
