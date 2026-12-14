export type MembershipRole = "owner" | "admin" | "member";

export type AppPermission =
  | "accessDocuments"
  | "accessChat"
  | "accessTeam"
  | "accessSettings"
  | "manageInvitations"
  | "manageMembers"
  | "manageOwners";

const ROLE_PERMISSIONS: Record<MembershipRole, readonly AppPermission[]> = {
  owner: [
    "accessDocuments",
    "accessChat",
    "accessTeam",
    "accessSettings",
    "manageInvitations",
    "manageMembers",
    "manageOwners",
  ],
  admin: [
    "accessDocuments",
    "accessChat",
    "accessTeam",
    "accessSettings",
    "manageInvitations",
    "manageMembers",
  ],
  member: ["accessDocuments", "accessChat"],
};

export function isMembershipRole(value: unknown): value is MembershipRole {
  return value === "owner" || value === "admin" || value === "member";
}

export function roleHasPermission(
  role: MembershipRole | null | undefined,
  permission: AppPermission,
): boolean {
  if (!role) return false;
  return ROLE_PERMISSIONS[role].includes(permission);
}

export function canAccessTeam(role: MembershipRole | null | undefined): boolean {
  return roleHasPermission(role, "accessTeam");
}

export function canManageInvitations(
  role: MembershipRole | null | undefined,
): boolean {
  return roleHasPermission(role, "manageInvitations");
}

export function canManageMembers(
  role: MembershipRole | null | undefined,
): boolean {
  return roleHasPermission(role, "manageMembers");
}

export function canManageOwners(
  role: MembershipRole | null | undefined,
): boolean {
  return roleHasPermission(role, "manageOwners");
}

export function canRevokeMemberAccess(
  actorRole: MembershipRole | null | undefined,
  targetRole: MembershipRole,
  targetStatus: "active" | "revoked",
): boolean {
  if (targetStatus !== "active") return false;
  if (!canManageMembers(actorRole)) return false;
  if (targetRole === "owner") return canManageOwners(actorRole);
  return true;
}

export function canReactivateMemberAccess(
  actorRole: MembershipRole | null | undefined,
  targetRole: MembershipRole,
  targetStatus: "active" | "revoked",
): boolean {
  if (targetStatus !== "revoked") return false;
  if (!canManageMembers(actorRole)) return false;
  if (targetRole === "owner") return canManageOwners(actorRole);
  return true;
}
