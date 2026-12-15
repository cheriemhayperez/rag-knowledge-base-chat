import { expect, test } from "../fixtures/test-fixtures.js";
import { withTestServer } from "../helpers/http.js";
import { TEST_BUSINESS_A } from "../helpers/db.js";
import {
  createTestApp,
  ensureTestMembership,
  ensureTestUser,
  TEST_AUTH_SUB_A,
} from "../helpers/auth.js";
import { createInvitation } from "../../src/services/invitations.js";
import { pool } from "../../src/config/database.js";

const ACTION_SECRET = "test-auth0-action-secret-do-not-use-elsewhere";
const SUB_REVOKED = "auth0|login-access-revoked";
const SUB_DISABLED = "auth0|login-access-disabled";
const SUB_NONE = "auth0|login-access-none";
const SUB_UNKNOWN = "auth0|login-access-unknown";
const SUB_INVITEE = "auth0|login-access-invitee";

test.describe("POST /auth/check-login-access", () => {
  test.beforeEach(() => {
    process.env.AUTH0_ACTION_SECRET = ACTION_SECRET;
  });

  test.afterEach(async () => {
    await pool.query(`DELETE FROM invitations WHERE email_normalized LIKE $1`, [
      "login.access.%",
    ]);
    for (const sub of [
      SUB_REVOKED,
      SUB_DISABLED,
      SUB_NONE,
      SUB_UNKNOWN,
      SUB_INVITEE,
    ]) {
      await pool.query(
        `DELETE FROM business_memberships WHERE user_id IN (
           SELECT id FROM users WHERE auth0_sub = $1
         )`,
        [sub],
      );
      await pool.query(`DELETE FROM users WHERE auth0_sub = $1`, [sub]);
    }
  });

  async function postAccess(
    baseUrl: string,
    body: Record<string, unknown>,
    secret = ACTION_SECRET,
  ) {
    return fetch(`${baseUrl}/auth/check-login-access`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Action-Secret": secret,
      },
      body: JSON.stringify(body),
    });
  }

  test("active membership allows login", async () => {
    await ensureTestMembership({
      auth0Sub: TEST_AUTH_SUB_A,
      businessId: TEST_BUSINESS_A,
      role: "owner",
      email: "owner@example.test",
    });

    await withTestServer(createTestApp(), async (baseUrl) => {
      const response = await postAccess(baseUrl, {
        sub: TEST_AUTH_SUB_A,
        email: "owner@example.test",
      });
      const json = await response.json();
      expect(response.status).toBe(200);
      expect(json.allow).toBe(true);
      expect(json.reason).toBe("active_membership");
    });
  });

  test("revoked membership denies login", async () => {
    await ensureTestMembership({
      auth0Sub: SUB_REVOKED,
      businessId: TEST_BUSINESS_A,
      role: "member",
      membershipStatus: "revoked",
      email: "login.access.revoked@example.test",
    });

    await withTestServer(createTestApp(), async (baseUrl) => {
      const response = await postAccess(baseUrl, {
        sub: SUB_REVOKED,
        email: "login.access.revoked@example.test",
      });
      const json = await response.json();
      expect(response.status).toBe(403);
      expect(json.allow).toBe(false);
      expect(json.reason).toBe("revoked");
    });
  });

  test("disabled user denies login", async () => {
    await ensureTestUser({
      auth0Sub: SUB_DISABLED,
      email: "login.access.disabled@example.test",
      status: "disabled",
    });

    await withTestServer(createTestApp(), async (baseUrl) => {
      const response = await postAccess(baseUrl, {
        sub: SUB_DISABLED,
        email: "login.access.disabled@example.test",
      });
      const json = await response.json();
      expect(response.status).toBe(403);
      expect(json.allow).toBe(false);
      expect(json.reason).toBe("disabled");
    });
  });

  test("active user without membership can authenticate to create a business", async () => {
    await ensureTestUser({
      auth0Sub: SUB_NONE,
      email: "login.access.none@example.test",
      status: "active",
    });

    await withTestServer(createTestApp(), async (baseUrl) => {
      const response = await postAccess(baseUrl, {
        sub: SUB_NONE,
        email: "login.access.none@example.test",
      });
      const json = await response.json();
      expect(response.status).toBe(200);
      expect(json.allow).toBe(true);
      expect(json.reason).toBe("can_create_business");
    });
  });

  test("unknown Auth0 subject can authenticate without an invitation", async () => {
    await withTestServer(createTestApp(), async (baseUrl) => {
      const response = await postAccess(baseUrl, {
        sub: SUB_UNKNOWN,
        email: "login.access.unknown@example.test",
      });
      const json = await response.json();
      expect(response.status).toBe(200);
      expect(json.allow).toBe(true);
      expect(json.reason).toBe("can_create_business");
    });
  });

  test("pending invitation allows login for onboarding", async () => {
    const { userId: inviterId } = await ensureTestMembership({
      auth0Sub: TEST_AUTH_SUB_A,
      businessId: TEST_BUSINESS_A,
      role: "owner",
    });
    const email = `login.access.invitee.${Date.now()}@example.test`;
    await createInvitation({
      businessId: TEST_BUSINESS_A,
      invitedByUserId: inviterId,
      email,
      role: "member",
    });

    await withTestServer(createTestApp(), async (baseUrl) => {
      const response = await postAccess(baseUrl, {
        sub: SUB_INVITEE,
        email,
      });
      const json = await response.json();
      expect(response.status).toBe(200);
      expect(json.allow).toBe(true);
      expect(json.reason).toBe("pending_invitation");
    });
  });

  test("rejects a secret supplied only in the JSON body", async () => {
    await withTestServer(createTestApp(), async (baseUrl) => {
      const response = await fetch(`${baseUrl}/auth/check-login-access`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sub: TEST_AUTH_SUB_A,
          actionSecret: ACTION_SECRET,
        }),
      });
      expect(response.status).toBe(401);
      const json = await response.json();
      expect(json.allow).toBe(false);
    });
  });

  test("JSON body cannot override a wrong header secret", async () => {
    await withTestServer(createTestApp(), async (baseUrl) => {
      const response = await fetch(`${baseUrl}/auth/check-login-access`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Action-Secret": "wrong-secret",
        },
        body: JSON.stringify({
          sub: TEST_AUTH_SUB_A,
          actionSecret: ACTION_SECRET,
        }),
      });
      expect(response.status).toBe(401);
      const json = await response.json();
      expect(json.allow).toBe(false);
    });
  });

  test("Authorization Bearer shared secret is accepted", async () => {
    await ensureTestMembership({
      auth0Sub: TEST_AUTH_SUB_A,
      businessId: TEST_BUSINESS_A,
      role: "owner",
      email: "owner@example.test",
    });

    await withTestServer(createTestApp(), async (baseUrl) => {
      const response = await fetch(`${baseUrl}/auth/check-login-access`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${ACTION_SECRET}`,
        },
        body: JSON.stringify({
          sub: TEST_AUTH_SUB_A,
          email: "owner@example.test",
        }),
      });
      const json = await response.json();
      expect(response.status).toBe(200);
      expect(json.allow).toBe(true);
      expect(json.reason).toBe("active_membership");
    });
  });

  test("invalid shared secret is rejected", async () => {
    await withTestServer(createTestApp(), async (baseUrl) => {
      const response = await postAccess(
        baseUrl,
        { sub: TEST_AUTH_SUB_A },
        "wrong-secret",
      );
      expect(response.status).toBe(401);
      const json = await response.json();
      expect(json.allow).toBe(false);
    });
  });

  test("missing action secret configuration fails closed", async () => {
    delete process.env.AUTH0_ACTION_SECRET;
    await withTestServer(createTestApp(), async (baseUrl) => {
      const response = await fetch(`${baseUrl}/auth/check-login-access`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sub: TEST_AUTH_SUB_A }),
      });
      expect(response.status).toBe(503);
      const json = await response.json();
      expect(json.allow).toBe(false);
    });
    process.env.AUTH0_ACTION_SECRET = ACTION_SECRET;
  });
});
