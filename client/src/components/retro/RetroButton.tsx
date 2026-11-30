import { ButtonHTMLAttributes, ReactNode } from "react";
import { cn } from "@/lib/utils";
import { hasButtonLabel } from "@/lib/buttonPresentation";
import { useTheme } from "@/contexts/ThemeContext";

interface RetroButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: "default" | "primary" | "ghost";
  size?: "sm" | "md" | "lg" | "icon";
  children: ReactNode;
}

export function RetroButton({
  variant = "default",
  size = "md",
  className,
  children,
  disabled,
  ...props
}: RetroButtonProps) {
  const { theme } = useTheme();
  const isDark = theme === "dark";

  const baseStyles = cn(
    "relative font-bold transition-none select-none inline-flex items-center justify-center gap-1.5",
    "focus:outline-none focus:ring-1 focus:ring-offset-1 focus:ring-ring",
    disabled && "opacity-50 cursor-not-allowed"
  );

  const sizeStyles = {
    sm: "px-2 py-0.5 text-[10px]",
    md: "px-4 py-1 text-xs",
    lg: "px-6 py-2 text-sm",
    icon: "p-1.5",
  };

  const variantStyles = {
    default: cn(
      "border-2",
      isDark
        ? "bg-[#404040] text-white border-t-[#606060] border-l-[#606060] border-b-[#202020] border-r-[#202020] active:border-t-[#202020] active:border-l-[#202020] active:border-b-[#606060] active:border-r-[#606060]"
        : "bg-[#c0c0c0] text-black border-t-white border-l-white border-b-[#808080] border-r-[#808080] active:border-t-[#808080] active:border-l-[#808080] active:border-b-white active:border-r-white"
    ),
    primary: cn(
      "border-2 text-black font-bold",
      "bg-gradient-to-r from-[#FF7CF5] via-[#B15DFF] via-[#00D4FF] to-[#00FFC2]",
      "border-t-[#FFB8F9] border-l-[#FFB8F9] border-b-[#00A3C7] border-r-[#00A3C7]",
      "active:border-t-[#00A3C7] active:border-l-[#00A3C7] active:border-b-[#FFB8F9] active:border-r-[#FFB8F9]"
    ),
    ghost: cn(
      "bg-transparent border-none",
      isDark
        ? "text-white/80 hover:bg-white/10"
        : "text-black/80 hover:bg-black/10"
    ),
  };
  const usesHolographicBorder = variant !== "ghost" && size !== "icon" && hasButtonLabel(children);

  return (
    <button
      className={cn(
        "retro-button",
        `retro-button--${variant}`,
        usesHolographicBorder && "holo-border",
        baseStyles,
        sizeStyles[size],
        variantStyles[variant],
        className
      )}
      disabled={disabled}
      {...props}
    >
      {children}
    </button>
  );
}
