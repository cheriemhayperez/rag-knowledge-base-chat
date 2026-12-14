"use client";

import { useEffect, type ReactNode } from "react";
import { usePathname, useRouter } from "next/navigation";
import { useUser } from "@auth0/nextjs-auth0/client";
import { Spinner } from "@/components/ui";
import { sanitizeReturnTo } from "@/lib/auth-return-to";
import type { AppPermission } from "@/lib/permissions";
import { useMembership } from "../hooks/useMembership";
import styles from "./AuthGuard.module.css";

type AuthGuardProps = {
  children: ReactNode;
  permission?: AppPermission;
  forbiddenFallback?: string;
};

/** Page-level RBAC. AppAccessGate handles membership denial. */
export function AuthGuard({
  children,
  permission,
  forbiddenFallback = "/documents",
}: AuthGuardProps) {
  const pathname = usePathname();
  const router = useRouter();
  const { user, isLoading: authLoading, error: authError } = useUser();
  const membership = useMembership();

  useEffect(() => {
    if (authLoading) return;
    if (!user) {
      const returnTo = sanitizeReturnTo(pathname, "/documents");
      window.location.assign(
        `/auth/login?returnTo=${encodeURIComponent(returnTo)}`,
      );
    }
  }, [authLoading, user, pathname]);

  useEffect(() => {
    if (authLoading || membership.loading || !user || !permission) return;
    if (membership.accessDenied) return;
    if (!membership.can(permission)) {
      router.replace(forbiddenFallback);
    }
  }, [
    authLoading,
    membership.loading,
    membership.accessDenied,
    membership.can,
    user,
    permission,
    forbiddenFallback,
    router,
  ]);

  if (authLoading || (user && membership.loading)) {
    return (
      <div className={styles.state} data-testid="auth-guard-loading">
        <Spinner size="sm" />
        Checking access…
      </div>
    );
  }

  if (authError) {
    return (
      <div className={styles.state} data-testid="auth-guard-error" role="alert">
        Authentication error. Try signing in again.
      </div>
    );
  }

  if (!user) {
    return (
      <div className={styles.state} data-testid="auth-guard-redirecting">
        Redirecting to login…
      </div>
    );
  }

  if (membership.accessDenied) {
    return (
      <div className={styles.state} data-testid="auth-guard-signing-out">
        <Spinner size="sm" />
        Signing you out…
      </div>
    );
  }

  if (permission && !membership.can(permission)) {
    return (
      <div className={styles.state} data-testid="auth-guard-forbidden" role="alert">
        You do not have access to this area.
      </div>
    );
  }

  return <>{children}</>;
}
