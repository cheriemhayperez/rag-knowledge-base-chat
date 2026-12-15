"use client";

import type { ReactNode } from "react";
import { Button, Spinner } from "@/components/ui";
import { Sidebar } from "@/components/layout";
import { buildAuth0LoginHref } from "@/lib/auth-membership-notice";
import { sanitizeReturnTo } from "@/lib/auth-return-to";
import { useAppAccess } from "../hooks/useAppAccess";
import styles from "./AuthGuard.module.css";

function BusyState({
  testId,
  children,
}: {
  testId: string;
  children: ReactNode;
}) {
  return (
    <div className={styles.state} data-testid={testId}>
      <Spinner size="sm" />
      {children}
    </div>
  );
}

export function AppAccessGate({ children }: { children: ReactNode }) {
  const { pathname, membership, exempt, forceLogout } = useAppAccess();

  if (exempt && !forceLogout) {
    return <div className="app-main app-main--bare">{children}</div>;
  }

  if (membership.loading && !membership.hasActiveMembership) {
    return <BusyState testId="app-access-loading">Checking access…</BusyState>;
  }

  if (forceLogout) {
    return (
      <BusyState testId="app-access-signing-out">Signing you out…</BusyState>
    );
  }

  if (membership.unavailable) {
    return (
      <div
        className={`${styles.state} ${styles.stateStack}`}
        data-testid="app-access-unavailable"
        role="alert"
      >
        <p className={styles.stateMessage}>
          Couldn&apos;t verify company access. Try again.
        </p>
        <div className={styles.stateActions}>
          <Button
            type="button"
            variant="secondary"
            onClick={() => {
              void membership.refresh();
            }}
            data-testid="app-access-retry"
          >
            Try again
          </Button>
        </div>
      </div>
    );
  }

  if (membership.unauthorized) {
    const loginHref = buildAuth0LoginHref({
      returnTo: sanitizeReturnTo(pathname, "/documents"),
      promptLogin: true,
    });
    return (
      <div
        className={`${styles.state} ${styles.stateStack}`}
        data-testid="app-access-unauthorized"
        role="alert"
      >
        <p className={styles.stateMessage}>
          Your session expired. Sign in again.
        </p>
        <div className={styles.stateActions}>
          <Button
            type="button"
            variant="secondary"
            onClick={() => {
              void membership.refresh();
            }}
            data-testid="app-access-retry"
          >
            Try again
          </Button>
          <Button
            type="button"
            onClick={() => {
              window.location.assign(loginHref);
            }}
            data-testid="app-access-sign-in"
          >
            Sign in
          </Button>
        </div>
      </div>
    );
  }

  if (!membership.hasActiveMembership) {
    return <BusyState testId="app-access-loading">Checking access…</BusyState>;
  }

  return (
    <div className="app-frame">
      <Sidebar />
      <main className="app-main">{children}</main>
    </div>
  );
}
