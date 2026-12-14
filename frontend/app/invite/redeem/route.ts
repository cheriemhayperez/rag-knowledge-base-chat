import { NextResponse } from "next/server";
import {
  reasonFromRedeemFailure,
  type InviteErrorReason,
} from "@/lib/invite-errors";
import {
  applyInviteRedeemCookie,
  INVITE_REDEEM_COOKIE_MAX_AGE_SEC,
} from "@/lib/invite-redeem-cookie";
import {
  isPlausibleInvitationToken,
  startRedeemSession,
} from "@/lib/invite-redeem-client";

export const dynamic = "force-dynamic";
const GOOGLE_CONNECTION = "google-oauth2";
const POST_LOGIN_RETURN_TO = "/invite/complete";

function invalidRedirect(
  requestUrl: URL,
  reason: InviteErrorReason,
): NextResponse {
  const target = new URL("/invite/invalid", requestUrl.origin);
  target.searchParams.set("reason", reason);
  const response = NextResponse.redirect(target, 303);
  response.headers.set("Referrer-Policy", "no-referrer");
  response.headers.set("Cache-Control", "no-store");
  return response;
}

export async function GET(request: Request): Promise<NextResponse> {
  const url = new URL(request.url);
  const tokenParam = url.searchParams.get("token");

  if (tokenParam === null || tokenParam.trim() === "") {
    return invalidRedirect(url, "missing");
  }

  if (!isPlausibleInvitationToken(tokenParam)) {
    return invalidRedirect(url, "invalid");
  }

  const result = await startRedeemSession(tokenParam);
  if (!result.ok) {
    return invalidRedirect(url, reasonFromRedeemFailure(result.failure));
  }

  const login = new URL("/auth/login", url.origin);
  login.searchParams.set("connection", GOOGLE_CONNECTION);
  login.searchParams.set("returnTo", POST_LOGIN_RETURN_TO);

  const response = NextResponse.redirect(login, 303);
  applyInviteRedeemCookie(
    response,
    result.data.redeemSessionId,
    INVITE_REDEEM_COOKIE_MAX_AGE_SEC,
  );
  response.headers.set("Referrer-Policy", "no-referrer");
  response.headers.set("Cache-Control", "no-store");
  return response;
}
