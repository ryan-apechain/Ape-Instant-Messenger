import { cn } from "@/lib/utils";
import apeLogo from "@assets/8-bit_APE_LOGO_1766369290248.png";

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
