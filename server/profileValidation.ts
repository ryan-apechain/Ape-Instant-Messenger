// Retain the existing import path while sharing one strict profile allowlist
// between HTTP validation and the storage-layer boundary.
export { updateProfileSchema as profileUpdateSchema } from "@shared/userProfile";
