import { randomBytes } from "node:crypto";
import { expect, test } from "../fixtures/test-fixtures.js";
import { pool } from "../../src/config/database.js";
import { createInvitation } from "../../src/services/invitations.js";
import { startInvitationRedemption } from "../../src/services/invitationRedeemSessions.js";
import { hashInvitationToken } from "../../src/utils/invitationToken.js";
import {
  countUsersByAuth0Sub,
  createTestApp,
  ensureTestMembership,
  ensureTestUser,
  signTestAccessToken,
  TEST_AUTH_SUB_A,
  TEST_AUTH_SUB_B,
} from "../helpers/auth.js";
import { ensureInvitationRedeemSessionsSchema } from "../helpers/auth-schema.js";
import { TEST_BUSINESS_A, TEST_BUSINESS_B } from "../helpers/db.js";
import { withTestServer } from "../helpers/http.js";

const GOOGLE_SUB = "google-oauth2|invitee-accept-1";
const GOOGLE_SUB_OTHER = "google-oauth2|invitee-accept-2";

function uniqueEmail(prefix: string): string {
  return `${prefix}.${randomBytes(6).toString("hex")}@example.test`;
}

async function deleteInvitation(invitationId: string): Promise<void> {
  await pool.query(`DELETE FROM invitation_redeem_sessions WHERE invitation_id = $1`, [
    invitationId,
  ]);
  await pool.query(`DELETE FROM invitations WHERE id = $1`, [invitationId]);
}

async function googleHeaders(options: {
  sub: string;
  email: string;
  emailVerified?: boolean;
  connection?: string;
  omitNamespaced?: boolean;
}): Promise<Record<string, string>> {
  const token = await signTestAccessToken({
    sub: options.sub,
    namespacedEmail: options.omitNamespaced ? undefined : options.email,
    emailVerified: options.omitNamespaced
      ? undefined
      : (options.emailVerified ?? true),
    connection: options.omitNamespaced
      ? undefined
      : (options.connection ?? "google-oauth2"),
  });
  return {
    Authorization: `Bearer ${token}`,
    "Content-Type": "application/json",
  };
}

async function membershipCount(
  userId: string,
  businessId: string,
): Promise<number> {
  const result = await pool.query<{ n: string }>(
    `SELECT count(*)::text AS n
     FROM business_memberships
     WHERE user_id = $1
       AND business_id = $2
       AND status = 'active'`,
    [userId, businessId],
  );
  return Number(result.rows[0]?.n ?? 0);
}

test.describe("POST /api/invitations/accept", () => {
  test.beforeAll(async () => {
    const client = await pool.connect();
    try {
      await ensureInvitationRedeemSessionsSchema(client);
    } finally {
      client.release();
    }
  });

  test("valid Google acceptance creates user, membership, consumes session", async () => {
    const email = uniqueEmail("accept.ok");
    const { userId: inviterId } = await ensureTestMembership({
      auth0Sub: TEST_AUTH_SUB_A,
      businessId: TEST_BUSINESS_A,
      role: "owner",
    });
    const created = await createInvitation({
      businessId: TEST_BUSINESS_A,
      invitedByUserId: inviterId,
      email,
      role: "member",
    });
    const started = await startInvitationRedemption(created.rawToken);

    try {
      expect(await countUsersByAuth0Sub(GOOGLE_SUB)).toBe(0);

      await withTestServer(createTestApp(), async (baseUrl) => {
        const response = await fetch(`${baseUrl}/api/invitations/accept`, {
          method: "POST",
          headers: await googleHeaders({ sub: GOOGLE_SUB, email }),
          body: JSON.stringify({ redeemSessionId: started.redeemSessionId }),
        });
        const body = (await response.json()) as {
          invitationId?: string;
          businessId?: string;
          role?: string;
          userId?: string;
          idempotent?: boolean;
          error?: string;
        };

        expect(response.status).toBe(200);
        expect(body.invitationId).toBe(created.invitation.id);
        expect(body.businessId).toBe(TEST_BUSINESS_A);
        expect(body.role).toBe("member");
        expect(body.idempotent).toBe(false);
        expect(typeof body.userId).toBe("string");
        expect(JSON.stringify(body)).not.toContain(started.redeemSessionId);
        expect(JSON.stringify(body)).not.toContain(created.rawToken);

        expect(await countUsersByAuth0Sub(GOOGLE_SUB)).toBe(1);
        expect(await membershipCount(body.userId!, TEST_BUSINESS_A)).toBe(1);

        const invite = await pool.query<{
          status: string;
          accepted_auth0_sub: string | null;
        }>(
          `SELECT status, accepted_auth0_sub FROM invitations WHERE id = $1`,
          [created.invitation.id],
        );
        expect(invite.rows[0]?.status).toBe("accepted");
        expect(invite.rows[0]?.accepted_auth0_sub).toBe(GOOGLE_SUB);

        const session = await pool.query<{ consumed_at: Date | null }>(
          `SELECT consumed_at FROM invitation_redeem_sessions WHERE token_hash = $1`,
          [hashInvitationToken(started.redeemSessionId)],
        );
        expect(session.rows[0]?.consumed_at).toBeTruthy();
      });
    } finally {
      await pool.query(`DELETE FROM business_memberships WHERE user_id IN (
        SELECT id FROM users WHERE auth0_sub = $1
      )`, [GOOGLE_SUB]);
      await pool.query(`DELETE FROM users WHERE auth0_sub = $1`, [GOOGLE_SUB]);
      await deleteInvitation(created.invitation.id);
    }
  });

  test("rejects wrong email, unverified email, and wrong connection", async () => {
    const email = uniqueEmail("accept.claims");
    const { userId: inviterId } = await ensureTestMembership({
      auth0Sub: TEST_AUTH_SUB_A,
      businessId: TEST_BUSINESS_A,
      role: "owner",
    });
    const created = await createInvitation({
      businessId: TEST_BUSINESS_A,
      invitedByUserId: inviterId,
      email,
      role: "admin",
    });
    const started = await startInvitationRedemption(created.rawToken);

    try {
      await withTestServer(createTestApp(), async (baseUrl) => {
        const wrongEmail = await fetch(`${baseUrl}/api/invitations/accept`, {
          method: "POST",
          headers: await googleHeaders({
            sub: GOOGLE_SUB,
            email: uniqueEmail("other"),
          }),
          body: JSON.stringify({ redeemSessionId: started.redeemSessionId }),
        });
        expect(wrongEmail.status).toBe(403);

        const unverified = await fetch(`${baseUrl}/api/invitations/accept`, {
          method: "POST",
          headers: await googleHeaders({
            sub: GOOGLE_SUB,
            email,
            emailVerified: false,
          }),
          body: JSON.stringify({ redeemSessionId: started.redeemSessionId }),
        });
        expect(unverified.status).toBe(403);

        const wrongConnection = await fetch(
          `${baseUrl}/api/invitations/accept`,
          {
            method: "POST",
            headers: await googleHeaders({
              sub: "github|spoof",
              email,
              connection: "github",
            }),
            body: JSON.stringify({ redeemSessionId: started.redeemSessionId }),
          },
        );
        expect(wrongConnection.status).toBe(403);

        // Invitation must still be pending — none of the rejects accepted it.
        const invite = await pool.query<{ status: string }>(
          `SELECT status FROM invitations WHERE id = $1`,
          [created.invitation.id],
        );
        expect(invite.rows[0]?.status).toBe("pending");
        expect(await countUsersByAuth0Sub(GOOGLE_SUB)).toBe(0);
      });
    } finally {
      await deleteInvitation(created.invitation.id);
    }
  });

  test("rejects expired/revoked session and prevents replay", async () => {
    const email = uniqueEmail("accept.replay");
    const { userId: inviterId } = await ensureTestMembership({
      auth0Sub: TEST_AUTH_SUB_A,
      businessId: TEST_BUSINESS_A,
      role: "owner",
    });
    const created = await createInvitation({
      businessId: TEST_BUSINESS_A,
      invitedByUserId: inviterId,
      email,
      role: "member",
    });
    const started = await startInvitationRedemption(created.rawToken);
    const expiredInvite = await createInvitation({
      businessId: TEST_BUSINESS_A,
      invitedByUserId: inviterId,
      email: uniqueEmail("accept.expired.session"),
      role: "member",
    });
    const expiredStarted = await startInvitationRedemption(expiredInvite.rawToken);
    const revokedInvite = await createInvitation({
      businessId: TEST_BUSINESS_A,
      invitedByUserId: inviterId,
      email: uniqueEmail("accept.revoked.session"),
      role: "member",
    });
    const revokedStarted = await startInvitationRedemption(revokedInvite.rawToken);

    try {
      await pool.query(
        `UPDATE invitation_redeem_sessions
         SET expires_at = now() - interval '1 minute'
         WHERE token_hash = $1`,
        [hashInvitationToken(expiredStarted.redeemSessionId)],
      );
      await pool.query(
        `UPDATE invitation_redeem_sessions
         SET revoked_at = now()
         WHERE token_hash = $1`,
        [hashInvitationToken(revokedStarted.redeemSessionId)],
      );

      await withTestServer(createTestApp(), async (baseUrl) => {
        const expired = await fetch(`${baseUrl}/api/invitations/accept`, {
          method: "POST",
          headers: await googleHeaders({
            sub: GOOGLE_SUB,
            email: expiredInvite.invitation.email,
          }),
          body: JSON.stringify({
            redeemSessionId: expiredStarted.redeemSessionId,
          }),
        });
        expect(expired.status).toBe(410);

        const revoked = await fetch(`${baseUrl}/api/invitations/accept`, {
          method: "POST",
          headers: await googleHeaders({
            sub: GOOGLE_SUB,
            email: revokedInvite.invitation.email,
          }),
          body: JSON.stringify({
            redeemSessionId: revokedStarted.redeemSessionId,
          }),
        });
        expect(revoked.status).toBe(403);

        const first = await fetch(`${baseUrl}/api/invitations/accept`, {
          method: "POST",
          headers: await googleHeaders({ sub: GOOGLE_SUB, email }),
          body: JSON.stringify({ redeemSessionId: started.redeemSessionId }),
        });
        expect(first.status).toBe(200);

        const replay = await fetch(`${baseUrl}/api/invitations/accept`, {
          method: "POST",
          headers: await googleHeaders({ sub: GOOGLE_SUB, email }),
          body: JSON.stringify({ redeemSessionId: started.redeemSessionId }),
        });
        // Session consumed; already-accepted same sub → idempotent 200
        expect(replay.status).toBe(200);
        const replayBody = (await replay.json()) as { idempotent?: boolean };
        expect(replayBody.idempotent).toBe(true);
      });
    } finally {
      await pool.query(`DELETE FROM business_memberships WHERE user_id IN (
        SELECT id FROM users WHERE auth0_sub = $1
      )`, [GOOGLE_SUB]);
      await pool.query(`DELETE FROM users WHERE auth0_sub = $1`, [GOOGLE_SUB]);
      await deleteInvitation(created.invitation.id);
      await deleteInvitation(expiredInvite.invitation.id);
      await deleteInvitation(revokedInvite.invitation.id);
    }
  });

  test("concurrent acceptance: one winner, no duplicate membership", async () => {
    const email = uniqueEmail("accept.race");
    const { userId: inviterId } = await ensureTestMembership({
      auth0Sub: TEST_AUTH_SUB_A,
      businessId: TEST_BUSINESS_A,
      role: "owner",
    });
    const created = await createInvitation({
      businessId: TEST_BUSINESS_A,
      invitedByUserId: inviterId,
      email,
      role: "member",
    });
    const started = await startInvitationRedemption(created.rawToken);

    try {
      await withTestServer(createTestApp(), async (baseUrl) => {
        const headers = await googleHeaders({ sub: GOOGLE_SUB, email });
        const body = JSON.stringify({
          redeemSessionId: started.redeemSessionId,
        });
        const [a, b] = await Promise.all([
          fetch(`${baseUrl}/api/invitations/accept`, {
            method: "POST",
            headers,
            body,
          }),
          fetch(`${baseUrl}/api/invitations/accept`, {
            method: "POST",
            headers,
            body,
          }),
        ]);
        const statuses = [a.status, b.status].sort();
        // One success; the other is either idempotent 200 or consumed/conflict.
        expect(statuses[0]).toBe(200);
        expect([200, 409]).toContain(statuses[1]);

        expect(await countUsersByAuth0Sub(GOOGLE_SUB)).toBe(1);
        const users = await pool.query<{ id: string }>(
          `SELECT id FROM users WHERE auth0_sub = $1`,
          [GOOGLE_SUB],
        );
        expect(await membershipCount(users.rows[0]!.id, TEST_BUSINESS_A)).toBe(
          1,
        );
      });
    } finally {
      await pool.query(`DELETE FROM business_memberships WHERE user_id IN (
        SELECT id FROM users WHERE auth0_sub = $1
      )`, [GOOGLE_SUB]);
      await pool.query(`DELETE FROM users WHERE auth0_sub = $1`, [GOOGLE_SUB]);
      await deleteInvitation(created.invitation.id);
    }
  });

  test("rejects identity spoofing via body fields and different Google sub", async () => {
    const email = uniqueEmail("accept.spoof");
    const { userId: inviterId } = await ensureTestMembership({
      auth0Sub: TEST_AUTH_SUB_A,
      businessId: TEST_BUSINESS_A,
      role: "owner",
    });
    const created = await createInvitation({
      businessId: TEST_BUSINESS_A,
      invitedByUserId: inviterId,
      email,
      role: "member",
    });
    const started = await startInvitationRedemption(created.rawToken);

    try {
      await withTestServer(createTestApp(), async (baseUrl) => {
        // Body tries to spoof matching email while JWT has wrong email.
        const spoof = await fetch(`${baseUrl}/api/invitations/accept`, {
          method: "POST",
          headers: await googleHeaders({
            sub: GOOGLE_SUB,
            email: uniqueEmail("jwt-mismatch"),
          }),
          body: JSON.stringify({
            redeemSessionId: started.redeemSessionId,
            email,
            sub: GOOGLE_SUB,
            connection: "google-oauth2",
            email_verified: true,
            userId: "00000000-0000-4000-8000-000000000099",
          }),
        });
        expect(spoof.status).toBe(403);

        // Valid accept first
        const ok = await fetch(`${baseUrl}/api/invitations/accept`, {
          method: "POST",
          headers: await googleHeaders({ sub: GOOGLE_SUB, email }),
          body: JSON.stringify({ redeemSessionId: started.redeemSessionId }),
        });
        expect(ok.status).toBe(200);

        // Different Google identity cannot claim the already-accepted invite.
        const other = await fetch(`${baseUrl}/api/invitations/accept`, {
          method: "POST",
          headers: await googleHeaders({
            sub: GOOGLE_SUB_OTHER,
            email,
          }),
          body: JSON.stringify({ redeemSessionId: started.redeemSessionId }),
        });
        expect(other.status).toBe(409);
        expect(await countUsersByAuth0Sub(GOOGLE_SUB_OTHER)).toBe(0);
      });
    } finally {
      await pool.query(`DELETE FROM business_memberships WHERE user_id IN (
        SELECT id FROM users WHERE auth0_sub IN ($1, $2)
      )`, [GOOGLE_SUB, GOOGLE_SUB_OTHER]);
      await pool.query(`DELETE FROM users WHERE auth0_sub IN ($1, $2)`, [
        GOOGLE_SUB,
        GOOGLE_SUB_OTHER,
      ]);
      await deleteInvitation(created.invitation.id);
    }
  });

  test("requires Auth0 JWT and rejects missing redeemSessionId", async () => {
    await withTestServer(createTestApp(), async (baseUrl) => {
      const noAuth = await fetch(`${baseUrl}/api/invitations/accept`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ redeemSessionId: "x" }),
      });
      expect(noAuth.status).toBe(401);

      const headers = await googleHeaders({
        sub: GOOGLE_SUB,
        email: "someone@example.test",
      });
      const missing = await fetch(`${baseUrl}/api/invitations/accept`, {
        method: "POST",
        headers,
        body: JSON.stringify({}),
      });
      expect(missing.status).toBe(400);
    });
  });

  test("revoked membership blocks acceptance", async () => {
    const email = uniqueEmail("accept.revoked.mem");
    const { userId: inviterId } = await ensureTestMembership({
      auth0Sub: TEST_AUTH_SUB_A,
      businessId: TEST_BUSINESS_A,
      role: "owner",
    });
    await ensureTestUser({
      auth0Sub: GOOGLE_SUB,
      email,
      status: "active",
    });
    const { userId } = await ensureTestMembership({
      auth0Sub: GOOGLE_SUB,
      businessId: TEST_BUSINESS_A,
      role: "member",
      email,
      membershipStatus: "revoked",
    });
    const created = await createInvitation({
      businessId: TEST_BUSINESS_A,
      invitedByUserId: inviterId,
      email,
      role: "member",
    });
    const started = await startInvitationRedemption(created.rawToken);

    try {
      await withTestServer(createTestApp(), async (baseUrl) => {
        const response = await fetch(`${baseUrl}/api/invitations/accept`, {
          method: "POST",
          headers: await googleHeaders({ sub: GOOGLE_SUB, email }),
          body: JSON.stringify({ redeemSessionId: started.redeemSessionId }),
        });
        expect(response.status).toBe(403);
        const invite = await pool.query<{ status: string }>(
          `SELECT status FROM invitations WHERE id = $1`,
          [created.invitation.id],
        );
        expect(invite.rows[0]?.status).toBe("pending");
        const mem = await pool.query<{ status: string }>(
          `SELECT status FROM business_memberships WHERE user_id = $1 AND business_id = $2`,
          [userId, TEST_BUSINESS_A],
        );
        expect(mem.rows[0]?.status).toBe("revoked");
      });
    } finally {
      await pool.query(`DELETE FROM business_memberships WHERE user_id = $1`, [
        userId,
      ]);
      await pool.query(`DELETE FROM users WHERE auth0_sub = $1`, [GOOGLE_SUB]);
      await deleteInvitation(created.invitation.id);
    }
  });

  test("rejects accept when user already belongs to another company", async () => {
    const email = uniqueEmail("accept.other.company");
    const { userId: inviterB } = await ensureTestMembership({
      auth0Sub: TEST_AUTH_SUB_B,
      businessId: TEST_BUSINESS_B,
      role: "owner",
    });
    // User already a member of company A.
    await ensureTestMembership({
      auth0Sub: GOOGLE_SUB,
      businessId: TEST_BUSINESS_A,
      role: "member",
      email,
    });
    // Company B invites the same Auth0 user.
    const created = await createInvitation({
      businessId: TEST_BUSINESS_B,
      invitedByUserId: inviterB,
      email,
      role: "member",
    });
    const started = await startInvitationRedemption(created.rawToken);

    try {
      await withTestServer(createTestApp(), async (baseUrl) => {
        const response = await fetch(`${baseUrl}/api/invitations/accept`, {
          method: "POST",
          headers: await googleHeaders({ sub: GOOGLE_SUB, email }),
          body: JSON.stringify({ redeemSessionId: started.redeemSessionId }),
        });
        const body = await response.json();
        expect(response.status).toBe(409);
        expect(body.error).toMatch(/already belongs to another company/i);

        const memCount = await pool.query<{ n: string }>(
          `SELECT count(*)::text AS n
           FROM business_memberships bm
           JOIN users u ON u.id = bm.user_id
           WHERE u.auth0_sub = $1`,
          [GOOGLE_SUB],
        );
        expect(Number(memCount.rows[0]?.n ?? 0)).toBe(1);

        const invite = await pool.query<{ status: string }>(
          `SELECT status FROM invitations WHERE id = $1`,
          [created.invitation.id],
        );
        expect(invite.rows[0]?.status).toBe("pending");
      });
    } finally {
      await pool.query(`DELETE FROM business_memberships WHERE user_id IN (
        SELECT id FROM users WHERE auth0_sub = $1
      )`, [GOOGLE_SUB]);
      await pool.query(`DELETE FROM users WHERE auth0_sub = $1`, [GOOGLE_SUB]);
      await deleteInvitation(created.invitation.id);
    }
  });
});
