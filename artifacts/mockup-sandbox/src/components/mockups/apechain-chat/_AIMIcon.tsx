// @ts-nocheck
// Extracted from client/src/components/retro/AIMIcon.tsx; external services replaced with isolated demo fixtures.
import { cn } from "@/lib/utils";
const apeLogo = "/__mockup/apechain-reference/brand/current-ape-logo.png";

interface AIMIconProps {
  size?: "sm" | "md" | "lg" | "xl";
  className?: string;
  animated?: boolean;
}

const sizeClasses = {
  sm: "w-6 h-6",
  md: "w-10 h-10",
  lg: "w-16 h-16",
  xl: "w-24 h-24",
};

export function AIMIcon({ size = "md", className, animated = false }: AIMIconProps) {
  return (
    <img
      src={apeLogo}
      alt="Ape IM"
      className={cn(
        sizeClasses[size],
        animated && "animate-bounce",
        className
      )}
    />
  );
}

export function ApeIcon({ size = "md", className }: AIMIconProps) {
  return (
    <img
      src={apeLogo}
      alt="Ape IM"
      className={cn(
        sizeClasses[size],
        className
      )}
    />
  );
}
