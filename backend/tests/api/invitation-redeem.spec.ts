import { randomBytes } from "node:crypto";
import { expect, test } from "../fixtures/test-fixtures.js";
import { pool } from "../../src/config/database.js";
import { createInvitation, revokeInvitation } from "../../src/services/invitations.js";
import { hashInvitationToken } from "../../src/utils/invitationToken.js";
import {
  ensureTestMembership,
  createTestApp,
  TEST_AUTH_SUB_A,
} from "../helpers/auth.js";
import { TEST_BUSINESS_A } from "../helpers/db.js";
import { withTestServer } from "../helpers/http.js";

function uniqueEmail(prefix: string): string {
  return `${prefix}.${randomBytes(6).toString("hex")}@example.test`;
}

async function deleteInvitation(invitationId: string): Promise<void> {
  await pool.query(`DELETE FROM invitations WHERE id = $1`, [invitationId]);
}

test.describe("POST /api/invitations/redeem/start", () => {
  test("returns 201 with opaque session id and minimal invitation metadata", async () => {
    const { userId } = await ensureTestMembership({
      auth0Sub: TEST_AUTH_SUB_A,
      businessId: TEST_BUSINESS_A,
      role: "owner",
    });
    const created = await createInvitation({
      businessId: TEST_BUSINESS_A,
      invitedByUserId: userId,
      email: uniqueEmail("api.redeem.ok"),
      role: "member",
    });

    try {
      await withTestServer(createTestApp(), async (baseUrl) => {
        const response = await fetch(`${baseUrl}/api/invitations/redeem/start`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ token: created.rawToken }),
        });
        const body = (await response.json()) as {
          redeemSessionId?: string;
          expiresAt?: string;
          invitation?: { id?: string; role?: string; expiresAt?: string };
          error?: string;
        };

        expect(response.status).toBe(201);
        expect(typeof body.redeemSessionId).toBe("string");
        expect(body.redeemSessionId!.length).toBeGreaterThan(40);
        expect(body.invitation?.id).toBe(created.invitation.id);
        expect(body.invitation?.role).toBe("member");
        expect(body.invitation?.expiresAt).toBeTruthy();
        expect(body.expiresAt).toBeTruthy();
        expect(JSON.stringify(body)).not.toContain(created.rawToken);
        expect(JSON.stringify(body)).not.toContain(
          hashInvitationToken(created.rawToken),
        );
        expect(JSON.stringify(body)).not.toContain(
          hashInvitationToken(body.redeemSessionId!),
        );
      });
    } finally {
      await deleteInvitation(created.invitation.id);
    }
  });

  test("rejects missing token, invalid token, and terminal invitations", async () => {
    const { userId } = await ensureTestMembership({
      auth0Sub: TEST_AUTH_SUB_A,
      businessId: TEST_BUSINESS_A,
      role: "owner",
    });
    const pending = await createInvitation({
      businessId: TEST_BUSINESS_A,
      invitedByUserId: userId,
      email: uniqueEmail("api.redeem.pending"),
      role: "admin",
    });
    const revoked = await createInvitation({
      businessId: TEST_BUSINESS_A,
      invitedByUserId: userId,
      email: uniqueEmail("api.redeem.revoked"),
      role: "member",
    });
    const accepted = await createInvitation({
      businessId: TEST_BUSINESS_A,
      invitedByUserId: userId,
      email: uniqueEmail("api.redeem.accepted"),
      role: "member",
    });
    const expired = await createInvitation({
      businessId: TEST_BUSINESS_A,
      invitedByUserId: userId,
      email: uniqueEmail("api.redeem.expired"),
      role: "member",
    });

    try {
      await revokeInvitation(revoked.invitation.id);
      await pool.query(
        `UPDATE invitations
         SET status = 'accepted', accepted_at = now(), updated_at = now()
         WHERE id = $1`,
        [accepted.invitation.id],
      );
      await pool.query(
        `UPDATE invitations
         SET expires_at = now() - interval '2 minutes', updated_at = now()
         WHERE id = $1`,
        [expired.invitation.id],
      );

      await withTestServer(createTestApp(), async (baseUrl) => {
        const missing = await fetch(`${baseUrl}/api/invitations/redeem/start`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({}),
        });
        expect(missing.status).toBe(400);

        const invalid = await fetch(`${baseUrl}/api/invitations/redeem/start`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ token: "nope" }),
        });
        expect(invalid.status).toBe(404);

        const revokedRes = await fetch(
          `${baseUrl}/api/invitations/redeem/start`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ token: revoked.rawToken }),
          },
        );
        expect(revokedRes.status).toBe(403);

        const acceptedRes = await fetch(
          `${baseUrl}/api/invitations/redeem/start`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ token: accepted.rawToken }),
          },
        );
        expect(acceptedRes.status).toBe(409);

        const expiredRes = await fetch(
          `${baseUrl}/api/invitations/redeem/start`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ token: expired.rawToken }),
          },
        );
        expect(expiredRes.status).toBe(410);

        // Sanity: pending still works on the public route without Auth header.
        const ok = await fetch(`${baseUrl}/api/invitations/redeem/start`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ token: pending.rawToken }),
        });
        expect(ok.status).toBe(201);
      });
    } finally {
      await deleteInvitation(pending.invitation.id);
      await deleteInvitation(revoked.invitation.id);
      await deleteInvitation(accepted.invitation.id);
      await deleteInvitation(expired.invitation.id);
    }
  });
});
