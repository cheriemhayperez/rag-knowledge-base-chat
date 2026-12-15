import type { ClientMeFailureKind } from "@/features/auth/types/access";
import { ApiError } from "@/lib/api/errors";

export type { ClientMeFailureKind } from "@/features/auth/types/access";

export function isAbortError(error: unknown): boolean {
  return (
    (typeof DOMException !== "undefined" &&
      error instanceof DOMException &&
      error.name === "AbortError") ||
    (error instanceof Error && error.name === "AbortError")
  );
}

/** 401 is not revoke. Only 403 is a confirmed deny. */
export function classifyClientMeFailure(error: unknown): ClientMeFailureKind {
  if (error instanceof ApiError) {
    if (error.status === 401) {
      return "unauthorized";
    }
    if (error.status === 403) {
      if (/user is not provisioned/i.test(error.message)) {
        return "needs_onboarding";
      }
      return "deny_membership";
    }
    return "unavailable";
  }
  return "unavailable";
}
