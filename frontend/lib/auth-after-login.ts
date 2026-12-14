import { sanitizeReturnTo } from "./auth-return-to";

export const AFTER_LOGIN_PATH = "/auth/after-login";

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
