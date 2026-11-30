// @ts-nocheck
// Extracted from client/src/components/retro/TypingIndicator.tsx; external services replaced with isolated demo fixtures.
import { cn } from "@/lib/utils";

interface TypingIndicatorProps {
  className?: string;
}

export function TypingIndicator({ className }: TypingIndicatorProps) {
  return (
    <div className={cn("flex items-center gap-1 px-2 py-1", className)}>
      <span
        className="w-1.5 h-1.5 bg-muted-foreground rounded-full animate-bounce-dots"
        style={{ animationDelay: "0s" }}
      />
      <span
        className="w-1.5 h-1.5 bg-muted-foreground rounded-full animate-bounce-dots"
        style={{ animationDelay: "0.2s" }}
      />
      <span
        className="w-1.5 h-1.5 bg-muted-foreground rounded-full animate-bounce-dots"
        style={{ animationDelay: "0.4s" }}
      />
    </div>
  );
}
