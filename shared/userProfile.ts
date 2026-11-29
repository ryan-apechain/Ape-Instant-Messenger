import { z } from "zod";
import type { User } from "./schema";

// These are editable profile attributes, not verified identity claims.
// Reject unknown keys so adding a database column cannot make it client-writable.
export const updateProfileSchema = z.object({
  username: z.string().trim().min(1).max(50),
  email: z.union([z.string().email().max(255), z.literal("")]).nullable(),
  profilePicture: z.string().max(10000).nullable(),
  xUsername: z.string().max(50).nullable(),
  telegramUsername: z.string().max(50).nullable(),
  awayMessage: z.string().max(5000).nullable(),
  status: z.enum(["online", "away", "busy", "offline"]),
  nftPfpContract: z.string().max(255).nullable(),
  nftPfpTokenId: z.string().max(255).nullable(),
  readReceiptsEnabled: z.boolean(),
}).partial().strict().refine((value) => Object.keys(value).length > 0, {
  message: "At least one profile field is required",
});

export type ProfileUpdate = z.infer<typeof updateProfileSchema>;
export type PublicUser = Pick<User, "id" | "username" | "profilePicture" | "status">;

export function toPublicUser(user: PublicUser): PublicUser {
  return {
    id: user.id,
    username: user.username,
    profilePicture: user.profilePicture,
    status: user.status,
  };
}
