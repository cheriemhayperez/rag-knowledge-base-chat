import { randomBytes } from "node:crypto";
import { expect, test } from "../fixtures/test-fixtures.js";
import { pool } from "../../src/config/database.js";
import {
  InvitationError,
  createInvitation,
  findPendingInvitationByRawToken,
  getInvitationById,
  resendInvitation,
  revokeInvitation,
} from "../../src/services/invitations.js";
import {
  hashInvitationToken,
  normalizeInvitationEmail,
} from "../../src/utils/invitationToken.js";
import {
  assertTestDatabaseAllowed,
  getTestDatabaseUrl,
  TEST_BUSINESS_A,
} from "../helpers/db.js";
import { ensureTestMembership, TEST_AUTH_SUB_A } from "../helpers/auth.js";

function uniqueEmail(prefix: string): string {
  return `${prefix}.${randomBytes(6).toString("hex")}@Example.TEST`;
}

async function readStoredTokenHash(invitationId: string): Promise<string> {
  const result = await pool.query<{ token_hash: string }>(
    `SELECT token_hash FROM invitations WHERE id = $1`,
    [invitationId],
  );
  return result.rows[0]!.token_hash;
}

async function deleteInvitation(invitationId: string): Promise<void> {
  await pool.query(`DELETE FROM invitations WHERE id = $1`, [invitationId]);
}

test.describe("Invitation token & persistence service", () => {
  test.beforeAll(() => {
    assertTestDatabaseAllowed(getTestDatabaseUrl());
  });

  test("creates a valid pending invitation and stores only the token hash", async () => {
    const { userId } = await ensureTestMembership({
      auth0Sub: TEST_AUTH_SUB_A,
      businessId: TEST_BUSINESS_A,
      role: "owner",
    });
    const email = uniqueEmail("invite.create");
    const created = await createInvitation({
      businessId: TEST_BUSINESS_A,
      invitedByUserId: userId,
      email,
      role: "member",
    });

    try {
      expect(created.invitation.status).toBe("pending");
      expect(created.invitation.role).toBe("member");
      expect(created.invitation.businessId).toBe(TEST_BUSINESS_A);
      expect(created.invitation.email).toBe(email.trim());
      expect(created.invitation.emailNormalized).toBe(
        normalizeInvitationEmail(email),
      );
      expect(created.rawToken.length).toBeGreaterThan(40);
      expect(created.invitation.expiresAt.getTime()).toBeGreaterThan(Date.now());

      const storedHash = await readStoredTokenHash(created.invitation.id);
      expect(storedHash).toBe(hashInvitationToken(created.rawToken));
      expect(storedHash).not.toBe(created.rawToken);
      expect(JSON.stringify(created.invitation)).not.toContain(created.rawToken);
      expect(JSON.stringify(created.invitation)).not.toContain(storedHash);

      const lookedUp = await findPendingInvitationByRawToken(created.rawToken);
      expect(lookedUp.id).toBe(created.invitation.id);
      expect(JSON.stringify(lookedUp)).not.toContain(created.rawToken);
      expect(JSON.stringify(lookedUp)).not.toContain(storedHash);
    } finally {
      await deleteInvitation(created.invitation.id);
    }
  });

  test("accepts admin and member roles only; rejects owner", async () => {
    const { userId } = await ensureTestMembership({
      auth0Sub: TEST_AUTH_SUB_A,
      businessId: TEST_BUSINESS_A,
      role: "owner",
    });
    const adminEmail = uniqueEmail("invite.admin");
    const memberEmail = uniqueEmail("invite.member");
    const admin = await createInvitation({
      businessId: TEST_BUSINESS_A,
      invitedByUserId: userId,
      email: adminEmail,
      role: "admin",
    });
    const member = await createInvitation({
      businessId: TEST_BUSINESS_A,
      invitedByUserId: userId,
      email: memberEmail,
      role: "member",
    });

    try {
      expect(admin.invitation.role).toBe("admin");
      expect(member.invitation.role).toBe("member");

      await expect(
        createInvitation({
          businessId: TEST_BUSINESS_A,
          invitedByUserId: userId,
          email: uniqueEmail("invite.owner"),
          role: "owner",
        }),
      ).rejects.toMatchObject({
        name: "InvitationError",
        statusCode: 400,
        message: expect.stringMatching(/cannot grant owner/i),
      });

      await expect(
        createInvitation({
          businessId: TEST_BUSINESS_A,
          invitedByUserId: userId,
          email: uniqueEmail("invite.badrole"),
          role: "viewer",
        }),
      ).rejects.toMatchObject({
        name: "InvitationError",
        statusCode: 400,
      });
    } finally {
      await deleteInvitation(admin.invitation.id);
      await deleteInvitation(member.invitation.id);
    }
  });

  test("normalizes invitation email with trim and lowercase", async () => {
    const { userId } = await ensureTestMembership({
      auth0Sub: TEST_AUTH_SUB_A,
      businessId: TEST_BUSINESS_A,
      role: "owner",
    });
    const raw = `  ${uniqueEmail("Invite.Norm")}  `;
    const created = await createInvitation({
      businessId: TEST_BUSINESS_A,
      invitedByUserId: userId,
      email: raw,
      role: "member",
    });

    try {
      expect(created.invitation.email).toBe(raw.trim());
      expect(created.invitation.emailNormalized).toBe(
        raw.trim().toLowerCase(),
      );
      expect(created.invitation.emailNormalized).toBe(
        normalizeInvitationEmail(raw),
      );
    } finally {
      await deleteInvitation(created.invitation.id);
    }
  });

  test("rejects invalid tokens and expired/revoked/accepted invitations on lookup", async () => {
    const { userId } = await ensureTestMembership({
      auth0Sub: TEST_AUTH_SUB_A,
      businessId: TEST_BUSINESS_A,
      role: "owner",
    });
    const created = await createInvitation({
      businessId: TEST_BUSINESS_A,
      invitedByUserId: userId,
      email: uniqueEmail("invite.lookup"),
      role: "admin",
    });

    try {
      await expect(
        findPendingInvitationByRawToken("not-a-valid-invitation-token"),
      ).rejects.toMatchObject({
        name: "InvitationError",
        statusCode: 404,
      });

      await pool.query(
        `UPDATE invitations
         SET expires_at = now() - interval '1 minute', updated_at = now()
         WHERE id = $1`,
        [created.invitation.id],
      );
      await expect(
        findPendingInvitationByRawToken(created.rawToken),
      ).rejects.toMatchObject({
        name: "InvitationError",
        statusCode: 410,
        message: expect.stringMatching(/expired/i),
      });

      await pool.query(
        `UPDATE invitations
         SET status = 'pending',
             expires_at = now() + interval '1 day',
             updated_at = now()
         WHERE id = $1`,
        [created.invitation.id],
      );
      const revoked = await revokeInvitation(created.invitation.id);
      expect(revoked.status).toBe("revoked");
      await expect(
        findPendingInvitationByRawToken(created.rawToken),
      ).rejects.toMatchObject({
        name: "InvitationError",
        statusCode: 403,
        message: expect.stringMatching(/revoked/i),
      });

      await pool.query(
        `UPDATE invitations
         SET status = 'accepted',
             accepted_at = now(),
             accepted_auth0_sub = $2,
             updated_at = now()
         WHERE id = $1`,
        [created.invitation.id, "google-oauth2|accepted-test"],
      );
      await expect(
        findPendingInvitationByRawToken(created.rawToken),
      ).rejects.toMatchObject({
        name: "InvitationError",
        statusCode: 409,
        message: expect.stringMatching(/accepted/i),
      });
    } finally {
      await deleteInvitation(created.invitation.id);
    }
  });

  test("resend rotates token; old token no longer resolves", async () => {
    const { userId } = await ensureTestMembership({
      auth0Sub: TEST_AUTH_SUB_A,
      businessId: TEST_BUSINESS_A,
      role: "owner",
    });
    const created = await createInvitation({
      businessId: TEST_BUSINESS_A,
      invitedByUserId: userId,
      email: uniqueEmail("invite.resend"),
      role: "member",
    });
    const oldToken = created.rawToken;
    const oldHash = await readStoredTokenHash(created.invitation.id);

    try {
      expect(created.invitation.emailLastSentAt).toBeTruthy();
      expect(created.invitation.lastEmailError).toBeNull();
      expect(created.invitation.status).toBe("pending");
      const resent = await resendInvitation(created.invitation.id);
      expect(resent.rawToken).not.toBe(oldToken);
      expect(resent.invitation.id).toBe(created.invitation.id);
      expect(resent.invitation.status).toBe("pending");
      // Successful resend updates send timestamp; never marks accepted.
      expect(resent.invitation.emailLastSentAt).toBeTruthy();
      expect(resent.invitation.lastEmailError).toBeNull();
      expect(resent.invitation.status).toBe("pending");

      const newHash = await readStoredTokenHash(created.invitation.id);
      expect(newHash).toBe(hashInvitationToken(resent.rawToken));
      expect(newHash).not.toBe(oldHash);

      await expect(
        findPendingInvitationByRawToken(oldToken),
      ).rejects.toMatchObject({
        name: "InvitationError",
        statusCode: 404,
      });

      const lookedUp = await findPendingInvitationByRawToken(resent.rawToken);
      expect(lookedUp.id).toBe(created.invitation.id);
    } finally {
      await deleteInvitation(created.invitation.id);
    }
  });

  test("revoked and accepted invitations cannot be resent", async () => {
    const { userId } = await ensureTestMembership({
      auth0Sub: TEST_AUTH_SUB_A,
      businessId: TEST_BUSINESS_A,
      role: "owner",
    });
    const revokedInvite = await createInvitation({
      businessId: TEST_BUSINESS_A,
      invitedByUserId: userId,
      email: uniqueEmail("invite.no-resend-revoked"),
      role: "member",
    });
    const acceptedInvite = await createInvitation({
      businessId: TEST_BUSINESS_A,
      invitedByUserId: userId,
      email: uniqueEmail("invite.no-resend-accepted"),
      role: "admin",
    });

    try {
      await revokeInvitation(revokedInvite.invitation.id);
      await expect(
        resendInvitation(revokedInvite.invitation.id),
      ).rejects.toMatchObject({
        name: "InvitationError",
        statusCode: 409,
        message: expect.stringMatching(/revoked/i),
      });

      await pool.query(
        `UPDATE invitations
         SET status = 'accepted', accepted_at = now(), updated_at = now()
         WHERE id = $1`,
        [acceptedInvite.invitation.id],
      );
      await expect(
        resendInvitation(acceptedInvite.invitation.id),
      ).rejects.toMatchObject({
        name: "InvitationError",
        statusCode: 409,
        message: expect.stringMatching(/accepted/i),
      });
      await expect(
        revokeInvitation(acceptedInvite.invitation.id),
      ).rejects.toMatchObject({
        name: "InvitationError",
        statusCode: 409,
        message: expect.stringMatching(/accepted/i),
      });
    } finally {
      await deleteInvitation(revokedInvite.invitation.id);
      await deleteInvitation(acceptedInvite.invitation.id);
    }
  });

  test("duplicate pending invitation for same business/email returns 409", async () => {
    const { userId } = await ensureTestMembership({
      auth0Sub: TEST_AUTH_SUB_A,
      businessId: TEST_BUSINESS_A,
      role: "owner",
    });
    const email = uniqueEmail("invite.dup");
    const first = await createInvitation({
      businessId: TEST_BUSINESS_A,
      invitedByUserId: userId,
      email,
      role: "member",
    });

    try {
      await expect(
        createInvitation({
          businessId: TEST_BUSINESS_A,
          invitedByUserId: userId,
          email: email.toUpperCase(),
          role: "admin",
        }),
      ).rejects.toMatchObject({
        name: "InvitationError",
        statusCode: 409,
        message: expect.stringMatching(/already exists/i),
      });
    } finally {
      await deleteInvitation(first.invitation.id);
    }
  });

  test("successful email delivery sets email_last_sent_at and never marks accepted", async () => {
    const { userId } = await ensureTestMembership({
      auth0Sub: TEST_AUTH_SUB_A,
      businessId: TEST_BUSINESS_A,
      role: "owner",
    });
    const created = await createInvitation({
      businessId: TEST_BUSINESS_A,
      invitedByUserId: userId,
      email: uniqueEmail("invite.resend-with-email"),
      role: "member",
    });

    try {
      expect(created.invitation.emailLastSentAt).toBeTruthy();
      expect(created.invitation.lastEmailError).toBeNull();
      expect(created.invitation.status).toBe("pending");
      const resent = await resendInvitation(created.invitation.id);
      expect(resent.invitation.emailLastSentAt).toBeTruthy();
      expect(resent.invitation.lastEmailError).toBeNull();
      expect(resent.invitation.status).toBe("pending");
      expect(resent.invitation.acceptedAt).toBeNull();

      const row = await pool.query<{
        email_last_sent_at: Date | null;
        last_email_error: string | null;
        status: string;
      }>(
        `SELECT email_last_sent_at, last_email_error, status
         FROM invitations WHERE id = $1`,
        [created.invitation.id],
      );
      expect(row.rows[0]?.email_last_sent_at).toBeTruthy();
      expect(row.rows[0]?.last_email_error).toBeNull();
      expect(row.rows[0]?.status).toBe("pending");
    } finally {
      await deleteInvitation(created.invitation.id);
    }
  });

  test("repeated revoke of a pending invitation is idempotent after first revoke", async () => {
    const { userId } = await ensureTestMembership({
      auth0Sub: TEST_AUTH_SUB_A,
      businessId: TEST_BUSINESS_A,
      role: "owner",
    });
    const created = await createInvitation({
      businessId: TEST_BUSINESS_A,
      invitedByUserId: userId,
      email: uniqueEmail("invite.revoke-idem"),
      role: "member",
    });

    try {
      const first = await revokeInvitation(created.invitation.id);
      expect(first.status).toBe("revoked");
      const second = await revokeInvitation(created.invitation.id);
      expect(second.status).toBe("revoked");
      expect(second.id).toBe(created.invitation.id);
      expect(InvitationError).toBeTruthy();
      expect(await getInvitationById(created.invitation.id)).toMatchObject({
        status: "revoked",
      });
    } finally {
      await deleteInvitation(created.invitation.id);
    }
  });

  test("service paths never log raw tokens or token hashes", async () => {
    const { userId } = await ensureTestMembership({
      auth0Sub: TEST_AUTH_SUB_A,
      businessId: TEST_BUSINESS_A,
      role: "owner",
    });
    const chunks: string[] = [];
    const capture = (...args: unknown[]) => {
      chunks.push(args.map((value) => String(value)).join(" "));
    };
    const original = {
      log: console.log,
      info: console.info,
      warn: console.warn,
      error: console.error,
      debug: console.debug,
    };
    console.log = capture;
    console.info = capture;
    console.warn = capture;
    console.error = capture;
    console.debug = capture;

    let rawToken = "";
    let tokenHash = "";
    let invitationId = "";

    try {
      const created = await createInvitation({
        businessId: TEST_BUSINESS_A,
        invitedByUserId: userId,
        email: uniqueEmail("invite.nolog"),
        role: "member",
      });
      invitationId = created.invitation.id;
      rawToken = created.rawToken;
      tokenHash = await readStoredTokenHash(invitationId);

      const resent = await resendInvitation(invitationId);
      rawToken = resent.rawToken;
      tokenHash = await readStoredTokenHash(invitationId);
      await findPendingInvitationByRawToken(rawToken);
      await revokeInvitation(invitationId);

      const joined = chunks.join("\n");
      expect(joined).not.toContain(rawToken);
      expect(joined).not.toContain(tokenHash);
      expect(joined).not.toContain(hashInvitationToken(rawToken));
    } finally {
      console.log = original.log;
      console.info = original.info;
      console.warn = original.warn;
      console.error = original.error;
      console.debug = original.debug;
      if (invitationId) {
        await deleteInvitation(invitationId);
      }
    }
  });
});
