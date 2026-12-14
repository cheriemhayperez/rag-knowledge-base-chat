import type { AuthPayload } from "../types/auth.js";
import { getAuth0ClaimNamespace } from "../config/env.js";

export function getAuth0ClaimEmail(): string {
  return `${getAuth0ClaimNamespace()}/email`;
}

export function getAuth0ClaimEmailVerified(): string {
  return `${getAuth0ClaimNamespace()}/email_verified`;
}

export function getAuth0ClaimConnection(): string {
  return `${getAuth0ClaimNamespace()}/connection`;
}

export function authPayloadFromAccessTokenClaims(
  payload: Record<string, unknown> | undefined | null,
): AuthPayload | null {
  if (!payload || typeof payload !== "object") {
    return null;
  }

  const sub = typeof payload.sub === "string" ? payload.sub.trim() : "";
  if (!sub) {
    return null;
  }

  const result: AuthPayload = { sub };

  if (typeof payload.email === "string") {
    result.email = payload.email;
  }

  const namespacedEmail = payload[getAuth0ClaimEmail()];
  if (typeof namespacedEmail === "string") {
    result.namespacedEmail = namespacedEmail;
  }

  const emailVerified = payload[getAuth0ClaimEmailVerified()];
  if (typeof emailVerified === "boolean") {
    result.emailVerified = emailVerified;
  }

  const connection = payload[getAuth0ClaimConnection()];
  if (typeof connection === "string") {
    result.connection = connection;
  }

  return result;
}
