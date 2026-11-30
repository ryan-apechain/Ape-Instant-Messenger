import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { displayName } from "@/lib/chatPresentation";
import type { User } from "@shared/schema";

export function MemberAvatar({ user, className = "" }: { user?: User | null; className?: string }) {
  return <Avatar className={`ape-chat__avatar ${className}`} isNftVerified={!!user?.nftPfpContract}>
    <AvatarImage src={user?.profilePicture || undefined} alt="" />
    <AvatarFallback>{displayName(user).slice(0, 2).toUpperCase()}</AvatarFallback>
  </Avatar>;
}
