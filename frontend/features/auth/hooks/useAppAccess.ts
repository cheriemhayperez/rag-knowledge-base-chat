"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";
import {
  APP_LOGIN_PATH,
  membershipNoticeCookieHeader,
} from "@/lib/auth-membership-notice";
import { toAbsoluteAppUrl } from "@/lib/auth-return-to";
import { useMembership } from "./useMembership";

function isExemptPath(pathname: string): boolean {
  if (pathname === "/" || pathname === APP_LOGIN_PATH) return true;
  if (pathname.startsWith("/auth")) return true;
  if (pathname.startsWith("/invite")) return true;
  if (pathname === "/sign-in") return true;
  if (pathname === "/onboarding" || pathname.startsWith("/onboarding/")) {
    return true;
  }
  return false;
}

export function useAppAccess() {
  const pathname = usePathname() || "/";
  const membership = useMembership();
  const onOnboarding =
    pathname === "/onboarding" || pathname.startsWith("/onboarding/");
  const exempt = isExemptPath(pathname);
  const forceLogout =
    membership.accessDenied &&
    (!exempt || (onOnboarding && membership.blockedFromOnboarding));

  useEffect(() => {
    if (membership.loading || !forceLogout) {
      return;
    }

    document.cookie = membershipNoticeCookieHeader();
    const returnTo = toAbsoluteAppUrl(APP_LOGIN_PATH);
    window.location.assign(
      `/auth/logout?returnTo=${encodeURIComponent(returnTo)}`,
    );
  }, [forceLogout, membership.loading]);

  return { pathname, membership, exempt, forceLogout };
}
