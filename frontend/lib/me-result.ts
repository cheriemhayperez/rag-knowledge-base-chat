import { isMembershipRole, type MembershipRole } from "@/lib/permissions";

export type MeUser = {
  id: string;
  auth0Sub: string;
  email: string | null;
};

export type MeMembership = {
  businessId: string;
  role: MembershipRole;
};

export type MeResult = {
  user: MeUser;
  memberships: MeMembership[];
};

export function isMeResult(body: unknown): body is MeResult {
  if (!body || typeof body !== "object") return false;
  const value = body as Record<string, unknown>;
  if (!value.user || typeof value.user !== "object") return false;
  if (!Array.isArray(value.memberships)) return false;
  const user = value.user as Record<string, unknown>;
  if (typeof user.id !== "string" || typeof user.auth0Sub !== "string") {
    return false;
  }
  if (!(user.email === null || typeof user.email === "string")) {
    return false;
  }
  return value.memberships.every((item) => {
    if (!item || typeof item !== "object") return false;
    const row = item as Record<string, unknown>;
    return typeof row.businessId === "string" && isMembershipRole(row.role);
  });
}
