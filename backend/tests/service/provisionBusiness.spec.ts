import { randomBytes } from "node:crypto";
import { expect, test } from "../fixtures/test-fixtures.js";
import { pool } from "../../src/config/database.js";
import {
  BusinessProvisionError,
  provisionBusinessWithOwner,
} from "../../src/services/provisionBusiness.js";
import {
  assertTestDatabaseAllowed,
  getTestDatabaseUrl,
} from "../helpers/db.js";
import { TEST_AUTH_SUB_A, countUsersByAuth0Sub } from "../helpers/auth.js";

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

async function readMembershipRole(
  userId: string,
  businessId: string,
): Promise<string | null> {
  const result = await pool.query<{ role: string }>(
    `SELECT role
     FROM business_memberships
     WHERE user_id = $1 AND business_id = $2`,
    [userId, businessId],
  );
  return result.rows[0]?.role ?? null;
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

test.describe("provisionBusinessWithOwner", () => {
  test.beforeAll(() => {
    assertTestDatabaseAllowed(getTestDatabaseUrl());
  });

  test("creates a business, Auth0 user, and owner membership in one transaction", async () => {
    const auth0Sub = uniqueAuth0Sub("provision.ok");
    const slug = uniqueSlug("provision-ok");
    let businessId: string | undefined;
    let userId: string | undefined;

    try {
      const result = await provisionBusinessWithOwner({
        name: "Provisioned Co",
        slug,
        auth0Sub,
        email: "owner@example.test",
      });

      businessId = result.business.id;
      userId = result.user.id;

      expect(result.business.name).toBe("Provisioned Co");
      expect(result.business.slug).toBe(slug);
      expect(result.user.auth0Sub).toBe(auth0Sub);
      expect(result.user.email).toBe("owner@example.test");
      expect(result.membership).toEqual({
        userId: result.user.id,
        businessId: result.business.id,
        role: "owner",
      });
      expect(await readMembershipRole(result.user.id, result.business.id)).toBe(
        "owner",
      );
      expect(await countBusinessesBySlug(slug)).toBe(1);
      expect(await countUsersByAuth0Sub(auth0Sub)).toBe(1);
    } finally {
      await deleteProvisioned({ businessId, userId, auth0Sub });
    }
  });

  test("rejects a duplicate business slug and does not create the user", async () => {
    const auth0Sub = uniqueAuth0Sub("provision.slug");

    await expect(
      provisionBusinessWithOwner({
        name: "Duplicate Slug Co",
        slug: "acme-test",
        auth0Sub,
        email: "dup-slug@example.test",
      }),
    ).rejects.toMatchObject({
      name: BusinessProvisionError.name,
      statusCode: 409,
      message: "Business slug already exists",
    });

    expect(await countUsersByAuth0Sub(auth0Sub)).toBe(0);
    expect(await countBusinessesBySlug("acme-test")).toBe(1);
  });

  test("rejects a user who already belongs to another business", async () => {
    const slug = uniqueSlug("provision-taken");

    await expect(
      provisionBusinessWithOwner({
        name: "Second Company",
        slug,
        auth0Sub: TEST_AUTH_SUB_A,
      }),
    ).rejects.toMatchObject({
      name: BusinessProvisionError.name,
      statusCode: 409,
      message: "User already belongs to another company",
    });

    expect(await countBusinessesBySlug(slug)).toBe(0);
  });

  test("rolls back the new user when business insert fails", async () => {
    const firstSub = uniqueAuth0Sub("provision.rollback.owner");
    const secondSub = uniqueAuth0Sub("provision.rollback.other");
    const slug = uniqueSlug("provision-rollback");
    let firstBusinessId: string | undefined;
    let firstUserId: string | undefined;

    try {
      const created = await provisionBusinessWithOwner({
        name: "Rollback Owner Co",
        slug,
        auth0Sub: firstSub,
        email: "rollback-owner@example.test",
      });
      firstBusinessId = created.business.id;
      firstUserId = created.user.id;

      await expect(
        provisionBusinessWithOwner({
          name: "Rollback Other Co",
          slug,
          auth0Sub: secondSub,
          email: "rollback-other@example.test",
        }),
      ).rejects.toMatchObject({
        name: BusinessProvisionError.name,
        statusCode: 409,
        message: "Business slug already exists",
      });

      expect(await countUsersByAuth0Sub(secondSub)).toBe(0);
      expect(await countBusinessesBySlug(slug)).toBe(1);
      expect(await countUsersByAuth0Sub(firstSub)).toBe(1);
    } finally {
      await deleteProvisioned({
        businessId: firstBusinessId,
        userId: firstUserId,
        auth0Sub: firstSub,
      });
      await deleteProvisioned({ auth0Sub: secondSub });
    }
  });
});
