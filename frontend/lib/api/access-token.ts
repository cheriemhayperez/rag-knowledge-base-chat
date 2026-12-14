import { getAccessToken } from "@auth0/nextjs-auth0/client";
import { ApiError } from "@/lib/api/errors";

export async function getApiAccessToken(): Promise<string> {
  try {
    const token = await getAccessToken();
    if (typeof token !== "string" || token.trim().length === 0) {
      throw new ApiError(
        "Authentication required. Please sign in again.",
        401,
      );
    }
    return token.trim();
  } catch (error) {
    if (error instanceof ApiError) {
      throw error;
    }
    throw new ApiError(
      "Authentication required. Please sign in again.",
      401,
    );
  }
}
