import type { ReactNode } from "react";
import type { AppPermission } from "@/lib/permissions";

export type ClientMeFailureKind =
  | "unauthorized"
  | "deny_membership"
  | "needs_onboarding"
  | "unavailable";

export type AuthGuardProps = {
  children: ReactNode;
  permission?: AppPermission;
  forbiddenFallback?: string;
};
