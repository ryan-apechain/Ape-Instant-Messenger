import type { RequestHandler } from "express";

export const productionCsp = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
  "font-src 'self' https://fonts.gstatic.com",
  "img-src 'self' https: data: blob:",
  "media-src 'self' https: blob:",
  "connect-src 'self' https: wss:",
  "frame-src https:",
  "worker-src 'self' blob:",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
].join("; ");

export const securityHeaders: RequestHandler = (_req, res, next) => {
  // Vite's development refresh code uses inline scripts; production does not.
  if (process.env.NODE_ENV === "production") {
    res.setHeader("Content-Security-Policy", productionCsp);
  }
  res.setHeader("X-Content-Type-Options", "nosniff");
  next();
};

export function privateRequestLogger(log: (message: string) => void): RequestHandler {
  return (req, res, next) => {
    const start = Date.now();
    res.on("finish", () => {
      if (req.path.startsWith("/api")) {
        // Even URLs and error objects can contain private identifiers or payloads.
        log(`${req.method} API ${res.statusCode} in ${Date.now() - start}ms`);
      }
    });
    next();
  };
}
