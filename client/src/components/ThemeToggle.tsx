import { Sun, Moon } from "lucide-react";
import { useTheme } from "@/contexts/ThemeContext";
import { RetroButton } from "@/components/retro/RetroButton";

export function ThemeToggle() {
  const { theme, toggleTheme } = useTheme();

  return (
    <RetroButton
      variant="default"
      size="sm"
      onClick={toggleTheme}
      data-testid="button-theme-toggle"
      title={theme === "light" ? "Switch to dark mode" : "Switch to light mode"}
    >
      {theme === "light" ? (
        <Moon className="w-3 h-3" />
      ) : (
        <Sun className="w-3 h-3" />
      )}
    </RetroButton>
  );
}
