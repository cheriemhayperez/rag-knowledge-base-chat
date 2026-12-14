import { APP_LOGIN_PATH } from "./auth-membership-notice";
import { getAppBaseUrl } from "./env";

export function sanitizeReturnTo(
  candidate: string | null | undefined,
  fallback = "/documents",
): string {
  if (!candidate) {
    return fallback;
  }

  const value = candidate.trim();
  if (!value.startsWith("/") || value.startsWith("//")) {
    return fallback;
  }
  if (value.includes("://") || value.includes("\\")) {
    return fallback;
  }
  if (value === "/" || value === APP_LOGIN_PATH) {
    return fallback;
  }
  if (value === "/auth" || value.startsWith("/auth/")) {
    return fallback;
  }
  if (value === "/sign-in" || value.startsWith("/sign-in?")) {
    return fallback;
  }
  // Never send raw invitation tokens through Auth0 transaction state.
  if (/[?&]token=/i.test(value)) {
    return fallback;
  }

  return value;
}

/**
 * Absolute app URL for Auth0 logout `returnTo` (Auth0 rejects relative paths).
 * Prefers the current browser origin; falls back to APP_BASE_URL / AUTH0_BASE_URL.
 * Allows exact `/` (login landing / Allowed Logout URL); strips query for OIDC match.
 * Legacy `/auth/login` logout targets normalize to `/`.
 */
export function toAbsoluteAppUrl(pathAndQuery: string): string {
  const raw = pathAndQuery.trim();
  let path: string;
  if (
    raw === "/" ||
    raw === APP_LOGIN_PATH ||
    raw === "/auth/login" ||
    raw.startsWith("/auth/login?")
  ) {
    path = APP_LOGIN_PATH;
  } else {
    path = sanitizeReturnTo(pathAndQuery, "/documents");
  }
  if (typeof window !== "undefined" && window.location?.origin) {
    return `${window.location.origin}${path === "/" ? "/" : path}`;
  }
  const base = getAppBaseUrl().replace(/\/+$/, "");
  return path === "/" ? `${base}/` : `${base}${path}`;
}

export function returnToFromRequest(pathname: string, search: string): string {
  // Redeem entry must never echo ?token= into returnTo.
  if (pathname === "/invite/redeem") {
    return "/invite/complete";
  }
  // Root is the login page — do not bounce returnTo back to `/`.
  if (pathname === "/" || pathname === "") {
    return "/documents";
  }
  const combined = `${pathname}${search}`;
  return sanitizeReturnTo(combined, "/documents");
}
