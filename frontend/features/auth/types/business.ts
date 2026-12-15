
import type { ReactNode } from "react";
import type { AppPermission } from "@/lib/permissions";
import type { MeMembership } from "../api/me";

export type CreatedBusiness = {
  id: string;
  name: string;
  slug: string;
};

export type CreatedOwnerMembership = {
  userId: string;
  businessId: string;
  role: "owner";
};

export type CreateBusinessResult = {
  business: CreatedBusiness;
  membership: CreatedOwnerMembership;
};

export type MembershipState = {
  loading: boolean;
  selected: MeMembership | null;
  hasActiveMembership: boolean;
  accessDenied: boolean;
  blockedFromOnboarding: boolean;
  unauthorized: boolean;
  unavailable: boolean;
  refresh: () => Promise<void>;
  can: (permission: AppPermission) => boolean;
};

