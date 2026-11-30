import type { IncomingMessage } from "http";
import type { Request, Response, NextFunction } from "express";

const COOKIE_NAME = "ape_im_session";

export function cookieSessionToken(req: IncomingMessage): string | undefined {
  return req.headers.cookie?.split(";")
    .map((part) => part.trim())
    .find((part) => part.startsWith(`${COOKIE_NAME}=`))
    ?.slice(COOKIE_NAME.length + 1);
}

// Keep explicit bearer authentication available for external SDK consumers.
export function requestSessionToken(req: IncomingMessage): string | undefined {
  const header = req.headers["x-session-token"];
  return typeof header === "string" ? header : cookieSessionToken(req);
}

export function setSessionCookie(res: Response, token: string, expiresAt: number) {
  res.cookie(COOKIE_NAME, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict",
    path: "/",
    expires: new Date(expiresAt),
  });
}

export function clearSessionCookie(res: Response) {
  res.clearCookie(COOKIE_NAME, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict",
    path: "/",
  });
}

export function isSameOrigin(req: IncomingMessage): boolean {
  if (!req.headers.origin) return false;
  try {
    const origin = new URL(req.headers.origin);
    if (!["http:", "https:"].includes(origin.protocol) || origin.origin !== req.headers.origin) return false;
    // Compare to the actual Host, never a client-supplied forwarded host.
    return origin.host === req.headers.host;
  } catch {
    return false;
  }
}

export function protectCookieRequests(req: Request, res: Response, next: NextFunction) {
  const cookieFlow = cookieSessionToken(req) || req.headers["x-session-mode"] === "cookie";
  if (cookieFlow && !["GET", "HEAD", "OPTIONS"].includes(req.method) && !isSameOrigin(req)) {
    return res.status(403).json({ error: "Cross-origin request denied" });
  }
  next();
}
