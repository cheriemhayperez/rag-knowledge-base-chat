import { fetchJson } from "@/lib/api/client";
import { getApiBaseUrl } from "@/lib/config";
import { isMeResult, type MeResult } from "@/lib/me-result";

export type { MeMembership, MeResult, MeUser } from "@/lib/me-result";
export { isMeResult } from "@/lib/me-result";

export async function fetchMe(signal?: AbortSignal): Promise<MeResult> {
  return fetchJson(
    `${getApiBaseUrl()}/api/me`,
    {
      signal,
      errorFallback: "Failed to load your profile",
      invalidFallback: "Unexpected profile response from the server.",
    },
    isMeResult,
  );
}
