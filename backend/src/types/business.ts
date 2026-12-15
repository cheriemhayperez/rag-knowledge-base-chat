import type { MembershipRole } from "./auth.js";

export type LoginAccessDecision =
  | {
      allow: true;
      reason:
        | "active_membership"
        | "pending_invitation"
        | "can_create_business";
    }
  | {
      allow: false;
      reason: "disabled" | "revoked" | "invalid_subject" | "error";
      message: string;
    };

export type ResolveBusinessResult =
  | { ok: true; businessId: string; role: MembershipRole }
  | { ok: false; statusCode: 403; error: string };

export type ProvisionBusinessWithOwnerInput = {
  name: string;
  slug: string;
  auth0Sub: string;
  email?: string | null;
};

export type ProvisionedBusiness = {
  id: string;
  name: string;
  slug: string;
};

export type ProvisionedOwner = {
  id: string;
  auth0Sub: string;
  email: string | null;
};

export type ProvisionedOwnerMembership = {
  userId: string;
  businessId: string;
  role: "owner";
};

export type ProvisionBusinessWithOwnerResult = {
  business: ProvisionedBusiness;
  user: ProvisionedOwner;
  membership: ProvisionedOwnerMembership;
};

export type BusinessRow = {
  id: string;
  name: string;
  slug: string;
};

export type MembershipRow = {
  businessId: string;
  role: string;
};
