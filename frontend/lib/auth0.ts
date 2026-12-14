import { NextResponse } from "next/server";
import { Auth0Client } from "@auth0/nextjs-auth0/server";
import {
  AFTER_LOGIN_PATH,
  buildAfterLoginPath,
  resolvePostLoginDestination,
} from "./auth-after-login";
import {
  getAppBaseUrl,
  getAuth0Audience,
  getAuth0ClientId,
  getAuth0ClientSecret,
  getAuth0Domain,
  getAuth0Secret,
} from "./env";

export const auth0 = new Auth0Client({
  domain: getAuth0Domain(),
  clientId: getAuth0ClientId(),
  clientSecret: getAuth0ClientSecret(),
  secret: getAuth0Secret(),
  appBaseUrl: getAppBaseUrl(),
  authorizationParameters: {
    audience: getAuth0Audience(),
    scope: "openid profile email offline_access",
  },
  signInReturnToPath: AFTER_LOGIN_PATH,
  async onCallback(error, context) {
    const appBase =
      context.appBaseUrl?.trim() || getAppBaseUrl();

    if (error) {
      console.error("Auth0 callback failed:", {
        name: error.name,
        code: "code" in error ? (error as { code?: string }).code : undefined,
        cause:
          "cause" in error && error.cause && typeof error.cause === "object"
            ? {
                name: (error.cause as { name?: string }).name,
                code: (error.cause as { code?: string }).code,
              }
            : undefined,
      });

      const login = new URL("/auth/login", appBase);
      login.searchParams.set(
        "returnTo",
        resolvePostLoginDestination(context.returnTo),
      );
      login.searchParams.set("prompt", "login");
      return NextResponse.redirect(login);
    }

    const afterLogin = buildAfterLoginPath(context.returnTo);
    return NextResponse.redirect(new URL(afterLogin, appBase));
  },
});
