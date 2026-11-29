export const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;
export const ALLOWED_UPLOAD_TYPES = new Set([
  "image/jpeg", "image/png", "image/gif", "image/webp",
  "audio/webm", "audio/ogg", "audio/wav", "audio/mpeg", "audio/mp4",
]);

export function validUploadMetadata(size: unknown, contentType: unknown): boolean {
  return Number.isSafeInteger(size) && (size as number) > 0 &&
    (size as number) <= MAX_UPLOAD_BYTES &&
    typeof contentType === "string" && ALLOWED_UPLOAD_TYPES.has(contentType);
}

// Do not trust a browser-supplied MIME type, especially for active content.
export function matchesUploadType(data: Buffer, type: string): boolean {
  const starts = (...bytes: number[]) => data.subarray(0, bytes.length).equals(Buffer.from(bytes));
  switch (type) {
    case "image/jpeg": return starts(0xff, 0xd8, 0xff);
    case "image/png": return starts(137, 80, 78, 71, 13, 10, 26, 10);
    case "image/gif": return /^GIF8[79]a/.test(data.subarray(0, 6).toString());
    case "image/webp": return data.toString("ascii", 0, 4) === "RIFF" && data.toString("ascii", 8, 12) === "WEBP";
    case "audio/webm": return starts(0x1a, 0x45, 0xdf, 0xa3);
    case "audio/ogg": return data.toString("ascii", 0, 4) === "OggS";
    case "audio/wav": return data.toString("ascii", 0, 4) === "RIFF" && data.toString("ascii", 8, 12) === "WAVE";
    case "audio/mpeg": return data.toString("ascii", 0, 3) === "ID3" || (data[0] === 0xff && (data[1] & 0xe0) === 0xe0);
    case "audio/mp4": return data.toString("ascii", 4, 8) === "ftyp";
    default: return false;
  }
}
