import { expect, test } from "@playwright/test";
import { FRONTEND_E2E_PORT } from "../../../backend/tests/fixtures/constants";
import {
  createE2ESessionCookieValue,
  e2eSessionCookie,
} from "../helpers/auth-session";
import {
  INVITE_REDEEM_COOKIE,
  INVITE_REDEEM_COOKIE_MAX_AGE_SEC,
} from "../../lib/invite-redeem-cookie";
import { sanitizeReturnTo } from "../../lib/auth-return-to";

const base = `http://127.0.0.1:${FRONTEND_E2E_PORT}`;

function mockToken(prefix: string): string {
  const body = `${prefix}_${"x".repeat(48)}`;
  return body.slice(0, 48);
}

function parseSetCookie(header: string | null): Record<string, string> {
  if (!header) {
    return {};
  }

  return Object.fromEntries(
    header.split(/;(?=\s*[^;,]+=)|,(?=\s*[^;,]+=)/).flatMap((part) => {
      const trimmed = part.trim();
      const eq = trimmed.indexOf("=");
      if (eq <= 0) {
        return [];
      }
      return [[trimmed.slice(0, eq).trim().toLowerCase(), trimmed.slice(eq + 1).trim()]];
    }),
  );
}

test.describe("Invitation redemption handoff (Next.js)", () => {
  test.use({ storageState: { cookies: [], origins: [] } });

  test("sanitizeReturnTo strips invitation token query params", () => {
    expect(
      sanitizeReturnTo("/invite/redeem?token=abc123secret"),
    ).toBe("/documents");
    expect(sanitizeReturnTo("/invite/complete")).toBe("/invite/complete");
  });

  test("valid invitation creates redeem cookie and redirects to Google login", async ({
    request,
  }) => {
    const token = mockToken("valid");
    const response = await request.get(
      `${base}/invite/redeem?token=${encodeURIComponent(token)}`,
      { maxRedirects: 0 },
    );

    expect([302, 303, 307, 308]).toContain(response.status());
    const location = response.headers().location ?? "";
    const absolute = new URL(location, base);
    expect(absolute.pathname).toBe("/auth/login");
    expect(absolute.searchParams.get("connection")).toBe("google-oauth2");
    expect(absolute.searchParams.get("returnTo")).toBe("/invite/complete");
    expect(location).not.toContain(token);
    expect(absolute.search).not.toMatch(/token=/i);

    const setCookies =
      typeof response.headersArray === "function"
        ? response
            .headersArray()
            .filter((h) => h.name.toLowerCase() === "set-cookie")
            .map((h) => h.value)
        : [response.headers()["set-cookie"]].filter(Boolean);

    const inviteCookie = setCookies.find((value) =>
      value.toLowerCase().startsWith(`${INVITE_REDEEM_COOKIE.toLowerCase()}=`),
    );
    expect(inviteCookie).toBeTruthy();
    expect(inviteCookie!.toLowerCase()).toContain("httponly");
    expect(inviteCookie!.toLowerCase()).toMatch(/samesite=lax/);
    expect(inviteCookie!.toLowerCase()).toContain("path=/invite");
    expect(inviteCookie!).toMatch(new RegExp(`Max-Age=${INVITE_REDEEM_COOKIE_MAX_AGE_SEC}`, "i"));
    // AUTH0_COOKIE_SECURE=false in e2e → Secure attribute omitted.
    expect(inviteCookie!.toLowerCase()).not.toContain("secure");
    expect(inviteCookie!).not.toContain(token);

    const attrs = parseSetCookie(inviteCookie ?? null);
    expect(attrs[INVITE_REDEEM_COOKIE.toLowerCase()]?.length ?? 0).toBeGreaterThan(20);
  });

  test("raw token is removed from the URL after successful redemption", async ({
    page,
  }) => {
    const token = mockToken("valid");
    // Stop before Auth0 authorize (external).
    await page.route("**/authorize**", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "text/html",
        body: "<html><body>auth0-mock</body></html>",
      });
    });

    const response = await page.goto(
      `/invite/redeem?token=${encodeURIComponent(token)}`,
      { waitUntil: "domcontentloaded" },
    );
    expect(response).toBeTruthy();
    expect(page.url()).not.toContain(token);
    expect(page.url()).not.toMatch(/[?&]token=/i);
  });

  test("missing, invalid, expired, revoked invitations and Express outage", async ({
    request,
  }) => {
    const missing = await request.get(`${base}/invite/redeem`, {
      maxRedirects: 0,
    });
    expect([302, 303, 307, 308]).toContain(missing.status());
    expect(new URL(missing.headers().location ?? "", base).pathname).toBe(
      "/invite/invalid",
    );
    expect(
      new URL(missing.headers().location ?? "", base).searchParams.get("reason"),
    ).toBe("missing");

    const cases: Array<{ token: string; reason: string }> = [
      { token: mockToken("invalid"), reason: "invalid" },
      { token: mockToken("expired"), reason: "expired" },
      { token: mockToken("revoked"), reason: "revoked" },
      { token: mockToken("accepted"), reason: "accepted" },
      { token: mockToken("down"), reason: "unavailable" },
    ];

    for (const { token, reason } of cases) {
      const response = await request.get(
        `${base}/invite/redeem?token=${encodeURIComponent(token)}`,
        { maxRedirects: 0 },
      );
      expect([302, 303, 307, 308]).toContain(response.status());
      const location = new URL(response.headers().location ?? "", base);
      expect(location.pathname).toBe("/invite/invalid");
      expect(location.searchParams.get("reason")).toBe(reason);
      expect(location.search).not.toContain(token);
      const setCookie = response.headers()["set-cookie"] ?? "";
      expect(setCookie.toLowerCase()).not.toContain(
        `${INVITE_REDEEM_COOKIE.toLowerCase()}=e2e`,
      );
    }
  });

  test("unauthenticated users can open redeem and invalid; protected routes stay gated", async ({
    request,
  }) => {
    const redeem = await request.get(
      `${base}/invite/redeem?token=${encodeURIComponent(mockToken("valid"))}`,
      { maxRedirects: 0 },
    );
    expect([302, 303, 307, 308]).toContain(redeem.status());
    expect(new URL(redeem.headers().location ?? "", base).pathname).toBe(
      "/auth/login",
    );

    const invalid = await request.get(`${base}/invite/invalid?reason=invalid`, {
      maxRedirects: 0,
    });
    expect(invalid.status()).toBe(200);

    for (const path of ["/documents", "/chat"]) {
      const response = await request.get(`${base}${path}`, { maxRedirects: 0 });
      expect([301, 302, 303, 307, 308]).toContain(response.status());
      const location = new URL(response.headers().location ?? "", base);
      expect(location.pathname).toBe("/auth/login");
      expect(location.searchParams.get("returnTo") ?? "").not.toMatch(/token=/i);
    }

    const home = await request.get(`${base}/`, { maxRedirects: 0 });
    expect([301, 302, 303, 307, 308]).toContain(home.status());
    expect(new URL(home.headers().location ?? "", base).pathname).toBe(
      "/auth/login",
    );
  });

  test("raw token never enters Auth0 returnTo when middleware redirects", async () => {
    expect(
      sanitizeReturnTo(`/invite/redeem?token=${mockToken("valid")}`),
    ).toBe("/documents");
  });

  test("complete BFF accepts with session cookie and clears redeem cookie", async ({
    browser,
  }) => {
    const context = await browser.newContext();
    const sessionValue = await createE2ESessionCookieValue();
    await context.addCookies([
      e2eSessionCookie(sessionValue),
      {
        name: INVITE_REDEEM_COOKIE,
        value: `e2e_session_valid_${"x".repeat(32)}`,
        domain: "127.0.0.1",
        path: "/invite",
        httpOnly: true,
        secure: false,
        sameSite: "Lax",
      },
    ]);

    const response = await context.request.get(`${base}/invite/complete`, {
      maxRedirects: 0,
    });
    expect([302, 303, 307, 308]).toContain(response.status());
    const location = new URL(response.headers().location ?? "", base);
    expect(location.pathname).toBe("/documents");

    const setCookies =
      typeof response.headersArray === "function"
        ? response
            .headersArray()
            .filter((h) => h.name.toLowerCase() === "set-cookie")
            .map((h) => h.value)
        : [response.headers()["set-cookie"]].filter(Boolean);
    const cleared = setCookies.find((value) =>
      value.toLowerCase().startsWith(`${INVITE_REDEEM_COOKIE.toLowerCase()}=`),
    );
    expect(cleared).toBeTruthy();
    expect(cleared!.toLowerCase()).toMatch(/max-age=0/);

    await context.close();
  });

  test("complete BFF without redeem cookie redirects to invalid", async ({
    browser,
  }) => {
    const context = await browser.newContext();
    const sessionValue = await createE2ESessionCookieValue();
    await context.addCookies([e2eSessionCookie(sessionValue)]);

    const response = await context.request.get(`${base}/invite/complete`, {
      maxRedirects: 0,
    });
    expect([302, 303, 307, 308]).toContain(response.status());
    const location = new URL(response.headers().location ?? "", base);
    expect(location.pathname).toBe("/invite/invalid");
    expect(location.searchParams.get("reason")).toBe("missing");

    await context.close();
  });

  test("redemption cookie survives navigation toward login", async ({
    browser,
  }) => {
    const context = await browser.newContext();
    const page = await context.newPage();
    const token = mockToken("valid");

    await page.route("**/authorize**", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "text/html",
        body: "<html><body>auth0-mock</body></html>",
      });
    });

    await page.goto(`/invite/redeem?token=${encodeURIComponent(token)}`, {
      waitUntil: "domcontentloaded",
    });

    const cookies = await context.cookies();
    const redeem = cookies.find((cookie) => cookie.name === INVITE_REDEEM_COOKIE);
    expect(redeem).toBeTruthy();
    expect(redeem!.httpOnly).toBe(true);
    expect(redeem!.sameSite).toMatch(/Lax/i);
    expect(redeem!.path).toBe("/invite");
    expect(redeem!.value.length).toBeGreaterThan(20);
    expect(redeem!.value).not.toBe(token);

    expect(page.url()).not.toContain(token);
    const stillThere = (await context.cookies()).find(
      (cookie) => cookie.name === INVITE_REDEEM_COOKIE,
    );
    expect(stillThere?.value).toBe(redeem!.value);

    await context.close();
  });
});
