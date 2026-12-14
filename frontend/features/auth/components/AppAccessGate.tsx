"use client";

import { useEffect, type ReactNode } from "react";
import { usePathname } from "next/navigation";
import { Button, Spinner } from "@/components/ui";
import { Sidebar } from "@/components/layout";
import {
  APP_LOGIN_PATH,
  buildAuth0LoginHref,
  membershipNoticeCookieHeader,
} from "@/lib/auth-membership-notice";
import { sanitizeReturnTo, toAbsoluteAppUrl } from "@/lib/auth-return-to";
import { useMembership } from "../hooks/useMembership";
import styles from "./AuthGuard.module.css";

function isExemptPath(pathname: string): boolean {
  if (pathname === "/" || pathname === APP_LOGIN_PATH) return true;
  if (pathname.startsWith("/auth")) return true;
  if (pathname.startsWith("/invite")) return true;
  if (pathname === "/sign-in") return true;
  return false;
}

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
  const pathname = usePathname() || "/";
  const membership = useMembership();
  const exempt = isExemptPath(pathname);

  useEffect(() => {
    if (exempt || membership.loading) return;
    if (!membership.accessDenied) return;

    document.cookie = membershipNoticeCookieHeader();

    const returnTo = toAbsoluteAppUrl(APP_LOGIN_PATH);
    window.location.assign(
      `/auth/logout?returnTo=${encodeURIComponent(returnTo)}`,
    );
  }, [exempt, membership.loading, membership.accessDenied]);

  if (exempt) {
    return <div className="app-main app-main--bare">{children}</div>;
  }

  if (membership.loading) {
    return <BusyState testId="app-access-loading">Checking access…</BusyState>;
  }

  if (membership.accessDenied) {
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
