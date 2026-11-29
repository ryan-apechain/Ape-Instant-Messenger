import { Storage, File } from "@google-cloud/storage";
import { Response } from "express";
import { randomUUID } from "crypto";
import {
  ObjectAclPolicy,
  ObjectPermission,
  canAccessObject,
  getObjectAclPolicy,
  setObjectAclPolicy,
  ObjectAccessGroupType,
} from "./objectAcl";
import { validUploadMetadata } from "./uploadPolicy";
import { storage } from "../../storage";

const REPLIT_SIDECAR_ENDPOINT = "http://127.0.0.1:1106";

// The object storage client is used to interact with the object storage service.
export const objectStorageClient = new Storage({
  credentials: {
    audience: "replit",
    subject_token_type: "access_token",
    token_url: `${REPLIT_SIDECAR_ENDPOINT}/token`,
    type: "external_account",
    credential_source: {
      url: `${REPLIT_SIDECAR_ENDPOINT}/credential`,
      format: {
        type: "json",
        subject_token_field_name: "access_token",
      },
    },
    universe_domain: "googleapis.com",
  },
  projectId: "",
});

export class ObjectNotFoundError extends Error {
  constructor() {
    super("Object not found");
    this.name = "ObjectNotFoundError";
    Object.setPrototypeOf(this, ObjectNotFoundError.prototype);
  }
}

// The object storage service is used to interact with the object storage service.
export class ObjectStorageService {
  constructor() {}

  // Gets the public object search paths.
  getPublicObjectSearchPaths(): Array<string> {
    const pathsStr = process.env.PUBLIC_OBJECT_SEARCH_PATHS || "";
    const paths = Array.from(
      new Set(
        pathsStr
          .split(",")
          .map((path) => path.trim())
          .filter((path) => path.length > 0)
      )
    );
    if (paths.length === 0) {
      throw new Error(
        "PUBLIC_OBJECT_SEARCH_PATHS not set. Create a bucket in 'Object Storage' " +
          "tool and set PUBLIC_OBJECT_SEARCH_PATHS env var (comma-separated paths)."
      );
    }
    return paths;
  }

  // Gets the private object directory.
  getPrivateObjectDir(): string {
    const dir = process.env.PRIVATE_OBJECT_DIR || "";
    if (!dir) {
      throw new Error(
        "PRIVATE_OBJECT_DIR not set. Create a bucket in 'Object Storage' " +
          "tool and set PRIVATE_OBJECT_DIR env var."
      );
    }
    return dir;
  }

  // Search for a public object from the search paths.
  async searchPublicObject(filePath: string): Promise<File | null> {
    for (const searchPath of this.getPublicObjectSearchPaths()) {
      const fullPath = `${searchPath}/${filePath}`;

      // Full path format: /<bucket_name>/<object_name>
      const { bucketName, objectName } = parseObjectPath(fullPath);
      const bucket = objectStorageClient.bucket(bucketName);
      const file = bucket.file(objectName);

      // Check if file exists
      const [exists] = await file.exists();
      if (exists) {
        return file;
      }
    }

    return null;
  }

  // Downloads an object to the response.
  async downloadObject(file: File, res: Response) {
    try {
      // Get file metadata
      const [metadata] = await file.getMetadata();
      // Set appropriate headers
      res.set({
        "Content-Type": metadata.contentType || "application/octet-stream",
        "Content-Length": metadata.size,
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
        "Content-Security-Policy": "default-src 'none'; sandbox",
      });

      // Stream the file to the response
      const stream = file.createReadStream();

      stream.on("error", (err) => {
        console.error("Stream error:", err);
        if (!res.headersSent) {
          res.status(500).json({ error: "Error streaming file" });
        }
      });

      stream.pipe(res);
    } catch (error) {
      console.error("Error downloading file:", error);
      if (!res.headersSent) {
        res.status(500).json({ error: "Error downloading file" });
      }
    }
  }

  // Gets the upload URL for an object entity.
  async getObjectEntityUploadURL(options: {
    userId: string; size: number; contentType: string; conversationId?: string;
  }): Promise<string> {
    if (!options.userId || !validUploadMetadata(options.size, options.contentType)) {
      throw new Error("Invalid upload metadata");
    }
    const privateObjectDir = this.getPrivateObjectDir();
    if (!privateObjectDir) {
      throw new Error(
        "PRIVATE_OBJECT_DIR not set. Create a bucket in 'Object Storage' " +
          "tool and set PRIVATE_OBJECT_DIR env var."
      );
    }

    const objectId = randomUUID();
    const fullPath = `${privateObjectDir}/uploads/${objectId}`;

    const { bucketName, objectName } = parseObjectPath(fullPath);

    // Persist ownership before returning an upload URL. Uploads go through the
    // server so both actual byte length and content type can be enforced.
    await objectStorageClient.bucket(bucketName).file(objectName).save(Buffer.alloc(0), {
      resumable: false,
      preconditionOpts: { ifGenerationMatch: 0 },
      metadata: {
        contentType: options.contentType,
        metadata: {
          "custom:aclPolicy": JSON.stringify({
            owner: options.userId,
            visibility: "private",
            aclRules: options.conversationId ? [{
              group: { type: ObjectAccessGroupType.CONVERSATION, id: options.conversationId },
              permission: ObjectPermission.READ,
            }] : [],
          }),
          uploadSize: String(options.size),
          uploadExpires: String(Date.now() + 15 * 60 * 1000),
          uploadComplete: "false",
        },
      },
    });
    return `/api/uploads/${objectId}`;
  }

  // Gets the object entity file from the object path.
  async getObjectEntityFile(objectPath: string): Promise<File> {
    if (!objectPath.startsWith("/objects/")) {
      throw new ObjectNotFoundError();
    }

    const parts = objectPath.slice(1).split("/");
    if (parts.length < 2) {
      throw new ObjectNotFoundError();
    }

    const entityId = parts.slice(1).join("/");
    let entityDir = this.getPrivateObjectDir();
    if (!entityDir.endsWith("/")) {
      entityDir = `${entityDir}/`;
    }
    const objectEntityPath = `${entityDir}${entityId}`;
    const { bucketName, objectName } = parseObjectPath(objectEntityPath);
    const bucket = objectStorageClient.bucket(bucketName);
    const objectFile = bucket.file(objectName);
    const [exists] = await objectFile.exists();
    if (!exists) {
      throw new ObjectNotFoundError();
    }
    return objectFile;
  }

  normalizeObjectEntityPath(
    rawPath: string,
  ): string {
    if (/^\/api\/uploads\/[0-9a-f-]+$/.test(rawPath)) {
      return rawPath.replace("/api/uploads/", "/objects/uploads/");
    }
    if (!rawPath.startsWith("https://storage.googleapis.com/")) {
      return rawPath;
    }
  
    // Extract the path from the URL by removing query parameters and domain
    const url = new URL(rawPath);
    const rawObjectPath = url.pathname;
  
    let objectEntityDir = this.getPrivateObjectDir();
    if (!objectEntityDir.endsWith("/")) {
      objectEntityDir = `${objectEntityDir}/`;
    }
  
    if (!rawObjectPath.startsWith(objectEntityDir)) {
      return rawObjectPath;
    }
  
    // Extract the entity ID from the path
    const entityId = rawObjectPath.slice(objectEntityDir.length);
    return `/objects/${entityId}`;
  }

  // Tries to set the ACL policy for the object entity and return the normalized path.
  async trySetObjectEntityAclPolicy(
    rawPath: string,
    aclPolicy: ObjectAclPolicy
  ): Promise<string> {
    const normalizedPath = this.normalizeObjectEntityPath(rawPath);
    if (!normalizedPath.startsWith("/")) {
      return normalizedPath;
    }

    const objectFile = await this.getObjectEntityFile(normalizedPath);
    await setObjectAclPolicy(objectFile, aclPolicy);
    return normalizedPath;
  }

  async bindToConversation(objectPath: string, userId: string, conversationId: string): Promise<boolean> {
    const file = await this.getObjectEntityFile(objectPath);
    const [metadata] = await file.getMetadata();
    const policy = await getObjectAclPolicy(file);
    if (!policy || policy.visibility !== "private" || policy.owner !== userId ||
      metadata.metadata?.uploadComplete !== "true") return false;
    const rules = policy.aclRules || [];
    if (rules.some((rule) => rule.group.type !== ObjectAccessGroupType.CONVERSATION ||
      rule.group.id !== conversationId)) return false;
    const boundPolicy: ObjectAclPolicy = {
      owner: userId, visibility: "private",
      aclRules: [{
        group: { type: ObjectAccessGroupType.CONVERSATION, id: conversationId },
        permission: ObjectPermission.READ,
      }],
    };
    await file.setMetadata({
      metadata: { ...metadata.metadata, "custom:aclPolicy": JSON.stringify(boundPolicy) },
    }, { ifMetagenerationMatch: Number(metadata.metageneration) });
    return true;
  }

  // A profile image is intentionally shared with signed-in users, unlike
  // conversation media. Never allow a private chat attachment to be published.
  async publishProfileImage(objectPath: string, userId: string): Promise<boolean> {
    const file = await this.getObjectEntityFile(objectPath);
    const [metadata] = await file.getMetadata();
    const policy = await getObjectAclPolicy(file);
    if (!policy || policy.owner !== userId || policy.aclRules?.length ||
      metadata.metadata?.uploadComplete !== "true" || !metadata.contentType?.startsWith("image/")) return false;
    await file.setMetadata({
      metadata: {
        ...metadata.metadata,
        "custom:aclPolicy": JSON.stringify({ owner: userId, visibility: "public" }),
      },
    }, { ifMetagenerationMatch: Number(metadata.metageneration) });
    return true;
  }

  // Checks if the user can access the object entity.
  async canAccessObjectEntity({
    userId,
    objectFile,
    requestedPermission,
  }: {
    userId?: string;
    objectFile: File;
    requestedPermission?: ObjectPermission;
  }): Promise<boolean> {
    const permission = requestedPermission ?? ObjectPermission.READ;
    const allowed = await canAccessObject({
      userId,
      objectFile,
      requestedPermission: permission,
    });
    if (allowed || !userId || permission !== ObjectPermission.READ) return allowed;
    if (await getObjectAclPolicy(objectFile)) return false;

    // Preserve access to pre-ACL messages without treating all legacy objects
    // as public, and without assigning ownership based on a caller's claim.
    const objectPath = this.normalizeObjectEntityPath(
      `https://storage.googleapis.com/${objectFile.bucket.name}/${objectFile.name}`,
    );
    if (!/^\/objects\/uploads\/[0-9a-f-]{36}$/.test(objectPath)) return false;
    const conversations = await storage.getLegacyObjectConversations(objectPath);
    for (const conversationId of conversations) {
      const conversation = await storage.getConversationWithDetails(conversationId);
      if (conversation?.participants.some((p: { userId: string }) => p.userId === userId)) return true;
    }
    // Existing profile images were deliberately shared too. A private message
    // reference takes precedence, so using its path as an avatar cannot publish it.
    if (conversations.length === 0) {
      const [metadata] = await objectFile.getMetadata();
      return !!metadata.contentType?.startsWith("image/") && await storage.isProfileImage(objectPath);
    }
    return false;
  }
}
function parseObjectPath(path: string): {
  bucketName: string;
  objectName: string;
} {
  if (!path.startsWith("/")) {
    path = `/${path}`;
  }
  const pathParts = path.split("/");
  if (pathParts.length < 3) {
    throw new Error("Invalid path: must contain at least a bucket name");
  }

  const bucketName = pathParts[1];
  const objectName = pathParts.slice(2).join("/");

  return {
    bucketName,
    objectName,
  };
}
