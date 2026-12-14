import { expect, test } from "../fixtures/test-fixtures";

const OWNER_ME = {
  user: {
    id: "11111111-1111-4111-8111-aaaaaaaaaaaa",
    auth0Sub: "auth0|owner",
    email: "owner@example.test",
  },
  memberships: [
    {
      businessId: "11111111-1111-4111-8111-111111111111",
      role: "owner",
    },
  ],
};

const MEMBER_ME = {
  user: {
    id: "33333333-3333-4333-8333-cccccccccccc",
    auth0Sub: "auth0|member",
    email: "member@example.test",
  },
  memberships: [
    {
      businessId: "11111111-1111-4111-8111-111111111111",
      role: "member",
    },
  ],
};

test.describe("Team & Permissions user management UI", () => {
  test("owner can open Users section and send invitation", async ({
    page,
  }) => {
    await page.route("**/api/me", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify(OWNER_ME),
      });
    });

    await page.route("**/api/users/members*", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          businessId: "11111111-1111-4111-8111-111111111111",
          members: [
            {
              userId: "11111111-1111-4111-8111-aaaaaaaaaaaa",
              email: "owner@example.test",
              role: "owner",
              status: "active",
              createdAt: new Date().toISOString(),
              updatedAt: new Date().toISOString(),
            },
          ],
        }),
      });
    });

    await page.route("**/api/users/invitations*", async (route) => {
      if (route.request().method() === "GET") {
        await route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({
            businessId: "11111111-1111-4111-8111-111111111111",
            invitations: [],
          }),
        });
        return;
      }

      const payload = route.request().postDataJSON() as {
        email?: string;
        role?: string;
      };
      await route.fulfill({
        status: 201,
        contentType: "application/json",
        body: JSON.stringify({
          invitation: {
            id: "22222222-2222-4222-8222-bbbbbbbbbbbb",
            email: payload.email ?? "invitee@example.test",
            role: payload.role ?? "member",
            status: "pending",
            expiresAt: new Date(Date.now() + 86400000).toISOString(),
            emailLastSentAt: new Date().toISOString(),
            lastEmailError: null,
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString(),
          },
        }),
      });
    });

    await page.goto("/team");
    await expect(page.getByTestId("users-section")).toBeVisible();
    await expect(page.getByTestId("members-table")).toBeVisible();
    await expect(page.getByTestId("invitations-empty")).toBeVisible();
    await expect(
      page.getByRole("link", { name: "Team & Permissions" }),
    ).toBeVisible();

    await page.getByTestId("add-user-button").click();
    const roleSelect = page.getByTestId("invite-role-select");
    await expect(roleSelect.locator('option[value="member"]')).toHaveCount(1);
    await expect(roleSelect.locator('option[value="admin"]')).toHaveCount(1);
    await expect(roleSelect.locator('option[value="owner"]')).toHaveCount(0);

    await page.getByTestId("invite-email-input").fill("invitee@example.test");
    await roleSelect.selectOption("admin");
    await page.getByTestId("invite-submit").click();
    await expect(page.getByText(/Invitation sent/i)).toBeVisible();
  });

  test("member cannot open Team & Permissions", async ({ page }) => {
    await page.route("**/api/me", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify(MEMBER_ME),
      });
    });

    await page.goto("/documents");
    await expect(
      page.getByRole("link", { name: "Team & Permissions" }),
    ).toHaveCount(0);

    await page.goto("/team");
    await expect(page).toHaveURL(/\/documents/);
  });

  test("member cannot open Settings", async ({ page }) => {
    await page.route("**/api/me", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify(MEMBER_ME),
      });
    });

    await page.goto("/documents");
    await expect(
      page.getByRole("navigation", { name: "Workspace" }).getByText("Settings", {
        exact: true,
      }),
    ).toHaveCount(0);

    await page.goto("/settings");
    await expect(page).toHaveURL(/\/documents/);
  });
});
