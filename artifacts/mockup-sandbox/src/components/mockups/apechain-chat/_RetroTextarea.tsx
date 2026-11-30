// @ts-nocheck
// Extracted from client/src/components/retro/RetroTextarea.tsx; external services replaced with isolated demo fixtures.
import { TextareaHTMLAttributes, forwardRef } from "react";
import { cn } from "@/lib/utils";
import { useTheme } from "./_fixtures";

interface RetroTextareaProps extends TextareaHTMLAttributes<HTMLTextAreaElement> {
  error?: boolean;
}

export const RetroTextarea = forwardRef<HTMLTextAreaElement, RetroTextareaProps>(
  ({ className, error, ...props }, ref) => {
    const { theme } = useTheme();
    const isDark = theme === "dark";

    return (
      <textarea
        ref={ref}
        className={cn(
          "w-full px-2 py-1.5 text-xs border-2 outline-none transition-none resize-none",
          isDark
            ? "bg-[#1a1a1a] text-white border-t-[#1a1a1a] border-l-[#1a1a1a] border-b-[#404040] border-r-[#404040] focus:border-aim-yellow/50"
            : "bg-white text-black border-t-[#808080] border-l-[#808080] border-b-white border-r-white focus:border-aim-blue/50",
          error && "border-red-500",
          className
        )}
        {...props}
      />
    );
  }
);

RetroTextarea.displayName = "RetroTextarea";
