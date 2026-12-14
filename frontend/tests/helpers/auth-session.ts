import { generateSessionCookie } from "@auth0/nextjs-auth0/testing";
import {
  FRONTEND_E2E_PORT,
  TEST_BUSINESS_A,
} from "../../../backend/tests/fixtures/constants";
import {
  ensureTestMembership,
  ensureTestUser,
  signTestAccessToken,
  TEST_AUTH_SUB_A,
} from "../../../backend/tests/helpers/auth.js";


export const E2E_AUTH0_SECRET =
  "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef";

export const E2E_AUTH0_DOMAIN = "knowledgebasechat-e2e.example.auth0.com";
export const E2E_AUTH0_CLIENT_ID = "e2e-client-id";
export const E2E_AUTH0_CLIENT_SECRET = "e2e-client-secret-not-production";
export const E2E_AUTH0_AUDIENCE = "https://knowledgebasechat-api";

export const E2E_AUTH0_SUB = TEST_AUTH_SUB_A;

export async function createE2ESessionCookieValue(options?: {
  accessToken?: string;
  sub?: string;
  email?: string;
}): Promise<string> {
  const now = Math.floor(Date.now() / 1000);
  const sub = options?.sub ?? E2E_AUTH0_SUB;
  const email = options?.email ?? "e2e@example.test";
  return generateSessionCookie(
    {
      user: {
        sub,
        name: "E2E User",
        email,
      },
      tokenSet: {
        accessToken: options?.accessToken ?? "e2e-session-placeholder",
        expiresAt: now + 60 * 60,
        scope: "openid profile email offline_access",
        audience: E2E_AUTH0_AUDIENCE,
      },
    },
    { secret: E2E_AUTH0_SECRET },
  );
}

/** Session cookie whose access token is a real test JWT for server-side `/api/me`. */
export async function createE2EApiSessionCookieValue(options?: {
  auth0Sub?: string;
  email?: string;
  businessId?: string;
  role?: "owner" | "admin" | "member";
  membershipStatus?: "active" | "revoked";
  skipMembership?: boolean;
}): Promise<{ cookieValue: string; accessToken: string; auth0Sub: string }> {
  const auth0Sub = options?.auth0Sub ?? E2E_AUTH0_SUB;
  const email = options?.email ?? "e2e@example.test";
  if (options?.skipMembership) {
    await ensureTestUser({ auth0Sub, email });
  } else {
    await ensureTestMembership({
      auth0Sub,
      businessId: options?.businessId ?? TEST_BUSINESS_A,
      role: options?.role ?? "owner",
      email,
      membershipStatus: options?.membershipStatus ?? "active",
    });
  }
  const accessToken = await signTestAccessToken({
    sub: auth0Sub,
    email,
  });
  const cookieValue = await createE2ESessionCookieValue({
    accessToken,
    sub: auth0Sub,
    email,
  });
  return { cookieValue, accessToken, auth0Sub };
}

export function e2eSessionCookie(value: string) {
  return {
    name: "__session",
    value,
    url: `http://127.0.0.1:${FRONTEND_E2E_PORT}`,
    httpOnly: true,
    secure: false,
    sameSite: "Lax" as const,
  };
}

export function e2eAuth0Env(
  frontendPort: number,
): Record<string, string> {
  return {
    AUTH0_DOMAIN: E2E_AUTH0_DOMAIN,
    AUTH0_CLIENT_ID: E2E_AUTH0_CLIENT_ID,
    AUTH0_CLIENT_SECRET: E2E_AUTH0_CLIENT_SECRET,
    AUTH0_SECRET: E2E_AUTH0_SECRET,
    AUTH0_AUDIENCE: E2E_AUTH0_AUDIENCE,
    APP_BASE_URL: `http://127.0.0.1:${frontendPort}`,
    AUTH0_COOKIE_SECURE: "false",
  };
}

export async function prepareE2EApiAuth(): Promise<{ accessToken: string }> {
  await ensureTestMembership({
    auth0Sub: E2E_AUTH0_SUB,
    businessId: TEST_BUSINESS_A,
    role: "owner",
    email: "e2e@example.test",
  });
  const accessToken = await signTestAccessToken({
    sub: E2E_AUTH0_SUB,
    email: "e2e@example.test",
  });
  return { accessToken };
}
