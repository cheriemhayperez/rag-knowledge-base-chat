import { expect, test } from "@playwright/test";
import { FRONTEND_E2E_PORT } from "../../../backend/tests/fixtures/constants";
import {
  createE2ESessionCookieValue,
  e2eSessionCookie,
} from "../helpers/auth-session";
import {
  MEMBERSHIP_NOTICE_COOKIE,
  MEMBERSHIP_NOTICE_VALUE,
} from "../../lib/auth-membership-notice";
import {
  sanitizeReturnTo,
  toAbsoluteAppUrl,
} from "../../lib/auth-return-to";

const base = `http://127.0.0.1:${FRONTEND_E2E_PORT}`;

function expectLoginRedirect(location: string, returnTo: string) {
  const absolute = location.startsWith("http")
    ? new URL(location)
    : new URL(location, base);
  expect(absolute.pathname).toBe("/auth/login");
  expect(absolute.searchParams.get("returnTo")).toBe(returnTo);
}

test.describe("Auth0 session foundation", () => {
  test.use({ storageState: { cookies: [], origins: [] } });

  test("sanitizeReturnTo blocks open redirects and auth loops", () => {
    expect(sanitizeReturnTo("/chat")).toBe("/chat");
    expect(sanitizeReturnTo("/documents?x=1")).toBe("/documents?x=1");
    expect(sanitizeReturnTo("//evil.example")).toBe("/documents");
    expect(sanitizeReturnTo("https://evil.example/phish")).toBe("/documents");
    expect(sanitizeReturnTo("/auth/login")).toBe("/documents");
    expect(sanitizeReturnTo(null)).toBe("/documents");
    expect(sanitizeReturnTo("/invite/redeem?token=secret")).toBe("/documents");
  });

  test("toAbsoluteAppUrl builds Auth0-safe absolute `/` logout returnTo", () => {
    expect(toAbsoluteAppUrl("/")).toMatch(/\/$/);
    expect(toAbsoluteAppUrl("/")).not.toContain("?");
    expect(toAbsoluteAppUrl("/auth/login")).toMatch(/\/$/);
    expect(toAbsoluteAppUrl("/auth/login")).not.toContain("?");
  });

  test("root `/` starts Auth0 Universal Login (no custom login page)", async ({
    request,
  }) => {
    const response = await request.get(`${base}/`, { maxRedirects: 0 });
    expect([301, 302, 303, 307, 308]).toContain(response.status());
    expectLoginRedirect(response.headers().location ?? "", "/documents");
    expect(response.headers().location ?? "").not.toMatch(/login-page/);
  });

  test("membership-deny cookie on `/` starts Universal Login with prompt=login", async ({
    request,
  }) => {
    const response = await request.get(`${base}/`, {
      maxRedirects: 0,
      headers: {
        cookie: `${MEMBERSHIP_NOTICE_COOKIE}=${MEMBERSHIP_NOTICE_VALUE}`,
      },
    });
    expect([301, 302, 303, 307, 308]).toContain(response.status());
    const location = new URL(response.headers().location ?? "", base);
    expect(location.pathname).toBe("/auth/login");
    expect(location.searchParams.get("prompt")).toBe("login");
    expect(location.searchParams.get("returnTo")).toBe("/documents");
  });

  test("/auth/after-login requires a session (redirects to login)", async ({
    request,
  }) => {
    const response = await request.get(`${base}/auth/after-login`, {
      maxRedirects: 0,
    });
    expect([301, 302, 303, 307, 308]).toContain(response.status());
    expectLoginRedirect(response.headers().location ?? "", "/documents");
    const location = new URL(response.headers().location ?? "", base);
    expect(location.searchParams.get("prompt")).toBe("login");
  });

  test("/login-blocked route is removed", async ({ request }) => {
    const response = await request.get("/login-blocked", { maxRedirects: 0 });
    expect(response.status()).toBe(404);
  });

  test("unauthenticated /documents redirects to login", async ({ request }) => {
    const response = await request.get(`${base}/documents`, {
      maxRedirects: 0,
    });
    expect([301, 302, 303, 307, 308]).toContain(response.status());
    expectLoginRedirect(response.headers().location ?? "", "/documents");
  });

  test("unauthenticated /chat redirects to login", async ({ request }) => {
    const response = await request.get(`${base}/chat`, { maxRedirects: 0 });
    expect([301, 302, 303, 307, 308]).toContain(response.status());
    expectLoginRedirect(response.headers().location ?? "", "/chat");
  });

  test("Auth0 callback and logout routes are mounted", async ({
    request,
  }) => {
    const callback = await request.get(`${base}/auth/callback`, {
      maxRedirects: 0,
    });
    expect(callback.status()).not.toBe(404);

    const logout = await request.get(`${base}/auth/logout`, {
      maxRedirects: 0,
    });
    expect(logout.status()).not.toBe(404);
  });

  test("authenticated session with active membership reaches /documents", async ({
    browser,
  }) => {
    const context = await browser.newContext();
    const cookieValue = await createE2ESessionCookieValue();
    await context.addCookies([e2eSessionCookie(cookieValue)]);
    const page = await context.newPage();

    await page.route("**/auth/access-token*", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          token: "e2e-access-token",
          token_type: "Bearer",
        }),
      });
    });
    await page.route("**/api/me", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          user: {
            id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
            auth0Sub: "auth0|test-user-a",
            email: "e2e@example.test",
          },
          memberships: [
            {
              businessId: "11111111-1111-4111-8111-111111111111",
              role: "owner",
            },
          ],
        }),
      });
    });

    await page.goto("/documents", { waitUntil: "domcontentloaded" });
    await expect(page).toHaveURL(/\/documents$/);
    await expect(page.getByTestId("access-denied")).toHaveCount(0);
    await expect(page.getByTestId("sidebar-auth-user")).toBeVisible();
    await expect(page.getByTestId("sidebar-login")).toHaveCount(0);

    await context.close();
  });
});
