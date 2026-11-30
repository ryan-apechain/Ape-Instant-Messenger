import { ReactNode } from "react";
import { X, Minus, Square } from "lucide-react";
import { cn } from "@/lib/utils";
import { useTheme } from "@/contexts/ThemeContext";

interface RetroWindowProps {
  title: string;
  children: ReactNode;
  className?: string;
  onClose?: () => void;
  onMinimize?: () => void;
  onMaximize?: () => void;
  showControls?: boolean;
  icon?: ReactNode;
  hideTitleBar?: boolean;
}

export function RetroWindow({
  title,
  children,
  className,
  onClose,
  onMinimize,
  onMaximize,
  showControls = true,
  icon,
  hideTitleBar = false,
}: RetroWindowProps) {
  const { theme } = useTheme();
  const isDark = theme === "dark";

  return (
    <div
      className={cn(
        "flex flex-col animate-pop-in",
        isDark ? "aim-window-dark" : "aim-window",
        className
      )}
    >
      {!hideTitleBar && <div
        className={cn(
          "flex items-center justify-between gap-2 px-2 py-1 text-white select-none",
          isDark ? "title-bar-gradient-dark" : "title-bar-gradient"
        )}
      >
        <div className="flex items-center gap-2 min-w-0">
          {icon && <span className="flex-shrink-0">{icon}</span>}
          <span className="text-xs font-bold truncate">{title}</span>
        </div>
        {showControls && (
          <div className="flex items-center gap-0.5 flex-shrink-0">
            {onMinimize && (
              <button
                onClick={onMinimize}
                className="w-5 h-5 flex items-center justify-center bg-[#c0c0c0] border border-t-white border-l-white border-b-[#808080] border-r-[#808080] hover:brightness-105 active:border-t-[#808080] active:border-l-[#808080] active:border-b-white active:border-r-white"
                data-testid="button-minimize"
              >
                <Minus className="w-3 h-3 text-black" />
              </button>
            )}
            {onMaximize && (
              <button
                onClick={onMaximize}
                className="w-5 h-5 flex items-center justify-center bg-[#c0c0c0] border border-t-white border-l-white border-b-[#808080] border-r-[#808080] hover:brightness-105 active:border-t-[#808080] active:border-l-[#808080] active:border-b-white active:border-r-white"
                data-testid="button-maximize"
              >
                <Square className="w-2.5 h-2.5 text-black" />
              </button>
            )}
            {onClose && (
              <button
                onClick={onClose}
                className="w-5 h-5 flex items-center justify-center bg-[#c0c0c0] border border-t-white border-l-white border-b-[#808080] border-r-[#808080] hover:brightness-105 active:border-t-[#808080] active:border-l-[#808080] active:border-b-white active:border-r-white"
                data-testid="button-close"
                aria-label={`Close ${title}`}
              >
                <X className="w-3 h-3 text-black" />
              </button>
            )}
          </div>
        )}
      </div>}
      <div className="retro-window-content flex-1 overflow-hidden">{children}</div>
    </div>
  );
}
