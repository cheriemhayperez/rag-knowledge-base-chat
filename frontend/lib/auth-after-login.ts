import { isMeResult, type MeResult } from "@/lib/me-result";
import { sanitizeReturnTo } from "./auth-return-to";

export const AFTER_LOGIN_PATH = "/auth/after-login";

export function isMembershipExemptReturnTo(returnTo: string): boolean {
  return returnTo === "/invite/complete" || returnTo.startsWith("/invite/");
}

export function resolvePostLoginDestination(
  raw: string | null | undefined,
): string {
  const value = raw?.trim() ?? "";
  if (value === AFTER_LOGIN_PATH || value.startsWith(`${AFTER_LOGIN_PATH}?`)) {
    try {
      const nested = new URL(value, "http://auth.local").searchParams.get(
        "returnTo",
      );
      return sanitizeReturnTo(nested, "/documents");
    } catch {
      return "/documents";
    }
  }
  return sanitizeReturnTo(raw, "/documents");
}

export function buildAfterLoginPath(
  rawReturnTo: string | null | undefined,
): string {
  const destination = resolvePostLoginDestination(rawReturnTo);
  const params = new URLSearchParams();
  params.set("returnTo", destination);
  return `${AFTER_LOGIN_PATH}?${params.toString()}`;
}

export type AfterLoginMeDecision =
  | { kind: "allow"; me: MeResult }
  | { kind: "deny_membership" }
  | { kind: "unauthorized" }
  | { kind: "unavailable" };

export function decideAfterLoginFromMe(options: {
  status: number | null;
  body: unknown;
  networkError?: boolean;
}): AfterLoginMeDecision {
  if (options.networkError || options.status === null) {
    return { kind: "unavailable" };
  }

  const status = options.status;
  if (status === 401) {
    return { kind: "unauthorized" };
  }

  if (status === 403) {
    return { kind: "deny_membership" };
  }

  if (status >= 500 || status === 429) {
    return { kind: "unavailable" };
  }

  if (status !== 200) {
    return { kind: "unavailable" };
  }

  if (!isMeResult(options.body)) {
    return { kind: "unavailable" };
  }

  if (options.body.memberships.length === 0) {
    return { kind: "deny_membership" };
  }

  return { kind: "allow", me: options.body };
}
