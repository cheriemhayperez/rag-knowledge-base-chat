export const MEMBERSHIP_NOTICE_COOKIE = "kbc_membership_notice";
export const MEMBERSHIP_NOTICE_VALUE = "membership";

/**
 * Exact Auth0 Allowed Logout URL path (no query).
 * Example: http://localhost:3000/
 * After logout, middleware immediately starts `/auth/login`.
 */
export const APP_LOGIN_PATH = "/";

export const AUTH0_LOGIN_ROUTE = "/auth/login";

/** @deprecated Use AUTH0_LOGIN_ROUTE to start login; APP_LOGIN_PATH for logout returnTo. */
export const AUTH_LOGIN_PATH = AUTH0_LOGIN_ROUTE;

export function membershipNoticeCookieHeader(): string {
  return `${MEMBERSHIP_NOTICE_COOKIE}=${MEMBERSHIP_NOTICE_VALUE}; Path=/; Max-Age=600; SameSite=Lax`;
}

export function hasMembershipNoticeCookie(value: string | undefined): boolean {
  return value === MEMBERSHIP_NOTICE_VALUE;
}

/**
 * Build `/auth/login` with sanitized app returnTo.
 * `prompt=login` forces Auth0 Universal Login (breaks SSO auto-retry loops).
 */
export function buildAuth0LoginHref(options?: {
  returnTo?: string;
  screenHint?: string;
  connection?: string;
  promptLogin?: boolean;
}): string {
  const params = new URLSearchParams();
  const returnTo = options?.returnTo?.trim();
  if (returnTo) {
    params.set("returnTo", returnTo);
  }
  if (options?.screenHint) {
    params.set("screen_hint", options.screenHint);
  }
  if (options?.connection) {
    params.set("connection", options.connection);
  }
  if (options?.promptLogin) {
    params.set("prompt", "login");
  }
  const query = params.toString();
  return query ? `${AUTH0_LOGIN_ROUTE}?${query}` : AUTH0_LOGIN_ROUTE;
}
