const EXPIRY_SKEW_MS = 30_000;
const FALLBACK_TTL_MS = 60_000;

let cachedToken: { value: string; expiresAt: number } | null = null;
let inflight: Promise<string> | null = null;

export function readCachedAccessToken(): string | null {
  if (!cachedToken) {
    return null;
  }
  if (cachedToken.expiresAt - EXPIRY_SKEW_MS <= Date.now()) {
    cachedToken = null;
    return null;
  }
  return cachedToken.value;
}

export function rememberAccessToken(value: string, expiresAt?: number): void {
  cachedToken = {
    value,
    expiresAt: expiresAt ?? Date.now() + FALLBACK_TTL_MS,
  };
}

export function getAccessTokenInflight(): Promise<string> | null {
  return inflight;
}

export function setAccessTokenInflight(promise: Promise<string> | null): void {
  inflight = promise;
}

export function clearApiAccessTokenCache(): void {
  cachedToken = null;
  inflight = null;
}

export function readJwtExpiryMs(token: string): number | null {
  const parts = token.split(".");
  if (parts.length < 2) {
    return null;
  }
  try {
    const payload = JSON.parse(
      atob(parts[1].replace(/-/g, "+").replace(/_/g, "/")),
    ) as { exp?: unknown };
    if (typeof payload.exp !== "number") {
      return null;
    }
    return payload.exp * 1000;
  } catch {
    return null;
  }
}
