// @ts-nocheck
// Extracted from client/src/components/retro/StatusIndicator.tsx; external services replaced with isolated demo fixtures.
import { cn } from "@/lib/utils";

type Status = "online" | "away" | "busy" | "offline";

interface StatusIndicatorProps {
  status: Status;
  size?: "sm" | "md" | "lg";
  showLabel?: boolean;
  className?: string;
}

const statusColors: Record<Status, string> = {
  online: "bg-status-online",
  away: "bg-status-away",
  busy: "bg-status-busy",
  offline: "bg-status-offline",
};

const statusLabels: Record<Status, string> = {
  online: "Online",
  away: "Away",
  busy: "Busy",
  offline: "Offline",
};

const sizeClasses = {
  sm: "w-2 h-2",
  md: "w-2.5 h-2.5",
  lg: "w-3 h-3",
};

export function StatusIndicator({
  status,
  size = "md",
  showLabel = false,
  className,
}: StatusIndicatorProps) {
  return (
    <div className={cn("flex items-center gap-1.5", className)}>
      <span
        className={cn(
          "rounded-full flex-shrink-0",
          sizeClasses[size],
          statusColors[status]
        )}
      />
      {showLabel && (
        <span className="text-[10px] text-muted-foreground">
          {statusLabels[status]}
        </span>
      )}
    </div>
  );
}
