import { randomBytes } from "node:crypto";
import { expect, test } from "../fixtures/test-fixtures.js";
import { withTestServer } from "../helpers/http.js";
import { TEST_BUSINESS_A } from "../helpers/db.js";
import { pool } from "../../src/config/database.js";
import {
  authHeaders,
  countUsersByAuth0Sub,
  createTestApp,
  ensureTestMembership,
  TEST_AUTH_SUB_A,
} from "../helpers/auth.js";

function uniqueSlug(prefix: string): string {
  return `${prefix}-${randomBytes(6).toString("hex")}`;
}

function uniqueAuth0Sub(prefix: string): string {
  return `auth0|${prefix}-${randomBytes(6).toString("hex")}`;
}

async function countBusinessesBySlug(slug: string): Promise<number> {
  const result = await pool.query<{ n: string }>(
    `SELECT count(*)::text AS n FROM businesses WHERE slug = $1`,
    [slug],
  );
  return Number(result.rows[0]?.n ?? 0);
}

async function readUserAuth0Sub(userId: string): Promise<string | null> {
  const result = await pool.query<{ auth0Sub: string }>(
    `SELECT auth0_sub AS "auth0Sub" FROM users WHERE id = $1`,
    [userId],
  );
  return result.rows[0]?.auth0Sub ?? null;
}

async function deleteProvisioned(options: {
  businessId?: string;
  userId?: string;
  auth0Sub?: string;
}): Promise<void> {
  if (options.userId) {
    await pool.query(`DELETE FROM business_memberships WHERE user_id = $1`, [
      options.userId,
    ]);
  }
  if (options.businessId) {
    await pool.query(`DELETE FROM businesses WHERE id = $1`, [
      options.businessId,
    ]);
  }
  if (options.userId) {
    await pool.query(`DELETE FROM users WHERE id = $1`, [options.userId]);
  } else if (options.auth0Sub) {
    await pool.query(`DELETE FROM users WHERE auth0_sub = $1`, [
      options.auth0Sub,
    ]);
  }
}

async function postBusiness(
  baseUrl: string,
  options: {
    sub?: string;
    headers?: Record<string, string>;
    body?: unknown;
  },
): Promise<Response> {
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    ...(options.headers ??
      (options.sub ? await authHeaders(options.sub) : {})),
  };
  return fetch(`${baseUrl}/api/businesses`, {
    method: "POST",
    headers,
    body: JSON.stringify(options.body ?? {}),
  });
}

test.describe("POST /api/businesses", () => {
  test("creates a business and owner membership for the verified Auth0 subject", async () => {
    const auth0Sub = uniqueAuth0Sub("api.business.ok");
    const slug = uniqueSlug("api-business-ok");
    let businessId: string | undefined;
    let userId: string | undefined;

    await withTestServer(createTestApp(), async (baseUrl) => {
      try {
        const response = await postBusiness(baseUrl, {
          sub: auth0Sub,
          body: { name: "API Provisioned Co", slug },
        });
        const body = await response.json();

        expect(response.status).toBe(201);
        expect(body.business).toMatchObject({
          name: "API Provisioned Co",
          slug,
        });
        expect(body.business.id).toEqual(expect.any(String));
        expect(body.membership).toEqual({
          userId: expect.any(String),
          businessId: body.business.id,
          role: "owner",
        });
        expect(body.membership).not.toHaveProperty("auth0Sub");

        businessId = body.business.id;
        userId = body.membership.userId;
        expect(await readUserAuth0Sub(userId!)).toBe(auth0Sub);
        expect(await countBusinessesBySlug(slug)).toBe(1);
      } finally {
        await deleteProvisioned({ businessId, userId, auth0Sub });
      }
    });
  });

  test("unauthenticated request returns 401", async () => {
    await withTestServer(createTestApp(), async (baseUrl) => {
      const response = await fetch(`${baseUrl}/api/businesses`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: "Unauth Co",
          slug: uniqueSlug("api-business-unauth"),
        }),
      });
      const body = await response.json();
      expect(response.status).toBe(401);
      expect(body.error).toBe("Unauthorized");
    });
  });

  test("duplicate slug returns 409 and does not create the user", async () => {
    const auth0Sub = uniqueAuth0Sub("api.business.slug");

    await withTestServer(createTestApp(), async (baseUrl) => {
      const response = await postBusiness(baseUrl, {
        sub: auth0Sub,
        body: { name: "Duplicate Slug Co", slug: "acme-test" },
      });
      const body = await response.json();
      expect(response.status).toBe(409);
      expect(body.error).toBe("Business slug already exists");
      expect(await countUsersByAuth0Sub(auth0Sub)).toBe(0);
    });
  });

  test("revoked membership still cannot create another business", async () => {
    const auth0Sub = uniqueAuth0Sub("api.business.revoked");
    const slug = uniqueSlug("api-business-revoked");
    const { userId } = await ensureTestMembership({
      auth0Sub,
      businessId: TEST_BUSINESS_A,
      role: "member",
      membershipStatus: "revoked",
    });

    await withTestServer(createTestApp(), async (baseUrl) => {
      try {
        const response = await postBusiness(baseUrl, {
          sub: auth0Sub,
          body: { name: "Revoked Co", slug },
        });
        const body = await response.json();
        expect(response.status).toBe(409);
        expect(body.error).toBe("User already belongs to another company");
        expect(await countBusinessesBySlug(slug)).toBe(0);
      } finally {
        await deleteProvisioned({ userId, auth0Sub });
        await pool.query(`DELETE FROM businesses WHERE slug = $1`, [slug]);
      }
    });
  });

  test("user already belonging to another business returns 409", async () => {
    const slug = uniqueSlug("api-business-taken");

    await withTestServer(createTestApp(), async (baseUrl) => {
      try {
        const response = await postBusiness(baseUrl, {
          sub: TEST_AUTH_SUB_A,
          body: { name: "Second Company", slug },
        });
        const body = await response.json();
        expect(response.status).toBe(409);
        expect(body.error).toBe("User already belongs to another company");
        expect(await countBusinessesBySlug(slug)).toBe(0);
      } finally {
        await pool.query(`DELETE FROM businesses WHERE slug = $1`, [slug]);
      }
    });
  });

  test("ignores spoofed Auth0 subject, user ID, and role in the request body", async () => {
    const auth0Sub = uniqueAuth0Sub("api.business.spoof");
    const slug = uniqueSlug("api-business-spoof");
    let businessId: string | undefined;
    let userId: string | undefined;

    await withTestServer(createTestApp(), async (baseUrl) => {
      try {
        const response = await postBusiness(baseUrl, {
          sub: auth0Sub,
          body: {
            name: "Spoof Co",
            slug,
            auth0Sub: TEST_AUTH_SUB_A,
            userId: "00000000-0000-4000-8000-0000000000aa",
            role: "member",
            owner: TEST_AUTH_SUB_A,
          },
        });
        const body = await response.json();

        expect(response.status).toBe(201);
        expect(body.membership.role).toBe("owner");
        expect(body.membership.userId).not.toBe(
          "00000000-0000-4000-8000-0000000000aa",
        );

        businessId = body.business.id;
        userId = body.membership.userId;
        expect(await readUserAuth0Sub(userId!)).toBe(auth0Sub);
        expect(await readUserAuth0Sub(userId!)).not.toBe(TEST_AUTH_SUB_A);
      } finally {
        await deleteProvisioned({ businessId, userId, auth0Sub });
      }
    });
  });

  test("invalid input returns 400", async () => {
    await withTestServer(createTestApp(), async (baseUrl) => {
      const missingName = await postBusiness(baseUrl, {
        sub: uniqueAuth0Sub("api.business.400.name"),
        body: { slug: uniqueSlug("api-business-400") },
      });
      expect(missingName.status).toBe(400);
      expect((await missingName.json()).error).toBe("name is required");

      const missingSlug = await postBusiness(baseUrl, {
        sub: uniqueAuth0Sub("api.business.400.slug"),
        body: { name: "No Slug Co" },
      });
      expect(missingSlug.status).toBe(400);
      expect((await missingSlug.json()).error).toBe("slug is required");
    });
  });
});
