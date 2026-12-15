import { expect, test } from "@playwright/test";
import { FRONTEND_E2E_PORT } from "../../../backend/tests/fixtures/constants";
import {
  createE2ESessionCookieValue,
  e2eSessionCookie,
} from "../helpers/auth-session";
import {
  mockAccessToken,
  mockAccessTokenUnauthorized,
  mockAuth0UniversalLogin,
  mockAuthLogoutToLogin,
  mockMeActiveOwner,
  mockMeDisabled,
  mockMeNetworkFailure,
  mockMeNoMembership,
  mockMeNotProvisioned,
  mockMeRevoked,
  mockMeServerError,
  mockMeUnauthorized,
} from "../helpers/membership-mocks";

test.describe("Active membership required for app access", () => {
  test.use({ storageState: { cookies: [], origins: [] } });

  async function openAuthed(
    browser: import("@playwright/test").Browser,
    path: string,
    mockMe: (page: import("@playwright/test").Page) => Promise<void>,
    options?: { mockLogout?: boolean },
  ) {
    const context = await browser.newContext();
    const cookieValue = await createE2ESessionCookieValue();
    await context.addCookies([e2eSessionCookie(cookieValue)]);
    const page = await context.newPage();
    await mockAccessToken(page);
    await mockAuth0UniversalLogin(page);
    let logoutCalled = false;
    if (options?.mockLogout !== false) {
      await mockAuthLogoutToLogin(page);
    } else {
      await page.route("**/auth/logout**", async (route) => {
        logoutCalled = true;
        await route.fulfill({
          status: 200,
          contentType: "text/html",
          body: "<!doctype html><html><body>logout-blocked</body></html>",
        });
      });
    }
    await mockMe(page);
    const waitUntil =
      options?.mockLogout === false ? "domcontentloaded" : "commit";
    await page.goto(path, { waitUntil }).catch(() => undefined);
    return { context, page, logoutCalled: () => logoutCalled };
  }

  async function expectAuth0Login(
    page: import("@playwright/test").Page,
  ): Promise<void> {
    await expect(page).toHaveURL(/\/auth\/login/, { timeout: 15_000 });
    expect(new URL(page.url()).searchParams.get("prompt")).toBe("login");
    await expect(page.getByTestId("sidebar-auth-user")).toHaveCount(0);
  }

  test("active member can enter documents", async ({ browser }) => {
    const { context, page } = await openAuthed(
      browser,
      "/documents",
      mockMeActiveOwner,
      { mockLogout: false },
    );
    await expect(page.getByTestId("auth0-universal-login")).toHaveCount(0);
    await expect(page.getByTestId("sidebar-auth-user")).toBeVisible();
    await expect(page).toHaveURL(/\/documents$/);
    await context.close();
  });

  test("revoked membership signs out to Auth0 Universal Login", async ({
    browser,
  }) => {
    const { context, page } = await openAuthed(
      browser,
      "/documents",
      mockMeRevoked,
    );
    await expectAuth0Login(page);
    await context.close();
  });

  test("disabled user signs out to Auth0 Universal Login", async ({
    browser,
  }) => {
    const { context, page } = await openAuthed(
      browser,
      "/documents",
      mockMeDisabled,
    );
    await expectAuth0Login(page);
    await context.close();
  });

  test("unprovisioned user cannot enter protected pages", async ({
    browser,
  }) => {
    const { context, page } = await openAuthed(
      browser,
      "/chat",
      mockMeNotProvisioned,
    );
    await expectAuth0Login(page);
    await context.close();
  });

  test("direct navigation to chat/team is blocked without membership", async ({
    browser,
  }) => {
    for (const path of ["/chat", "/team", "/documents"] as const) {
      const { context, page } = await openAuthed(
        browser,
        path,
        mockMeNoMembership,
      );
      await expectAuth0Login(page);
      await context.close();
    }
  });

  test("refresh stays on Universal Login after membership deny", async ({
    browser,
  }) => {
    const { context, page } = await openAuthed(
      browser,
      "/documents",
      mockMeNoMembership,
    );
    await expectAuth0Login(page);
    await page.reload({ waitUntil: "commit" }).catch(() => undefined);
    await expectAuth0Login(page);
    await context.close();
  });

  test("existing session loses app access after membership becomes empty", async ({
    browser,
  }) => {
    const context = await browser.newContext();
    const cookieValue = await createE2ESessionCookieValue();
    await context.addCookies([e2eSessionCookie(cookieValue)]);
    const page = await context.newPage();
    await mockAccessToken(page);
    await mockAuth0UniversalLogin(page);
    await mockAuthLogoutToLogin(page);

    let empty = false;
    await page.route("**/api/me", async (route) => {
      if (empty) {
        await route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({
            user: {
              id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
              auth0Sub: "auth0|test-user-a",
              email: "e2e@example.test",
            },
            memberships: [],
          }),
        });
        return;
      }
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
    await expect(page.getByTestId("sidebar-auth-user")).toBeVisible();

    empty = true;
    await page.goto("/chat", { waitUntil: "commit" }).catch(() => undefined);
    await expect(page).toHaveURL(/\/auth\/login/, { timeout: 15_000 });
    expect(new URL(page.url()).searchParams.get("prompt")).toBe("login");
    await context.close();
  });

  test("invite invalid page stays reachable without membership", async ({
    browser,
  }) => {
    const { context, page } = await openAuthed(
      browser,
      "/invite/invalid?reason=expired",
      mockMeNoMembership,
      { mockLogout: false },
    );
    await expect(page.getByTestId("auth0-universal-login")).toHaveCount(0);
    await expect(page.getByText(/invite|expired|invalid/i).first()).toBeVisible();
    await context.close();
  });

  test("revocation logout returnTo is exact `/` with no query", async ({
    browser,
  }) => {
    const context = await browser.newContext();
    const cookieValue = await createE2ESessionCookieValue();
    await context.addCookies([e2eSessionCookie(cookieValue)]);
    const page = await context.newPage();
    await mockAccessToken(page);
    await mockAuth0UniversalLogin(page);

    let logoutReturnTo: string | null = null;
    await page.route("**/auth/logout**", async (route) => {
      const url = new URL(route.request().url());
      logoutReturnTo = url.searchParams.get("returnTo");
      await route.fulfill({
        status: 302,
        headers: {
          Location: logoutReturnTo?.startsWith("http")
            ? logoutReturnTo
            : `http://127.0.0.1:${FRONTEND_E2E_PORT}/`,
        },
      });
    });
    await mockMeNoMembership(page);

    await page.goto("/documents", { waitUntil: "domcontentloaded" });
    await expect.poll(() => logoutReturnTo).toBeTruthy();
    expect(logoutReturnTo).toMatch(/^https?:\/\/[^/]+\/$/);
    expect(logoutReturnTo).not.toContain("?");
    await context.close();
  });

  test("HTTP 401 does not membership-revoke logout", async ({ browser }) => {
    const { context, page, logoutCalled } = await openAuthed(
      browser,
      "/documents",
      mockMeUnauthorized,
      { mockLogout: false },
    );
    await expect(page).toHaveURL(/\/documents$/);
    await expect(page.getByTestId("app-access-unauthorized")).toBeVisible();
    await expect(page.getByTestId("app-access-retry")).toBeVisible();
    await expect(page.getByTestId("auth0-universal-login")).toHaveCount(0);
    await expect(page.getByTestId("app-access-signing-out")).toHaveCount(0);
    expect(logoutCalled()).toBe(false);
    await context.close();
  });

  test("access-token failure does not membership-revoke logout", async ({
    browser,
  }) => {
    const context = await browser.newContext();
    const cookieValue = await createE2ESessionCookieValue();
    await context.addCookies([e2eSessionCookie(cookieValue)]);
    const page = await context.newPage();
    await mockAccessTokenUnauthorized(page);
    await mockAuth0UniversalLogin(page);
    await mockMeActiveOwner(page);
    let logoutCalled = false;
    await page.route("**/auth/logout**", async (route) => {
      logoutCalled = true;
      await route.fulfill({
        status: 302,
        headers: { Location: `http://127.0.0.1:${FRONTEND_E2E_PORT}/` },
      });
    });
    await page.goto("/documents", { waitUntil: "domcontentloaded" });
    await expect(page).toHaveURL(/\/documents$/);
    await expect(page.getByTestId("app-access-unauthorized")).toBeVisible();
    await expect(page.getByTestId("auth0-universal-login")).toHaveCount(0);
    expect(logoutCalled).toBe(false);
    await context.close();
  });

  test("network failure shows retry instead of logout", async ({ browser }) => {
    const { context, page, logoutCalled } = await openAuthed(
      browser,
      "/documents",
      mockMeNetworkFailure,
      { mockLogout: false },
    );
    await expect(page).toHaveURL(/\/documents$/);
    await expect(page.getByTestId("app-access-unavailable")).toBeVisible();
    await expect(page.getByTestId("app-access-retry")).toBeVisible();
    await expect(page.getByTestId("auth0-universal-login")).toHaveCount(0);
    expect(logoutCalled()).toBe(false);
    await context.close();
  });

  test("HTTP 500 shows retry instead of logout", async ({ browser }) => {
    const { context, page, logoutCalled } = await openAuthed(
      browser,
      "/documents",
      mockMeServerError,
      { mockLogout: false },
    );
    await expect(page).toHaveURL(/\/documents$/);
    await expect(page.getByTestId("app-access-unavailable")).toBeVisible();
    await expect(page.getByTestId("app-access-retry")).toBeVisible();
    await expect(page.getByTestId("auth0-universal-login")).toHaveCount(0);
    expect(logoutCalled()).toBe(false);
    await context.close();
  });

  test("/onboarding does not log out without membership", async ({
    browser,
  }) => {
    const { context, page, logoutCalled } = await openAuthed(
      browser,
      "/onboarding",
      mockMeNoMembership,
      { mockLogout: false },
    );
    await expect(page).toHaveURL(/\/onboarding/);
    await expect(page.getByTestId("onboarding-form")).toBeVisible();
    await expect(page.getByTestId("auth0-universal-login")).toHaveCount(0);
    expect(logoutCalled()).toBe(false);
    await context.close();
  });

  test("/onboarding does not log out for an unprovisioned 403", async ({
    browser,
  }) => {
    const { context, page, logoutCalled } = await openAuthed(
      browser,
      "/onboarding",
      mockMeNotProvisioned,
      { mockLogout: false },
    );
    await expect(page).toHaveURL(/\/onboarding/);
    await expect(page.getByTestId("onboarding-form")).toBeVisible();
    expect(logoutCalled()).toBe(false);
    await context.close();
  });

  test("/onboarding logs out a revoked member", async ({ browser }) => {
    const { context, page } = await openAuthed(
      browser,
      "/onboarding",
      mockMeRevoked,
    );
    await expectAuth0Login(page);
    await context.close();
  });

  test("/onboarding logs out a disabled user", async ({ browser }) => {
    const { context, page } = await openAuthed(
      browser,
      "/onboarding",
      mockMeDisabled,
    );
    await expectAuth0Login(page);
    await context.close();
  });

  test("unauthenticated /documents redirects to Auth0 Universal Login", async ({
    request,
  }) => {
    const response = await request.get("/documents", { maxRedirects: 0 });
    expect([301, 302, 303, 307, 308]).toContain(response.status());
    const location = response.headers().location ?? "";
    const absolute = location.startsWith("http")
      ? new URL(location)
      : new URL(location, `http://127.0.0.1:${FRONTEND_E2E_PORT}`);
    expect(absolute.pathname).toBe("/auth/login");
    expect(absolute.searchParams.get("returnTo")).toBe("/documents");
  });
});
