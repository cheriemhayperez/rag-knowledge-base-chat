import type { AuthPayload } from "../types/auth.js";
import { normalizeInvitationEmail } from "../utils/invitationToken.js";

export const GOOGLE_OAUTH_CONNECTION = "google-oauth2";

export type TrustedGoogleIdentity = {
  sub: string;
  emailNormalized: string;
  connection: typeof GOOGLE_OAUTH_CONNECTION;
};


function isPlausibleNormalizedEmail(email: string): boolean {
  if (!email || email.includes(" ")) {
    return false;
  }
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

export function acceptTrustedGoogleIdentity(
  payload: AuthPayload | null | undefined,
): TrustedGoogleIdentity | null {
  if (!payload) {
    return null;
  }

  const sub = typeof payload.sub === "string" ? payload.sub.trim() : "";
  if (!sub) {
    return null;
  }

  if (payload.connection !== GOOGLE_OAUTH_CONNECTION) {
    return null;
  }

  if (payload.emailVerified !== true) {
    return null;
  }

  if (typeof payload.namespacedEmail !== "string") {
    return null;
  }

  const emailNormalized = normalizeInvitationEmail(payload.namespacedEmail);
  if (!isPlausibleNormalizedEmail(emailNormalized)) {
    return null;
  }

  return {
    sub,
    emailNormalized,
    connection: GOOGLE_OAUTH_CONNECTION,
  };
}
