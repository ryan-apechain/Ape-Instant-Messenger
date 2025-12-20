import { verifyMessage } from "viem";
import crypto from "crypto";

// Store for auth challenges (in production, use Redis or database)
const authChallenges = new Map<string, { challenge: string; expiresAt: number }>();

// Store for authenticated sessions (wallet address -> session info)
const sessions = new Map<string, { userId: string; walletAddress: string; expiresAt: number }>();

export interface AuthSession {
  userId: string;
  walletAddress: string;
  expiresAt: number;
}

// Generate a random challenge for the user to sign
export function generateAuthChallenge(walletAddress: string): string {
  const challenge = `Sign this message to authenticate with Ape Instant Messenger.\n\nWallet: ${walletAddress}\nNonce: ${crypto.randomBytes(16).toString("hex")}\nTimestamp: ${Date.now()}`;
  
  // Store challenge with 5 minute expiry
  authChallenges.set(walletAddress.toLowerCase(), {
    challenge,
    expiresAt: Date.now() + 5 * 60 * 1000,
  });
  
  return challenge;
}

// Verify the signed message and create a session
export async function verifyAuthSignature(
  walletAddress: string,
  signature: string
): Promise<{ valid: boolean; sessionToken?: string; error?: string }> {
  const key = walletAddress.toLowerCase();
  const stored = authChallenges.get(key);
  
  if (!stored) {
    return { valid: false, error: "No pending challenge found. Please request a new one." };
  }
  
  if (Date.now() > stored.expiresAt) {
    authChallenges.delete(key);
    return { valid: false, error: "Challenge expired. Please request a new one." };
  }
  
  try {
    // Verify the signature using viem
    const isValid = await verifyMessage({
      address: walletAddress as `0x${string}`,
      message: stored.challenge,
      signature: signature as `0x${string}`,
    });
    
    if (!isValid) {
      return { valid: false, error: "Invalid signature" };
    }
    
    // Clear the used challenge
    authChallenges.delete(key);
    
    // Generate session token
    const sessionToken = crypto.randomBytes(32).toString("hex");
    
    return { valid: true, sessionToken };
  } catch (error: any) {
    console.error("Signature verification error:", error);
    return { valid: false, error: "Failed to verify signature" };
  }
}

// Create a session for an authenticated user
export function createSession(sessionToken: string, userId: string, walletAddress: string): AuthSession {
  const session: AuthSession = {
    userId,
    walletAddress: walletAddress.toLowerCase(),
    expiresAt: Date.now() + 24 * 60 * 60 * 1000, // 24 hours
  };
  
  sessions.set(sessionToken, session);
  return session;
}

// Get session by token
export function getSession(sessionToken: string): AuthSession | undefined {
  const session = sessions.get(sessionToken);
  
  if (!session) {
    return undefined;
  }
  
  if (Date.now() > session.expiresAt) {
    sessions.delete(sessionToken);
    return undefined;
  }
  
  return session;
}

// Invalidate a session
export function invalidateSession(sessionToken: string): void {
  sessions.delete(sessionToken);
}

// Get all active sessions for cleanup
export function cleanupExpiredSessions(): void {
  const now = Date.now();
  
  for (const [token, session] of sessions.entries()) {
    if (now > session.expiresAt) {
      sessions.delete(token);
    }
  }
  
  for (const [wallet, challenge] of authChallenges.entries()) {
    if (now > challenge.expiresAt) {
      authChallenges.delete(wallet);
    }
  }
}

// Run cleanup every 5 minutes
setInterval(cleanupExpiredSessions, 5 * 60 * 1000);
