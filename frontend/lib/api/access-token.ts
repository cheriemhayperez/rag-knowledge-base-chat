import { getAccessToken } from "@auth0/nextjs-auth0/client";
import { ApiError } from "@/lib/api/errors";
import {
  clearApiAccessTokenCache,
  getAccessTokenInflight,
  readCachedAccessToken,
  readJwtExpiryMs,
  rememberAccessToken,
  setAccessTokenInflight,
} from "@/lib/api/access-token-cache";

export { clearApiAccessTokenCache };

export async function getApiAccessToken(): Promise<string> {
  const cached = readCachedAccessToken();
  if (cached) {
    return cached;
  }

  const existing = getAccessTokenInflight();
  if (existing) {
    return existing;
  }

  const request = (async () => {
    try {
      const token = await getAccessToken();
      if (typeof token !== "string" || token.trim().length === 0) {
        throw new ApiError(
          "Authentication required. Please sign in again.",
          401,
        );
      }
      const value = token.trim();
      rememberAccessToken(value, readJwtExpiryMs(value) ?? undefined);
      return value;
    } catch (error) {
      clearApiAccessTokenCache();
      if (error instanceof ApiError) {
        throw error;
      }
      throw new ApiError(
        "Authentication required. Please sign in again.",
        401,
      );
    } finally {
      setAccessTokenInflight(null);
    }
  })();

  setAccessTokenInflight(request);
  return request;
}
