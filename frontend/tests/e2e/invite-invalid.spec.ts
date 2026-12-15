import { randomBytes } from "node:crypto";
import { expect, test } from "@playwright/test";
import {
  createE2EApiSessionCookieValue,
  e2eSessionCookie,
} from "../helpers/auth-session";

function uniqueAuth0Sub(prefix: string): string {
  return `auth0|${prefix}-${randomBytes(4).toString("hex")}`;
}

test.describe("Invitation unavailable UI", () => {
  test.use({ storageState: { cookies: [], origins: [] } });

  test("expired, revoked, and mismatch reasons show inline messages", async ({
    page,
  }) => {
    await page.goto("/invite/invalid?reason=expired");
    await expect(page.getByTestId("invite-invalid-message")).toContainText(
      /expired/i,
    );
    await expect(page.getByTestId("invite-continue-workspace")).toHaveCount(0);

    await page.goto("/invite/invalid?reason=revoked");
    await expect(page.getByTestId("invite-invalid-message")).toContainText(
      /cancelled/i,
    );

    await page.goto("/invite/invalid?reason=mismatch");
    await expect(page.getByTestId("invite-invalid-message")).toContainText(
      /google account/i,
    );
    await expect(page.getByTestId("invite-accepted-has-access")).toHaveCount(0);
  });

  test("already accepted without membership does not offer workspace access", async ({
    browser,
  }) => {
    const auth0Sub = uniqueAuth0Sub("e2e.invite.noaccess");
    const { cookieValue } = await createE2EApiSessionCookieValue({
      auth0Sub,
      skipMembership: true,
    });
    const context = await browser.newContext();
    await context.addCookies([e2eSessionCookie(cookieValue)]);
    const page = await context.newPage();
    try {
      await page.goto("/invite/invalid?reason=accepted");
      await expect(page.getByTestId("invite-invalid-message")).toContainText(
        /already been accepted/i,
      );
      await expect(page.getByTestId("invite-accepted-no-access")).toBeVisible();
      await expect(page.getByTestId("invite-continue-workspace")).toHaveCount(0);
    } finally {
      await context.close();
    }
  });

  test("already accepted with membership offers continue to workspace", async ({
    browser,
  }) => {
    const { cookieValue } = await createE2EApiSessionCookieValue();
    const context = await browser.newContext();
    await context.addCookies([e2eSessionCookie(cookieValue)]);
    const page = await context.newPage();
    try {
      await page.goto("/invite/invalid?reason=accepted");
      await expect(page.getByTestId("invite-accepted-has-access")).toBeVisible();
      await expect(page.getByTestId("invite-continue-workspace")).toBeVisible();
      await page.getByTestId("invite-continue-workspace").click();
      await expect(page).toHaveURL(/\/documents/, { timeout: 20_000 });
    } finally {
      await context.close();
    }
  });
});
