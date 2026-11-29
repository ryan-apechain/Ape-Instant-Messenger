import { ObjectStorageService } from "./objectStorage";

export class AttachmentAccessError extends Error {
  constructor() {
    super("Attachment access denied");
  }
}

// This is called at the persistence boundary, not just by one HTTP endpoint.
// In particular, a new message must never establish authorization to a legacy
// object whose ownership cannot be verified.
export async function authorizeMessageAttachments(message: {
  content: string; senderId: string; conversationId: string;
}): Promise<void> {
  const paths = Array.from(message.content.matchAll(/\[img:(\/objects\/[^\]]+)\]/g), (match) => match[1]);
  if (!paths.length) return;
  const service = new ObjectStorageService();
  for (const objectPath of paths) {
    try {
      if (await service.bindToConversation(objectPath, message.senderId, message.conversationId)) continue;
    } catch {
      // Missing objects and storage failures must not allow a reference through.
    }
    throw new AttachmentAccessError();
  }
}
