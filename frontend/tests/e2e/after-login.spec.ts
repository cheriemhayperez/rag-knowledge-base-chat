import { expect, test } from "@playwright/test";
import {
  FRONTEND_E2E_PORT,
  TEST_BUSINESS_A,
} from "../../../backend/tests/fixtures/constants";
import {
  TEST_AUTH_SUB_NONE,
  ensureTestMembership,
  ensureTestUser,
  signTestAccessToken,
} from "../../../backend/tests/helpers/auth.js";
import {
  MEMBERSHIP_NOTICE_COOKIE,
  MEMBERSHIP_NOTICE_VALUE,
} from "../../lib/auth-membership-notice";
import {
  createE2EApiSessionCookieValue,
  createE2ESessionCookieValue,
  e2eSessionCookie,
} from "../helpers/auth-session";
import {
  mockAccessToken,
  mockAuth0UniversalLogin,
  mockAuthLogoutToLogin,
  mockMeActiveOwner,
  mockMeRevoked,
} from "../helpers/membership-mocks";

const base = `http://127.0.0.1:${FRONTEND_E2E_PORT}`;

function locationOf(response: { headers: () => Record<string, string> }): URL {
  const raw = response.headers().location ?? "";
  return raw.startsWith("http") ? new URL(raw) : new URL(raw, base);
}

function setCookieValues(response: {
  headers: () => Record<string, string>;
  headersArray?: () => Array<{ name: string; value: string }>;
}): string[] {
  if (typeof response.headersArray === "function") {
    return response
      .headersArray()
      .filter((h) => h.name.toLowerCase() === "set-cookie")
      .map((h) => h.value);
  }
  const single = response.headers()["set-cookie"];
  return single ? [single] : [];
}

test.describe("POST-callback /auth/after-login membership gate", () => {
  test.use({ storageState: { cookies: [], origins: [] } });

  test("active member is redirected to /documents", async ({ browser }) => {
    const { cookieValue } = await createE2EApiSessionCookieValue();
    const context = await browser.newContext();
    await context.addCookies([e2eSessionCookie(cookieValue)]);

    const response = await context.request.get(
      `${base}/auth/after-login?returnTo=/documents`,
      { maxRedirects: 0 },
    );
    expect([302, 303, 307, 308]).toContain(response.status());
    expect(locationOf(response).pathname).toBe("/documents");
    await context.close();
  });

  test("active member keeps original safe destination", async ({ browser }) => {
    const { cookieValue } = await createE2EApiSessionCookieValue();
    const context = await browser.newContext();
    await context.addCookies([e2eSessionCookie(cookieValue)]);

    const response = await context.request.get(
      `${base}/auth/after-login?returnTo=/chat`,
      { maxRedirects: 0 },
    );
    expect([302, 303, 307, 308]).toContain(response.status());
    expect(locationOf(response).pathname).toBe("/chat");
    await context.close();
  });

  test("stale revoked session is denied and does not go to onboarding", async ({
    browser,
  }) => {
    const auth0Sub = "auth0|after-login-revoked";
    await ensureTestMembership({
      auth0Sub,
      businessId: TEST_BUSINESS_A,
      role: "member",
      email: "after-login-revoked@example.test",
      membershipStatus: "revoked",
    });
    const { cookieValue } = await createE2EApiSessionCookieValue({
      auth0Sub,
      email: "after-login-revoked@example.test",
      membershipStatus: "revoked",
    });
    const context = await browser.newContext();
    await context.addCookies([e2eSessionCookie(cookieValue)]);

    const response = await context.request.get(
      `${base}/auth/after-login?returnTo=/documents`,
      { maxRedirects: 0 },
    );
    expect([302, 303, 307, 308]).toContain(response.status());
    expect(locationOf(response).pathname).toBe("/auth/logout");
    expect(locationOf(response).pathname).not.toBe("/onboarding");
    expect(locationOf(response).pathname).not.toBe("/documents");
    const notice = setCookieValues(response).find((value) =>
      value.includes(`${MEMBERSHIP_NOTICE_COOKIE}=${MEMBERSHIP_NOTICE_VALUE}`),
    );
    expect(notice).toBeTruthy();
    await context.close();
  });

  test("empty memberships route to /onboarding", async ({ browser }) => {
    const { cookieValue } = await createE2EApiSessionCookieValue({
      auth0Sub: TEST_AUTH_SUB_NONE,
      email: "none@example.test",
      skipMembership: true,
    });
    const context = await browser.newContext();
    await context.addCookies([e2eSessionCookie(cookieValue)]);

    const response = await context.request.get(
      `${base}/auth/after-login?returnTo=/documents`,
      { maxRedirects: 0 },
    );
    expect([302, 303, 307, 308]).toContain(response.status());
    expect(locationOf(response).pathname).toBe("/onboarding");
    expect(locationOf(response).pathname).not.toBe("/documents");
    await context.close();
  });

  test("unprovisioned 403 routes to /onboarding", async ({ browser }) => {
    const auth0Sub = "auth0|after-login-unknown";
    const email = "after-login-unknown@example.test";
    const accessToken = await signTestAccessToken({
      sub: auth0Sub,
      email,
    });
    const cookieValue = await createE2ESessionCookieValue({
      accessToken,
      sub: auth0Sub,
      email,
    });
    const context = await browser.newContext();
    await context.addCookies([e2eSessionCookie(cookieValue)]);

    const response = await context.request.get(
      `${base}/auth/after-login?returnTo=/documents`,
      { maxRedirects: 0 },
    );
    expect([302, 303, 307, 308]).toContain(response.status());
    expect(locationOf(response).pathname).toBe("/onboarding");
    await context.close();
  });

  test("disabled 403 still logs out", async ({ browser }) => {
    const auth0Sub = "auth0|after-login-disabled";
    const email = "after-login-disabled@example.test";
    await ensureTestUser({
      auth0Sub,
      email,
      status: "disabled",
    });
    const accessToken = await signTestAccessToken({
      sub: auth0Sub,
      email,
    });
    const cookieValue = await createE2ESessionCookieValue({
      accessToken,
      sub: auth0Sub,
      email,
    });
    const context = await browser.newContext();
    await context.addCookies([e2eSessionCookie(cookieValue)]);

    const response = await context.request.get(
      `${base}/auth/after-login?returnTo=/documents`,
      { maxRedirects: 0 },
    );
    expect([302, 303, 307, 308]).toContain(response.status());
    expect(locationOf(response).pathname).toBe("/auth/logout");
    const notice = setCookieValues(response).find((value) =>
      value.includes(`${MEMBERSHIP_NOTICE_COOKIE}=${MEMBERSHIP_NOTICE_VALUE}`),
    );
    expect(notice).toBeTruthy();
    await context.close();
  });

  test("invitation returnTo is honored before onboarding", async ({
    browser,
  }) => {
    const { cookieValue } = await createE2EApiSessionCookieValue({
      auth0Sub: TEST_AUTH_SUB_NONE,
      email: "none@example.test",
      skipMembership: true,
    });
    const context = await browser.newContext();
    await context.addCookies([e2eSessionCookie(cookieValue)]);

    const response = await context.request.get(
      `${base}/auth/after-login?returnTo=/invite/complete`,
      { maxRedirects: 0 },
    );
    expect([302, 303, 307, 308]).toContain(response.status());
    expect(locationOf(response).pathname).toBe("/invite/complete");
    await context.close();
  });

  test("expired or missing session uses normal login flow", async ({
    request,
  }) => {
    const response = await request.get(
      `${base}/auth/after-login?returnTo=/chat`,
      { maxRedirects: 0 },
    );
    expect([302, 303, 307, 308]).toContain(response.status());
    const location = locationOf(response);
    expect(location.pathname).toBe("/auth/login");
    expect(location.searchParams.get("returnTo")).toBe("/chat");
    expect(location.searchParams.get("prompt")).toBe("login");
  });

  test("backend unavailable does not claim membership revoked", async ({
    browser,
  }) => {
    // Placeholder access token → /api/me 401 from test API is "unauthorized"
    // → Universal Login with prompt=login, not a revoke cookie.
    const cookieValue = await createE2ESessionCookieValue();
    const context = await browser.newContext();
    await context.addCookies([e2eSessionCookie(cookieValue)]);

    const response = await context.request.get(
      `${base}/auth/after-login?returnTo=/documents`,
      { maxRedirects: 0 },
    );
    expect([302, 303, 307, 308]).toContain(response.status());
    const location = locationOf(response);
    expect(location.pathname).not.toBe("/documents");
    expect(location.pathname).toBe("/auth/login");
    expect(location.searchParams.get("prompt")).toBe("login");
    const notice = setCookieValues(response).find((value) =>
      value.includes(`${MEMBERSHIP_NOTICE_COOKIE}=${MEMBERSHIP_NOTICE_VALUE}`),
    );
    expect(notice).toBeFalsy();
    await context.close();
  });

  test("unsafe external returnTo is rejected after successful membership", async ({
    browser,
  }) => {
    const { cookieValue } = await createE2EApiSessionCookieValue();
    const context = await browser.newContext();
    await context.addCookies([e2eSessionCookie(cookieValue)]);

    const response = await context.request.get(
      `${base}/auth/after-login?returnTo=${encodeURIComponent("https://evil.example/phish")}`,
      { maxRedirects: 0 },
    );
    expect([302, 303, 307, 308]).toContain(response.status());
    expect(locationOf(response).pathname).toBe("/documents");
    expect(locationOf(response).href).not.toContain("evil.example");
    await context.close();
  });

  test("mid-session membership revocation still logs out via AppAccessGate", async ({
    browser,
  }) => {
    const context = await browser.newContext();
    const cookieValue = await createE2ESessionCookieValue();
    await context.addCookies([e2eSessionCookie(cookieValue)]);
    const page = await context.newPage();
    await mockAccessToken(page);
    await mockAuth0UniversalLogin(page);
    await mockAuthLogoutToLogin(page);
    await mockMeActiveOwner(page);

    await page.goto("/documents", { waitUntil: "domcontentloaded" });
    await expect(page.getByTestId("sidebar-auth-user")).toBeVisible();

    await page.unroute("**/api/me");
    await mockMeRevoked(page);
    await page.goto("/chat", { waitUntil: "commit" }).catch(() => undefined);
    await expect(page).toHaveURL(/\/auth\/login/, { timeout: 15_000 });
    expect(new URL(page.url()).searchParams.get("prompt")).toBe("login");
    await context.close();
  });
});
