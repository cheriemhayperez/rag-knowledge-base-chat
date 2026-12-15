import { fetchJson } from "@/lib/api/client";
import { apiUrl } from "@/lib/api/url";
import type { CreateBusinessResult } from "@/features/auth/types/business";

export type {
  CreatedBusiness,
  CreatedOwnerMembership,
  CreateBusinessResult,
} from "@/features/auth/types/business";

function isCreateBusinessResult(body: unknown): body is CreateBusinessResult {
  if (!body || typeof body !== "object") {
    return false;
  }
  const value = body as Record<string, unknown>;
  const business = value.business;
  const membership = value.membership;
  if (!business || typeof business !== "object") {
    return false;
  }
  if (!membership || typeof membership !== "object") {
    return false;
  }
  const company = business as Record<string, unknown>;
  const owner = membership as Record<string, unknown>;
  return (
    typeof company.id === "string" &&
    typeof company.name === "string" &&
    typeof company.slug === "string" &&
    typeof owner.userId === "string" &&
    typeof owner.businessId === "string" &&
    owner.role === "owner"
  );
}

export async function createBusiness(input: {
  name: string;
  slug: string;
}): Promise<CreateBusinessResult> {
  return fetchJson(
    apiUrl("/api/businesses"),
    {
      method: "POST",
      headers: {
        Accept: "application/json",
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        name: input.name,
        slug: input.slug,
      }),
      errorFallback: "Failed to create business",
      invalidFallback: "Unexpected business response from the server.",
    },
    isCreateBusinessResult,
  );
}
