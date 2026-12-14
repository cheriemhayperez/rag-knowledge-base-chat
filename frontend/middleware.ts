import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";
import { AFTER_LOGIN_PATH } from "./lib/auth-after-login";
import {
  APP_LOGIN_PATH,
  AUTH0_LOGIN_ROUTE,
  MEMBERSHIP_NOTICE_COOKIE,
  buildAuth0LoginHref,
  hasMembershipNoticeCookie,
} from "./lib/auth-membership-notice";
import { returnToFromRequest, sanitizeReturnTo } from "./lib/auth-return-to";
import { auth0 } from "./lib/auth0";

const PUBLIC_INVITE_PATHS = new Set(["/invite/redeem", "/invite/invalid"]);

function clearMembershipNotice(res: NextResponse): void {
  res.cookies.set(MEMBERSHIP_NOTICE_COOKIE, "", {
    path: "/",
    maxAge: 0,
  });
}

function auth0LoginRedirect(
  request: NextRequest,
  returnTo: string,
  promptLogin: boolean,
): NextResponse {
  const href = buildAuth0LoginHref({ returnTo, promptLogin });
  const res = NextResponse.redirect(new URL(href, request.nextUrl.origin));
  if (promptLogin) {
    clearMembershipNotice(res);
  }
  return res;
}

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const promptLogin = hasMembershipNoticeCookie(
    request.cookies.get(MEMBERSHIP_NOTICE_COOKIE)?.value,
  );

  if (pathname === "/__next_health") {
    return NextResponse.json({
      ok: true,
      service: "knowledgebasechat-frontend",
    });
  }

  if (pathname === "/login-blocked") {
    return new NextResponse(null, { status: 404 });
  }

  // Legacy custom login paths → Auth0 Universal Login.
  if (pathname === "/sign-in") {
    return auth0LoginRedirect(
      request,
      sanitizeReturnTo(request.nextUrl.searchParams.get("returnTo"), "/documents"),
      promptLogin,
    );
  }

  if (pathname === "/auth/callback") {
    const oauthError = request.nextUrl.searchParams.get("error");
    if (oauthError) {
      console.error("Auth0 authorize callback error:", {
        error: oauthError,
      });
      // Action deny / consent deny: restart Universal Login with prompt=login
      // so Google SSO cannot silently retry into a loop.
      return auth0LoginRedirect(
        request,
        sanitizeReturnTo(
          request.nextUrl.searchParams.get("returnTo"),
          "/documents",
        ),
        true,
      );
    }
  }

  if (
    pathname === AUTH0_LOGIN_ROUTE &&
    promptLogin &&
    request.nextUrl.searchParams.get("prompt") !== "login"
  ) {
    return auth0LoginRedirect(
      request,
      sanitizeReturnTo(
        request.nextUrl.searchParams.get("returnTo"),
        "/documents",
      ),
      true,
    );
  }

  const authRes = await auth0.middleware(request);

  if (pathname === AUTH0_LOGIN_ROUTE) {
    clearMembershipNotice(authRes);
    return authRes;
  }

  if (pathname.startsWith("/auth")) {
    return authRes;
  }

  if (PUBLIC_INVITE_PATHS.has(pathname)) {
    authRes.headers.set("Referrer-Policy", "no-referrer");
    return authRes;
  }

  const session = await auth0.getSession(request);

  if (pathname === APP_LOGIN_PATH) {
    const destination = sanitizeReturnTo(
      request.nextUrl.searchParams.get("returnTo"),
      "/documents",
    );
    if (!session) {
      return auth0LoginRedirect(request, destination, promptLogin);
    }
    const after = new URL(AFTER_LOGIN_PATH, request.nextUrl.origin);
    after.searchParams.set("returnTo", destination);
    return NextResponse.redirect(after);
  }

  if (!session) {
    const safeReturnTo =
      pathname === "/invite/redeem"
        ? "/invite/complete"
        : returnToFromRequest(pathname, request.nextUrl.search);
    return auth0LoginRedirect(request, safeReturnTo, promptLogin);
  }

  try {
    await auth0.getAccessToken(request, authRes);
  } catch {
  }

  return authRes;
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|sitemap.xml|robots.txt).*)",
  ],
};
