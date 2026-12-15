import type { Page } from "@playwright/test";
import {
  FRONTEND_E2E_PORT,
  TEST_BUSINESS_A,
} from "../../../backend/tests/fixtures/constants";

export async function mockAccessToken(
  page: Page,
  token = "e2e-access-token",
): Promise<void> {
  await page.route("**/auth/access-token*", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        token,
        token_type: "Bearer",
      }),
    });
  });
}

/** E2E: Auth0 logout → land on `/` (Allowed Logout URL). */
export async function mockAuthLogoutToLogin(page: Page): Promise<void> {
  await page.route("**/auth/logout**", async (route) => {
    const url = new URL(route.request().url());
    const returnTo = url.searchParams.get("returnTo") || "/";
    const target = returnTo.startsWith("http")
      ? returnTo
      : `http://127.0.0.1:${FRONTEND_E2E_PORT}${returnTo === "/" ? "/" : returnTo}`;
    await route.fulfill({
      status: 302,
      headers: { Location: target },
    });
  });
}

/** E2E: `/auth/login` does not call the real Auth0 tenant. */
export async function mockAuth0UniversalLogin(page: Page): Promise<void> {
  await page.route(
    (url) => url.pathname === "/auth/login",
    async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "text/html",
        body: `<!doctype html><html><body data-testid="auth0-universal-login">Auth0 Universal Login</body></html>`,
      });
    },
  );
}

/** @deprecated use mockAuthLogoutToLogin */
export const mockAuthLogoutToBlocked = mockAuthLogoutToLogin;

export async function mockMeActiveOwner(page: Page): Promise<void> {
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
        memberships: [{ businessId: TEST_BUSINESS_A, role: "owner" }],
      }),
    });
  });
}

export async function mockMeNoMembership(page: Page): Promise<void> {
  await page.route("**/api/me", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        user: {
          id: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
          auth0Sub: "auth0|test-user-none",
          email: "none@example.test",
        },
        memberships: [],
      }),
    });
  });
}

export async function mockMeRevoked(page: Page): Promise<void> {
  await page.route("**/api/me", async (route) => {
    await route.fulfill({
      status: 403,
      contentType: "application/json",
      body: JSON.stringify({ error: "Membership was revoked" }),
    });
  });
}

export async function mockMeDisabled(page: Page): Promise<void> {
  await page.route("**/api/me", async (route) => {
    await route.fulfill({
      status: 403,
      contentType: "application/json",
      body: JSON.stringify({ error: "User is disabled" }),
    });
  });
}

export async function mockMeNotProvisioned(page: Page): Promise<void> {
  await page.route("**/api/me", async (route) => {
    await route.fulfill({
      status: 403,
      contentType: "application/json",
      body: JSON.stringify({ error: "User is not provisioned" }),
    });
  });
}

export async function mockMeUnauthorized(page: Page): Promise<void> {
  await page.route("**/api/me", async (route) => {
    await route.fulfill({
      status: 401,
      contentType: "application/json",
      body: JSON.stringify({ error: "Unauthorized" }),
    });
  });
}

export async function mockMeServerError(page: Page): Promise<void> {
  await page.route("**/api/me", async (route) => {
    await route.fulfill({
      status: 500,
      contentType: "application/json",
      body: JSON.stringify({ error: "Failed to load profile" }),
    });
  });
}

export async function mockMeNetworkFailure(page: Page): Promise<void> {
  await page.route("**/api/me", async (route) => {
    await route.abort("failed");
  });
}

export async function mockAccessTokenUnauthorized(page: Page): Promise<void> {
  await page.route("**/auth/access-token*", async (route) => {
    await route.fulfill({
      status: 401,
      contentType: "application/json",
      body: JSON.stringify({
        error: {
          code: "missing_refresh_token",
          message: "No access token found and a refresh token was not provided.",
        },
      }),
    });
  });
}
