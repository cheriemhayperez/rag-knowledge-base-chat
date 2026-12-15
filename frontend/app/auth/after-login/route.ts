import { NextResponse } from "next/server";
import {
  AFTER_LOGIN_PATH,
  ONBOARDING_PATH,
  isMembershipExemptReturnTo,
  resolvePostLoginDestination,
} from "@/lib/auth-after-login";
import {
  APP_LOGIN_PATH,
  MEMBERSHIP_NOTICE_COOKIE,
  MEMBERSHIP_NOTICE_VALUE,
  buildAuth0LoginHref,
} from "@/lib/auth-membership-notice";
import { auth0 } from "@/lib/auth0";
import { fetchMeForAfterLogin } from "@/lib/me-server";

export const dynamic = "force-dynamic";

function noStore(response: NextResponse): NextResponse {
  response.headers.set("Cache-Control", "no-store");
  return response;
}

function universalLoginRedirect(
  origin: string,
  appReturnTo: string,
  promptLogin = true,
): NextResponse {
  const href = buildAuth0LoginHref({
    returnTo: appReturnTo,
    promptLogin,
  });
  return noStore(NextResponse.redirect(new URL(href, origin), 303));
}

function membershipDeniedLogout(origin: string): NextResponse {
  const logout = new URL("/auth/logout", origin);
  logout.searchParams.set("returnTo", new URL(APP_LOGIN_PATH, origin).toString());
  const response = NextResponse.redirect(logout, 303);
  response.cookies.set(MEMBERSHIP_NOTICE_COOKIE, MEMBERSHIP_NOTICE_VALUE, {
    path: "/",
    maxAge: 600,
    sameSite: "lax",
  });
  return noStore(response);
}

/** Session + /api/me before any protected returnTo. */
export async function GET(request: Request): Promise<NextResponse> {
  const url = new URL(request.url);
  const destination = resolvePostLoginDestination(
    url.searchParams.get("returnTo"),
  );

  const session = await auth0.getSession();
  if (!session) {
    return universalLoginRedirect(url.origin, destination, true);
  }

  // Invite onboarding may proceed without an active membership row yet.
  if (isMembershipExemptReturnTo(destination)) {
    return noStore(NextResponse.redirect(new URL(destination, url.origin), 303));
  }

  const decision = await fetchMeForAfterLogin();

  if (decision.kind === "allow") {
    return noStore(NextResponse.redirect(new URL(destination, url.origin), 303));
  }

  if (decision.kind === "needs_onboarding") {
    return noStore(
      NextResponse.redirect(new URL(ONBOARDING_PATH, url.origin), 303),
    );
  }

  if (decision.kind === "deny_membership") {
    return membershipDeniedLogout(url.origin);
  }

  if (decision.kind === "unauthorized") {
    return universalLoginRedirect(url.origin, destination, true);
  }

  // Backend / token-exchange failure. Do not start another Auth0 login —
  // that stacks transaction cookies and 303-loops. Keep the session and
  // send them to the app, where AppAccessGate shows retry.
  console.error("after-login membership check unavailable", {
    path: AFTER_LOGIN_PATH,
    destination,
  });
  return noStore(NextResponse.redirect(new URL(destination, url.origin), 303));
}
