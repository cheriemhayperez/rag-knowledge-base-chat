import type { NextResponse } from "next/server";
import { isAuth0CookieSecure } from "./env";

export const INVITE_REDEEM_COOKIE = "invite_redeem";
export const INVITE_REDEEM_COOKIE_MAX_AGE_SEC = 15 * 60;

export function inviteRedeemCookieSecure(): boolean {
  return isAuth0CookieSecure();
}

export function applyInviteRedeemCookie(
  response: NextResponse,
  redeemSessionId: string,
  maxAgeSec = INVITE_REDEEM_COOKIE_MAX_AGE_SEC,
): void {
  response.cookies.set({
    name: INVITE_REDEEM_COOKIE,
    value: redeemSessionId,
    httpOnly: true,
    secure: inviteRedeemCookieSecure(),
    sameSite: "lax",
    path: "/invite",
    maxAge: maxAgeSec,
  });
}

export function clearInviteRedeemCookie(response: NextResponse): void {
  response.cookies.set({
    name: INVITE_REDEEM_COOKIE,
    value: "",
    httpOnly: true,
    secure: inviteRedeemCookieSecure(),
    sameSite: "lax",
    path: "/invite",
    maxAge: 0,
  });
}
