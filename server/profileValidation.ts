import { z } from "zod";

// Explicitly list fields; never derive this from all columns in the users table.
export const profileUpdateSchema = z.object({
  username: z.string().trim().min(1).max(50),
  email: z.string().max(255).nullable(),
  profilePicture: z.string().max(10000).nullable(),
  xUsername: z.string().max(50).nullable(),
  telegramUsername: z.string().max(50).nullable(),
  awayMessage: z.string().max(5000).nullable(),
  // This is user-selectable presence, not an account role or moderation status.
  status: z.enum(["online", "away", "busy", "offline"]),
  nftPfpContract: z.string().max(255).nullable(),
  nftPfpTokenId: z.string().max(255).nullable(),
  readReceiptsEnabled: z.boolean(),
}).partial().strict().refine((value) => Object.keys(value).length > 0, "No editable fields supplied");
