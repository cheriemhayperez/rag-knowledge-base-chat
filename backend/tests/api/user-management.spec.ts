import { randomBytes } from "node:crypto";
import { expect, test } from "../fixtures/test-fixtures.js";
import { withTestServer } from "../helpers/http.js";
import {
  TEST_BUSINESS_A,
  TEST_BUSINESS_B,
  TEST_BUSINESS_UM,
} from "../helpers/db.js";
import {
  authHeaders,
  createTestApp,
  ensureTestMembership,
} from "../helpers/auth.js";
import { pool } from "../../src/config/database.js";
import { invitationEmailMock } from "../helpers/invitation-email-mock.js";

const OWNER_SUB = "auth0|um-owner";
const ADMIN_SUB = "auth0|um-admin";
const MEMBER_SUB = "auth0|um-member";
const SECOND_OWNER_SUB = "auth0|um-owner-2";
const OUTSIDER_SUB = "auth0|um-outsider";
const UM_OWNER_A_SUB = "auth0|um-iso-owner-a";
const UM_OWNER_B_SUB = "auth0|um-iso-owner-b";

function uniqueEmail(prefix: string): string {
  return `${prefix}.${randomBytes(5).toString("hex")}@example.test`;
}

async function ensureIsolatedBusiness(): Promise<void> {
  await pool.query(
    `INSERT INTO businesses (id, name, slug)
     VALUES ($1, 'User Mgmt Isolated', 'user-mgmt-isolated')
     ON CONFLICT (id) DO NOTHING`,
    [TEST_BUSINESS_UM],
  );
}

/** Cleanup only the isolated UM business — never touch A/B shared fixtures. */
async function cleanupIsolatedBusiness(): Promise<void> {
  await pool.query(`DELETE FROM invitations WHERE business_id = $1`, [
    TEST_BUSINESS_UM,
  ]);
  await pool.query(`DELETE FROM business_memberships WHERE business_id = $1`, [
    TEST_BUSINESS_UM,
  ]);
}

async function countActiveOwners(businessId: string): Promise<number> {
  const result = await pool.query<{ n: string }>(
    `SELECT count(*)::text AS n
     FROM business_memberships
     WHERE business_id = $1
       AND role = 'owner'
       AND status = 'active'`,
    [businessId],
  );
  return Number(result.rows[0]?.n ?? 0);
}

async function seedRolesOnSharedBusiness(): Promise<{
  ownerId: string;
  adminId: string;
  memberId: string;
  secondOwnerId: string;
}> {
  const owner = await ensureTestMembership({
    auth0Sub: OWNER_SUB,
    businessId: TEST_BUSINESS_A,
    role: "owner",
    email: "owner.um@example.test",
  });
  const admin = await ensureTestMembership({
    auth0Sub: ADMIN_SUB,
    businessId: TEST_BUSINESS_A,
    role: "admin",
    email: "admin.um@example.test",
  });
  const member = await ensureTestMembership({
    auth0Sub: MEMBER_SUB,
    businessId: TEST_BUSINESS_A,
    role: "member",
    email: "member.um@example.test",
  });
  const secondOwner = await ensureTestMembership({
    auth0Sub: SECOND_OWNER_SUB,
    businessId: TEST_BUSINESS_A,
    role: "owner",
    email: "owner2.um@example.test",
  });
  await ensureTestMembership({
    auth0Sub: OUTSIDER_SUB,
    businessId: TEST_BUSINESS_B,
    role: "owner",
    email: "outsider.um@example.test",
  });
  return {
    ownerId: owner.userId,
    adminId: admin.userId,
    memberId: member.userId,
    secondOwnerId: secondOwner.userId,
  };
}

test.describe("User management API", () => {
  test("owner can list members and invitations", async () => {
    await seedRolesOnSharedBusiness();
    invitationEmailMock.reset();
    invitationEmailMock.install();

    await withTestServer(createTestApp(), async (baseUrl) => {
      const headers = await authHeaders(OWNER_SUB, {
        businessId: TEST_BUSINESS_A,
      });
      const members = await fetch(`${baseUrl}/api/users/members`, { headers });
      const membersBody = await members.json();
      expect(members.status).toBe(200);
      expect(membersBody.businessId).toBe(TEST_BUSINESS_A);
      expect(membersBody.members.length).toBeGreaterThanOrEqual(3);

      const create = await fetch(`${baseUrl}/api/users/invitations`, {
        method: "POST",
        headers: { ...headers, "Content-Type": "application/json" },
        body: JSON.stringify({
          email: uniqueEmail("owner.invite"),
          role: "member",
        }),
      });
      expect(create.status).toBe(201);
      expect(invitationEmailMock.calls).toHaveLength(1);

      const invites = await fetch(`${baseUrl}/api/users/invitations`, {
        headers,
      });
      const invitesBody = await invites.json();
      expect(invites.status).toBe(200);
      expect(invitesBody.invitations.length).toBeGreaterThanOrEqual(1);
    });
  });

  test("member cannot manage users", async () => {
    await seedRolesOnSharedBusiness();
    await withTestServer(createTestApp(), async (baseUrl) => {
      const headers = await authHeaders(MEMBER_SUB, {
        businessId: TEST_BUSINESS_A,
      });
      const members = await fetch(`${baseUrl}/api/users/members`, { headers });
      expect(members.status).toBe(403);

      const create = await fetch(`${baseUrl}/api/users/invitations`, {
        method: "POST",
        headers: { ...headers, "Content-Type": "application/json" },
        body: JSON.stringify({
          email: uniqueEmail("member.blocked"),
          role: "member",
        }),
      });
      expect(create.status).toBe(403);
    });
  });

  test("admin can invite and revoke members but not owners", async () => {
    const seeded = await seedRolesOnSharedBusiness();
    invitationEmailMock.reset();
    invitationEmailMock.install();

    await withTestServer(createTestApp(), async (baseUrl) => {
      const headers = await authHeaders(ADMIN_SUB, {
        businessId: TEST_BUSINESS_A,
      });

      const create = await fetch(`${baseUrl}/api/users/invitations`, {
        method: "POST",
        headers: { ...headers, "Content-Type": "application/json" },
        body: JSON.stringify({
          email: uniqueEmail("admin.invite"),
          role: "member",
        }),
      });
      const createdBody = await create.json();
      expect(create.status).toBe(201);
      const invitationId = createdBody.invitation.id as string;

      const resend = await fetch(
        `${baseUrl}/api/users/invitations/${invitationId}/resend`,
        { method: "POST", headers },
      );
      expect(resend.status).toBe(200);

      const revokeInvite = await fetch(
        `${baseUrl}/api/users/invitations/${invitationId}/revoke`,
        { method: "POST", headers },
      );
      expect(revokeInvite.status).toBe(200);

      const revokeMember = await fetch(
        `${baseUrl}/api/users/members/${seeded.memberId}/revoke`,
        { method: "POST", headers },
      );
      expect(revokeMember.status).toBe(200);

      const revokeOwner = await fetch(
        `${baseUrl}/api/users/members/${seeded.ownerId}/revoke`,
        { method: "POST", headers },
      );
      const revokeOwnerBody = await revokeOwner.json();
      expect(revokeOwner.status).toBe(403);
      expect(revokeOwnerBody.error).toMatch(/owner/i);

      const ownerInvite = await fetch(`${baseUrl}/api/users/invitations`, {
        method: "POST",
        headers: { ...headers, "Content-Type": "application/json" },
        body: JSON.stringify({
          email: uniqueEmail("admin.owner.role"),
          role: "owner",
        }),
      });
      expect(ownerInvite.status).toBe(400);
    });
  });

  test("owner can resend and revoke invitations", async () => {
    await seedRolesOnSharedBusiness();
    invitationEmailMock.reset();
    invitationEmailMock.install();

    await withTestServer(createTestApp(), async (baseUrl) => {
      const headers = await authHeaders(OWNER_SUB, {
        businessId: TEST_BUSINESS_A,
      });

      const create = await fetch(`${baseUrl}/api/users/invitations`, {
        method: "POST",
        headers: { ...headers, "Content-Type": "application/json" },
        body: JSON.stringify({
          email: uniqueEmail("owner.cycle"),
          role: "admin",
        }),
      });
      const created = await create.json();
      expect(create.status).toBe(201);
      const invitationId = created.invitation.id as string;

      const resend = await fetch(
        `${baseUrl}/api/users/invitations/${invitationId}/resend`,
        { method: "POST", headers },
      );
      expect(resend.status).toBe(200);

      const revokeInvite = await fetch(
        `${baseUrl}/api/users/invitations/${invitationId}/revoke`,
        { method: "POST", headers },
      );
      expect(revokeInvite.status).toBe(200);
    });
  });

  test("isolated business: revoke one owner allowed; last active owner rejected", async () => {
    await ensureIsolatedBusiness();
    await cleanupIsolatedBusiness();

    const ownerA = await ensureTestMembership({
      auth0Sub: UM_OWNER_A_SUB,
      businessId: TEST_BUSINESS_UM,
      role: "owner",
      email: "iso.owner.a@example.test",
    });
    const ownerB = await ensureTestMembership({
      auth0Sub: UM_OWNER_B_SUB,
      businessId: TEST_BUSINESS_UM,
      role: "owner",
      email: "iso.owner.b@example.test",
    });

    expect(await countActiveOwners(TEST_BUSINESS_UM)).toBe(2);

    try {
      await withTestServer(createTestApp(), async (baseUrl) => {
        const headers = await authHeaders(UM_OWNER_A_SUB, {
          businessId: TEST_BUSINESS_UM,
        });

        const revokePeer = await fetch(
          `${baseUrl}/api/users/members/${ownerB.userId}/revoke`,
          { method: "POST", headers },
        );
        expect(revokePeer.status).toBe(200);
        expect(await countActiveOwners(TEST_BUSINESS_UM)).toBe(1);

        const revokeLast = await fetch(
          `${baseUrl}/api/users/members/${ownerA.userId}/revoke`,
          { method: "POST", headers },
        );
        const revokeLastBody = await revokeLast.json();
        expect(revokeLast.status).toBe(409);
        expect(revokeLastBody.error).toMatch(/last active owner/i);
        expect(await countActiveOwners(TEST_BUSINESS_UM)).toBe(1);
      });
    } finally {
      await cleanupIsolatedBusiness();
      // Shared A/B fixtures must remain untouched by this cleanup.
      const sharedA = await pool.query<{ n: string }>(
        `SELECT count(*)::text AS n FROM business_memberships WHERE business_id = $1`,
        [TEST_BUSINESS_A],
      );
      const sharedB = await pool.query<{ n: string }>(
        `SELECT count(*)::text AS n FROM business_memberships WHERE business_id = $1`,
        [TEST_BUSINESS_B],
      );
      expect(Number(sharedA.rows[0]?.n ?? 0)).toBeGreaterThan(0);
      expect(Number(sharedB.rows[0]?.n ?? 0)).toBeGreaterThan(0);
    }
  });

  test("unauthorized business access is forbidden", async () => {
    await seedRolesOnSharedBusiness();
    await withTestServer(createTestApp(), async (baseUrl) => {
      const headers = await authHeaders(OUTSIDER_SUB, {
        businessId: TEST_BUSINESS_A,
      });
      const members = await fetch(`${baseUrl}/api/users/members`, { headers });
      expect(members.status).toBe(403);

      const okOnOwn = await fetch(`${baseUrl}/api/users/members`, {
        headers: await authHeaders(OUTSIDER_SUB, {
          businessId: TEST_BUSINESS_B,
        }),
      });
      expect(okOnOwn.status).toBe(200);
    });
  });

  test("owner can revoke then reactivate member; admin cannot reactivate owner", async () => {
    const seeded = await seedRolesOnSharedBusiness();
    await withTestServer(createTestApp(), async (baseUrl) => {
      const ownerHeaders = await authHeaders(OWNER_SUB, {
        businessId: TEST_BUSINESS_A,
      });
      const adminHeaders = await authHeaders(ADMIN_SUB, {
        businessId: TEST_BUSINESS_A,
      });

      const revoke = await fetch(
        `${baseUrl}/api/users/members/${seeded.memberId}/revoke`,
        { method: "POST", headers: ownerHeaders },
      );
      expect(revoke.status).toBe(200);
      const revokedBody = await revoke.json();
      expect(revokedBody.member.status).toBe("revoked");
      expect(revokedBody.member.role).toBe("member");

      const reactivate = await fetch(
        `${baseUrl}/api/users/members/${seeded.memberId}/reactivate`,
        { method: "POST", headers: ownerHeaders },
      );
      expect(reactivate.status).toBe(200);
      const activeBody = await reactivate.json();
      expect(activeBody.member.status).toBe("active");
      expect(activeBody.member.role).toBe("member");

      // Put second owner into revoked state, then admin must not reactivate owners.
      const revokeOwner2 = await fetch(
        `${baseUrl}/api/users/members/${seeded.secondOwnerId}/revoke`,
        { method: "POST", headers: ownerHeaders },
      );
      expect(revokeOwner2.status).toBe(200);

      const adminReactivateOwner = await fetch(
        `${baseUrl}/api/users/members/${seeded.secondOwnerId}/reactivate`,
        { method: "POST", headers: adminHeaders },
      );
      expect(adminReactivateOwner.status).toBe(403);
    });
  });

  test("cannot reactivate disabled user account", async () => {
    const seeded = await seedRolesOnSharedBusiness();
    await pool.query(`UPDATE users SET status = 'disabled' WHERE id = $1`, [
      seeded.memberId,
    ]);
    await pool.query(
      `UPDATE business_memberships
       SET status = 'revoked', updated_at = now()
       WHERE user_id = $1 AND business_id = $2`,
      [seeded.memberId, TEST_BUSINESS_A],
    );

    try {
      await withTestServer(createTestApp(), async (baseUrl) => {
        const headers = await authHeaders(OWNER_SUB, {
          businessId: TEST_BUSINESS_A,
        });
        const res = await fetch(
          `${baseUrl}/api/users/members/${seeded.memberId}/reactivate`,
          { method: "POST", headers },
        );
        const body = await res.json();
        expect(res.status).toBe(403);
        expect(body.error).toMatch(/disabled/i);
      });
    } finally {
      await pool.query(`UPDATE users SET status = 'active' WHERE id = $1`, [
        seeded.memberId,
      ]);
    }
  });

  test("invitation list does not expose raw lastEmailError details", async () => {
    await ensureIsolatedBusiness();
    await cleanupIsolatedBusiness();
    invitationEmailMock.reset();
    invitationEmailMock.install();

    await ensureTestMembership({
      auth0Sub: "auth0|um-invite-list",
      businessId: TEST_BUSINESS_UM,
      role: "owner",
      email: "iso.invite.list@example.test",
    });

    try {
      await withTestServer(createTestApp(), async (baseUrl) => {
        const headers = await authHeaders("auth0|um-invite-list", {
          businessId: TEST_BUSINESS_UM,
        });
        const email = uniqueEmail("list.sanitize");
        const create = await fetch(`${baseUrl}/api/users/invitations`, {
          method: "POST",
          headers: { ...headers, "Content-Type": "application/json" },
          body: JSON.stringify({ email, role: "member" }),
        });
        const created = await create.json();
        expect(create.status).toBe(201);

        const rawError = "Resend 500 upstream: rate limited for tenant";
        await pool.query(
          `UPDATE invitations SET last_email_error = $1 WHERE id = $2`,
          [rawError, created.invitation.id],
        );

        const list = await fetch(`${baseUrl}/api/users/invitations`, {
          headers,
        });
        const body = await list.json();
        expect(list.status).toBe(200);
        const row = body.invitations.find(
          (invitation: { id: string }) =>
            invitation.id === created.invitation.id,
        );
        expect(row?.lastEmailError).toBe("delivery_failed");
        expect(JSON.stringify(body)).not.toMatch(/Resend 500|rate limited/i);
      });
    } finally {
      await cleanupIsolatedBusiness();
      await pool.query(`DELETE FROM users WHERE auth0_sub = $1`, [
        "auth0|um-invite-list",
      ]);
    }
  });

  test("create invitation ignores client businessId and uses auth tenant", async () => {
    await seedRolesOnSharedBusiness();
    invitationEmailMock.reset();
    invitationEmailMock.install();

    await withTestServer(createTestApp(), async (baseUrl) => {
      const headers = await authHeaders(OWNER_SUB, {
        businessId: TEST_BUSINESS_A,
      });
      const email = uniqueEmail("scoped");
      const create = await fetch(`${baseUrl}/api/users/invitations`, {
        method: "POST",
        headers: { ...headers, "Content-Type": "application/json" },
        body: JSON.stringify({
          email,
          role: "member",
          businessId: TEST_BUSINESS_B,
        }),
      });
      const body = await create.json();
      expect(create.status).toBe(201);

      const row = await pool.query<{ business_id: string }>(
        `SELECT business_id FROM invitations WHERE id = $1`,
        [body.invitation.id],
      );
      expect(row.rows[0]?.business_id).toBe(TEST_BUSINESS_A);
    });
  });
});
