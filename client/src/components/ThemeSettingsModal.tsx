import { useState, useEffect } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";
import { apiRequest, queryClient, getQueryFn } from "@/lib/queryClient";
import { useAuth } from "@/contexts/AuthContext";
import { playNotificationSound } from "@/lib/notificationSounds";
import { Palette, Volume2, VolumeX, Play } from "lucide-react";

function isLightColor(hex: string): boolean {
  const r = parseInt(hex.slice(1, 3), 16);
  const g = parseInt(hex.slice(3, 5), 16);
  const b = parseInt(hex.slice(5, 7), 16);
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return luminance > 0.5;
}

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

export const THEME_STYLES: Record<string, { bg: string; msgBg: string; text: string; border: string }> = {
  default: { bg: "#f5f5f5", msgBg: "#e8e8e8", text: "#000000", border: "#c0c0c0" },
  dark: { bg: "#1a1a1a", msgBg: "#2a2a2a", text: "#ffffff", border: "#404040" },
  classic: { bg: "#c0c0c0", msgBg: "#d4d4d4", text: "#000080", border: "#808080" },
  matrix: { bg: "#0d0d0d", msgBg: "#001a00", text: "#00ff00", border: "#003300" },
  ocean: { bg: "#e6f3ff", msgBg: "#cce5ff", text: "#003366", border: "#99ccff" },
};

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
    queryFn: getQueryFn({ on401: "returnNull" }),
    enabled: open && !!sessionToken,
  });

  const { data: convPrefs } = useQuery<ConversationPreferencesData>({
    queryKey: ["/api/conversations", conversationId, "preferences"],
    queryFn: getQueryFn({ on401: "returnNull" }),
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
            <div className="flex gap-2">
              <Select value={notificationSound} onValueChange={setNotificationSound}>
                <SelectTrigger data-testid="select-notification-sound" className="flex-1">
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
              <Button 
                type="button"
                variant="outline" 
                size="icon"
                onClick={() => playNotificationSound(notificationSound)}
                disabled={notificationSound === "silent"}
                title="Preview sound"
                data-testid="button-preview-sound"
              >
                <Play className="w-4 h-4" />
              </Button>
            </div>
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

          <div 
            className="p-3 rounded-lg border"
            style={{ 
              backgroundColor: THEME_STYLES[theme]?.bg || THEME_STYLES.default.bg,
              borderColor: THEME_STYLES[theme]?.border || THEME_STYLES.default.border
            }}
          >
            <Label 
              className="text-xs font-medium mb-2 block"
              style={{ color: THEME_STYLES[theme]?.text || THEME_STYLES.default.text }}
            >
              Preview
            </Label>
            <div className="space-y-2">
              <div className="flex justify-end">
                <div
                  className="px-3 py-2 rounded-lg text-sm max-w-[200px]"
                  style={{ 
                    backgroundColor: bubbleColor,
                    color: isLightColor(bubbleColor) ? "#000000" : "#ffffff"
                  }}
                >
                  Hey, how's it going?
                </div>
              </div>
              <div className="flex justify-start">
                <div 
                  className="px-3 py-2 rounded-lg text-sm max-w-[200px]"
                  style={{ 
                    backgroundColor: THEME_STYLES[theme]?.msgBg || THEME_STYLES.default.msgBg,
                    color: THEME_STYLES[theme]?.text || THEME_STYLES.default.text
                  }}
                >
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
