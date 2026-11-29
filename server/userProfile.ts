import type { User } from "@shared/schema";

// Only the owner may see private profile fields. An explicit allowlist keeps
// future database columns out of other users' lookup responses by default.
export function userProfileForRequester(user: User, requesterId: string) {
  if (user.id === requesterId) return user;

  return {
    id: user.id,
    username: user.username,
    walletAddress: user.walletAddress,
    profilePicture: user.profilePicture,
    awayMessage: user.awayMessage,
    status: user.status,
    nftPfpContract: user.nftPfpContract,
    nftPfpTokenId: user.nftPfpTokenId,
    createdAt: user.createdAt,
  };
}
