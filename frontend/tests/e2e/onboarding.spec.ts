import { randomBytes } from "node:crypto";
import { expect, test } from "@playwright/test";
import { pool } from "../../../backend/src/config/database.js";
import { slugFromBusinessName } from "../../lib/business-slug";
import {
  createE2EApiSessionCookieValue,
  e2eSessionCookie,
} from "../helpers/auth-session";

function uniqueAuth0Sub(prefix: string): string {
  return `auth0|${prefix}-${randomBytes(6).toString("hex")}`;
}

async function deleteProvisioned(auth0Sub: string, slug?: string): Promise<void> {
  await pool.query(
    `DELETE FROM business_memberships WHERE user_id IN (
       SELECT id FROM users WHERE auth0_sub = $1
     )`,
    [auth0Sub],
  );
  if (slug) {
    await pool.query(`DELETE FROM businesses WHERE slug = $1`, [slug]);
  }
  await pool.query(`DELETE FROM users WHERE auth0_sub = $1`, [auth0Sub]);
}

async function openOnboarding(browser: import("@playwright/test").Browser, auth0Sub: string) {
  const { cookieValue } = await createE2EApiSessionCookieValue({
    auth0Sub,
    email: `${auth0Sub.replace(/[^a-z0-9]/gi, "")}@example.test`,
    skipMembership: true,
  });
  const context = await browser.newContext();
  await context.addCookies([e2eSessionCookie(cookieValue)]);
  const page = await context.newPage();
  await page.goto("/onboarding", { waitUntil: "domcontentloaded" });
  return { context, page };
}

async function fillWorkspaceQuestions(page: import("@playwright/test").Page) {
  await page
    .getByTestId("onboarding-industry")
    .getByRole("radio", { name: "Technology / IT" })
    .check();
  await page
    .getByTestId("onboarding-team-size")
    .getByRole("radio", { name: "Just me" })
    .check();
  await page
    .getByTestId("onboarding-use-case")
    .getByRole("radio", { name: "Internal company knowledge" })
    .check();
}

test.describe("Business onboarding", () => {
  test.use({ storageState: { cookies: [], origins: [] } });

  test("shows required-field validation beside the name input", async ({
    browser,
  }) => {
    const auth0Sub = uniqueAuth0Sub("e2e.onboard.required");
    const { context, page } = await openOnboarding(browser, auth0Sub);
    try {
      await expect(page.getByTestId("onboarding-form")).toBeVisible();
      await expect(page.getByTestId("onboarding-slug")).toHaveCount(0);
      await fillWorkspaceQuestions(page);
      await page.getByTestId("onboarding-submit").click();
      await expect(page.getByText("Business name is required.")).toBeVisible();
      await expect(page).toHaveURL(/\/onboarding/);
    } finally {
      await deleteProvisioned(auth0Sub);
      await context.close();
    }
  });

  test("rejects a name that cannot produce a valid slug", async ({
    browser,
  }) => {
    const auth0Sub = uniqueAuth0Sub("e2e.onboard.invalid");
    const { context, page } = await openOnboarding(browser, auth0Sub);
    try {
      await fillWorkspaceQuestions(page);
      await page.getByTestId("onboarding-name").fill("!!!");
      await page.getByTestId("onboarding-submit").click();
      await expect(page.getByText(/letters or numbers/i)).toBeVisible();
      await expect(page.getByTestId("onboarding-name")).toHaveValue("!!!");
    } finally {
      await deleteProvisioned(auth0Sub);
      await context.close();
    }
  });

  test("shows an inline error when the generated slug already exists", async ({
    browser,
  }) => {
    const auth0Sub = uniqueAuth0Sub("e2e.onboard.dup");
    const name = `Dup Co ${randomBytes(3).toString("hex")}`;
    const slug = slugFromBusinessName(name);
    await pool.query(
      `INSERT INTO businesses (name, slug) VALUES ($1, $2)
       ON CONFLICT (slug) DO NOTHING`,
      [name, slug],
    );
    const { context, page } = await openOnboarding(browser, auth0Sub);
    try {
      await fillWorkspaceQuestions(page);
      await page.getByTestId("onboarding-name").fill(name);
      await page.getByTestId("onboarding-submit").click();
      await expect(page.getByText(/similar name already exists/i)).toBeVisible();
      await expect(page.getByTestId("onboarding-name")).toHaveValue(name);
      await expect(page).toHaveURL(/\/onboarding/);
    } finally {
      await deleteProvisioned(auth0Sub, slug);
      await context.close();
    }
  });

  test("disables submit while creating and ignores a second click", async ({
    browser,
  }) => {
    const auth0Sub = uniqueAuth0Sub("e2e.onboard.pending");
    const { context, page } = await openOnboarding(browser, auth0Sub);
    let posts = 0;
    await page.route("**/api/businesses", async (route) => {
      if (route.request().method() !== "POST") {
        await route.continue();
        return;
      }
      posts += 1;
      await new Promise((resolve) => {
        setTimeout(resolve, 1200);
      });
      await route.continue();
    });
    const name = `Pending Co ${randomBytes(3).toString("hex")}`;
    const slug = slugFromBusinessName(name);
    try {
      await fillWorkspaceQuestions(page);
      await page.getByTestId("onboarding-name").fill(name);
      const submit = page.getByTestId("onboarding-submit");
      await submit.click();
      await expect(submit).toBeDisabled();
      await expect(submit).toContainText(/creating/i);
      await submit.click({ force: true }).catch(() => undefined);
      await expect(page.getByTestId("workspace-opening")).toBeVisible({
        timeout: 20_000,
      });
      expect(posts).toBe(1);
    } finally {
      await deleteProvisioned(auth0Sub, slug);
      await context.close();
    }
  });

  test("successful business creation shows a success state then documents", async ({
    browser,
  }) => {
    const auth0Sub = uniqueAuth0Sub("e2e.onboarding");
    const name = `E2E Onboard ${randomBytes(3).toString("hex")}`;
    const slug = slugFromBusinessName(name);
    const { context, page } = await openOnboarding(browser, auth0Sub);
    try {
      await expect(page.getByTestId("onboarding-form")).toBeVisible();
      await fillWorkspaceQuestions(page);
      await page.getByTestId("onboarding-name").fill(name);
      await page.getByTestId("onboarding-submit").click();
      await expect(page.getByTestId("workspace-opening")).toBeVisible();
      await expect(page).toHaveURL(/\/documents/, { timeout: 20_000 });
      await expect(page.getByTestId("sidebar-auth-user")).toBeVisible();
    } finally {
      await deleteProvisioned(auth0Sub, slug);
      await context.close();
    }
  });
});
