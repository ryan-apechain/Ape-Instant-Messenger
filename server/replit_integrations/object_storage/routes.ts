import express, { type Express, type RequestHandler } from "express";
import { ObjectStorageService, ObjectNotFoundError } from "./objectStorage";
import { ObjectPermission } from "./objectAcl";
import { MAX_UPLOAD_BYTES, validUploadMetadata, matchesUploadType } from "./uploadPolicy";

export function registerObjectStorageRoutes(app: Express, authMiddleware: RequestHandler): void {
  const service = new ObjectStorageService();

  app.post("/api/uploads/request-url", authMiddleware, async (req, res) => {
    const { name, size, contentType } = req.body;
    if (typeof name !== "string" || !name.trim() || name.length > 255 ||
      !validUploadMetadata(size, contentType)) {
      return res.status(400).json({ error: "A filename, supported image/audio type and size from 1 byte to 10 MiB are required" });
    }
    try {
      const uploadURL = await service.getObjectEntityUploadURL({
        userId: req.authSession!.userId, size, contentType,
      });
      return res.json({
        uploadURL, objectPath: service.normalizeObjectEntityPath(uploadURL),
        metadata: { name, size, contentType },
      });
    } catch (error) {
      console.error("Error preparing upload:", error);
      return res.status(500).json({ error: "Failed to prepare upload" });
    }
  });

  // Unlike a bearer signed URL, this endpoint enforces identity and actual bytes.
  app.put("/api/uploads/:id", authMiddleware,
    express.raw({ type: () => true, limit: MAX_UPLOAD_BYTES }),
    async (req, res) => {
      if (!/^[0-9a-f-]{36}$/.test(req.params.id)) return res.sendStatus(404);
      try {
        const file = await service.getObjectEntityFile(`/objects/uploads/${req.params.id}`);
        if (!await service.canAccessObjectEntity({
          userId: req.authSession!.userId, objectFile: file, requestedPermission: ObjectPermission.WRITE,
        })) return res.sendStatus(403);
        const [metadata] = await file.getMetadata();
        const custom = metadata.metadata || {};
        if (custom.uploadComplete !== "false" || Number(custom.uploadExpires) <= Date.now()) {
          return res.status(409).json({ error: "Upload expired or already completed" });
        }
        const type = req.get("Content-Type") || "";
        if (!Buffer.isBuffer(req.body) || req.body.length !== Number(custom.uploadSize) ||
          !validUploadMetadata(req.body.length, type) || type !== metadata.contentType ||
          !matchesUploadType(req.body, type)) {
          return res.status(400).json({ error: "File size or content type does not match the upload" });
        }
        await file.save(req.body, {
          resumable: false,
          preconditionOpts: { ifGenerationMatch: Number(metadata.generation) },
          metadata: {
            contentType: type,
            cacheControl: "private, no-store",
            metadata: { ...custom, uploadComplete: "true" },
          },
        });
        return res.sendStatus(204);
      } catch (error: any) {
        if (error instanceof ObjectNotFoundError) return res.sendStatus(404);
        if (error.code === 412) return res.sendStatus(409);
        console.error("Error uploading object:", error);
        return res.status(500).json({ error: "Failed to upload object" });
      }
    });

  app.get("/objects/:objectPath(*)", authMiddleware, async (req, res) => {
    res.set("Cache-Control", "private, no-store");
    try {
      const file = await service.getObjectEntityFile(req.path);
      if (!await service.canAccessObjectEntity({
        userId: req.authSession!.userId, objectFile: file, requestedPermission: ObjectPermission.READ,
      })) return res.status(403).json({ error: "Access denied" });
      const [metadata] = await file.getMetadata();
      if (metadata.metadata?.uploadComplete === "false") return res.sendStatus(404);
      await service.downloadObject(file, res);
    } catch (error) {
      if (error instanceof ObjectNotFoundError) return res.status(404).json({ error: "Object not found" });
      console.error("Error serving object:", error);
      return res.status(500).json({ error: "Failed to serve object" });
    }
  });
}
