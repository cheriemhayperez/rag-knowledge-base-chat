import { createHash, randomBytes } from "node:crypto";

/** Default invitation lifetime (7 days). */
export const INVITATION_TTL_MS = 7 * 24 * 60 * 60 * 1000;

/** Redemption session lifetime (15 minutes). */
export const REDEEM_SESSION_TTL_MS = 15 * 60 * 1000;

const TOKEN_BYTE_LENGTH = 32;

/**
 * Generate a cryptographically secure invitation token (256 bits).
 * Returned once to the caller for delivery; never persist or log the raw value.
 */
export function generateInvitationToken(): string {
  return randomBytes(TOKEN_BYTE_LENGTH).toString("base64url");
}

/**
 * Generate an opaque redemption session ID (256 bits, base64url).
 * Returned once to Next.js; never persist or log the raw value.
 */
export function generateRedeemSessionId(): string {
  return randomBytes(TOKEN_BYTE_LENGTH).toString("base64url");
}

/**
 * SHA-256 hash of a raw token, encoded as lowercase hex for stable DB storage/lookup.
 */
export function hashInvitationToken(rawToken: string): string {
  const trimmed = rawToken.trim();
  if (!trimmed) {
    throw new Error("Invitation token is required");
  }
  return createHash("sha256").update(trimmed, "utf8").digest("hex");
}

export function invitationExpiresAt(from = new Date()): Date {
  return new Date(from.getTime() + INVITATION_TTL_MS);
}

export function redeemSessionExpiresAt(from = new Date()): Date {
  return new Date(from.getTime() + REDEEM_SESSION_TTL_MS);
}

export function normalizeInvitationEmail(email: string): string {
  return email.trim().toLowerCase();
}
