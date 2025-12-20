import { cn } from "@/lib/utils";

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
    <div
      className={cn(
        "flex items-center justify-center bg-aim-blue rounded-none",
        sizeClasses[size],
        animated && "animate-bounce",
        className
      )}
    >
      <svg
        viewBox="0 0 100 100"
        className="w-full h-full p-1"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        <path
          d="M50 15C42 15 36 22 36 32L36 38C36 38 30 42 30 50C30 58 36 62 36 62L36 68C36 78 42 85 50 85C58 85 64 78 64 68L64 62C64 62 70 58 70 50C70 42 64 38 64 38L64 32C64 22 58 15 50 15Z"
          fill="#FFCC00"
        />
        <circle cx="42" cy="42" r="4" fill="#000" />
        <circle cx="58" cy="42" r="4" fill="#000" />
        <path
          d="M42 55C42 55 46 60 50 60C54 60 58 55 58 55"
          stroke="#000"
          strokeWidth="2"
          strokeLinecap="round"
        />
        <path
          d="M35 70L30 85"
          stroke="#FFCC00"
          strokeWidth="8"
          strokeLinecap="round"
        />
        <path
          d="M65 70L70 85"
          stroke="#FFCC00"
          strokeWidth="8"
          strokeLinecap="round"
        />
      </svg>
    </div>
  );
}

export function ApeIcon({ size = "md", className }: AIMIconProps) {
  return (
    <div
      className={cn(
        "flex items-center justify-center bg-gradient-to-br from-amber-600 to-amber-800 rounded-md",
        sizeClasses[size],
        className
      )}
    >
      <svg
        viewBox="0 0 100 100"
        className="w-full h-full p-1"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        <ellipse cx="50" cy="55" rx="35" ry="30" fill="#8B4513" />
        <ellipse cx="50" cy="50" rx="28" ry="25" fill="#D2691E" />
        <circle cx="25" cy="45" r="10" fill="#8B4513" />
        <circle cx="75" cy="45" r="10" fill="#8B4513" />
        <circle cx="25" cy="45" r="6" fill="#D2691E" />
        <circle cx="75" cy="45" r="6" fill="#D2691E" />
        <ellipse cx="50" cy="55" rx="18" ry="15" fill="#F4A460" />
        <circle cx="38" cy="45" r="5" fill="white" />
        <circle cx="62" cy="45" r="5" fill="white" />
        <circle cx="39" cy="46" r="2.5" fill="black" />
        <circle cx="63" cy="46" r="2.5" fill="black" />
        <ellipse cx="50" cy="58" rx="6" ry="4" fill="#8B4513" />
        <circle cx="47" cy="57" r="1.5" fill="black" />
        <circle cx="53" cy="57" r="1.5" fill="black" />
        <path
          d="M42 68C42 68 46 72 50 72C54 72 58 68 58 68"
          stroke="#8B4513"
          strokeWidth="2"
          strokeLinecap="round"
        />
      </svg>
    </div>
  );
}
