export type MembershipRole = "owner" | "admin" | "member";

export type AuthContext = {
  auth0Sub: string;
  userId: string;
  businessId: string;
  role: MembershipRole;
};

export type AuthPayload = {
  sub: string;
  email?: string;
  namespacedEmail?: string;
  emailVerified?: boolean;
  connection?: string;
};

export type BusinessMembership = {
  businessId: string;
  role: MembershipRole;
};
