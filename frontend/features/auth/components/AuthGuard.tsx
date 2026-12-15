"use client";

import type { AuthGuardProps } from "@/features/auth/types/access";
import { useRequirePermission } from "../hooks/useRequirePermission";
import styles from "./AuthGuard.module.css";

/** Page-level RBAC. AppAccessGate already resolved login and membership. */
export function AuthGuard({
  children,
  permission,
  forbiddenFallback = "/documents",
}: AuthGuardProps) {
  const forbidden = useRequirePermission(permission, forbiddenFallback);

  if (forbidden) {
    return (
      <div className={styles.state} data-testid="auth-guard-forbidden" role="alert">
        You do not have access to this area.
      </div>
    );
  }

  return <>{children}</>;
}
