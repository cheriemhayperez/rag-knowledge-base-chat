import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { auth0 } from "@/lib/auth0";
import { acceptInvitationSession } from "@/lib/invite-accept-client";
import {
  reasonFromAcceptFailure,
  type InviteErrorReason,
} from "@/lib/invite-errors";
import {
  clearInviteRedeemCookie,
  INVITE_REDEEM_COOKIE,
} from "@/lib/invite-redeem-cookie";

export const dynamic = "force-dynamic";

function invalidRedirect(
  requestUrl: URL,
  reason: InviteErrorReason,
): NextResponse {
  const target = new URL("/invite/invalid", requestUrl.origin);
  target.searchParams.set("reason", reason);
  const response = NextResponse.redirect(target, 303);
  clearInviteRedeemCookie(response);
  response.headers.set("Referrer-Policy", "no-referrer");
  response.headers.set("Cache-Control", "no-store");
  return response;
}

export async function GET(request: Request): Promise<NextResponse> {
  const url = new URL(request.url);

  const session = await auth0.getSession();
  if (!session) {
    const login = new URL("/auth/login", url.origin);
    login.searchParams.set("connection", "google-oauth2");
    login.searchParams.set("returnTo", "/invite/complete");
    return NextResponse.redirect(login, 303);
  }

  const cookieStore = await cookies();
  const redeemSessionId = cookieStore.get(INVITE_REDEEM_COOKIE)?.value;
  if (!redeemSessionId) {
    return invalidRedirect(url, "missing");
  }

  const result = await acceptInvitationSession({
    redeemSessionId,
  });

  if (!result.ok) {
    if (result.failure === "unauthorized") {
      const login = new URL("/auth/login", url.origin);
      login.searchParams.set("connection", "google-oauth2");
      login.searchParams.set("returnTo", "/invite/complete");
      const response = NextResponse.redirect(login, 303);
      response.headers.set("Cache-Control", "no-store");
      return response;
    }
    return invalidRedirect(url, reasonFromAcceptFailure(result.failure));
  }

  const documents = new URL("/documents", url.origin);
  const response = NextResponse.redirect(documents, 303);
  clearInviteRedeemCookie(response);
  response.headers.set("Cache-Control", "no-store");
  return response;
}
