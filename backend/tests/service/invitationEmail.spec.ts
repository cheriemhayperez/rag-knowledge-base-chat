import { randomBytes } from "node:crypto";
import { expect, test } from "../fixtures/test-fixtures.js";
import { pool } from "../../src/config/database.js";
import {
  createInvitation,
  getInvitationById,
  resendInvitation,
} from "../../src/services/invitations.js";
import {
  buildInvitationRedeemUrl,
  invitationEmailIdempotencyKey,
  isResendOnboardingFromAddress,
  RESEND_ONBOARDING_FROM,
  resolveResendFromEmail,
  sendInvitationEmail,
  setInvitationEmailClientForTests,
} from "../../src/services/invitationEmail.js";
import { hashInvitationToken } from "../../src/utils/invitationToken.js";
import {
  assertTestDatabaseAllowed,
  getTestDatabaseUrl,
  TEST_BUSINESS_A,
} from "../helpers/db.js";
import { ensureTestMembership, TEST_AUTH_SUB_A } from "../helpers/auth.js";
import { invitationEmailMock } from "../helpers/invitation-email-mock.js";

function uniqueEmail(prefix: string): string {
  return `${prefix}.${randomBytes(6).toString("hex")}@example.test`;
}

async function deleteInvitation(invitationId: string): Promise<void> {
  await pool.query(`DELETE FROM invitations WHERE id = $1`, [invitationId]);
}

test.describe("Invitation email (Resend)", () => {
  test.beforeAll(() => {
    assertTestDatabaseAllowed(getTestDatabaseUrl());
  });

  test("successful create send updates email_last_sent_at and includes redeem URL", async () => {
    const { userId } = await ensureTestMembership({
      auth0Sub: TEST_AUTH_SUB_A,
      businessId: TEST_BUSINESS_A,
      role: "owner",
    });
    invitationEmailMock.reset();
    invitationEmailMock.install();

    const email = uniqueEmail("email.ok");
    const created = await createInvitation({
      businessId: TEST_BUSINESS_A,
      invitedByUserId: userId,
      email,
      role: "member",
    });

    try {
      expect(created.invitation.status).toBe("pending");
      expect(created.invitation.emailLastSentAt).toBeTruthy();
      expect(created.invitation.lastEmailError).toBeNull();
      expect(invitationEmailMock.calls).toHaveLength(1);

      const call = invitationEmailMock.calls[0]!;
      expect(call.payload.to).toBe(email);
      expect(call.payload.html).toContain("/invite/redeem?token=");
      expect(call.payload.text).toContain(created.rawToken);
      expect(JSON.stringify(created.invitation)).not.toContain(created.rawToken);
      expect(call.idempotencyKey).toBe(
        invitationEmailIdempotencyKey(
          created.invitation.id,
          hashInvitationToken(created.rawToken),
        ),
      );
      expect(call.idempotencyKey).not.toContain(created.rawToken);
    } finally {
      await deleteInvitation(created.invitation.id);
    }
  });

  test("provider failure preserves email_last_sent_at and sets last_email_error", async () => {
    const { userId } = await ensureTestMembership({
      auth0Sub: TEST_AUTH_SUB_A,
      businessId: TEST_BUSINESS_A,
      role: "owner",
    });
    invitationEmailMock.reset();
    invitationEmailMock.install();

    const created = await createInvitation({
      businessId: TEST_BUSINESS_A,
      invitedByUserId: userId,
      email: uniqueEmail("email.then.fail"),
      role: "admin",
    });

    try {
      expect(created.invitation.emailLastSentAt).toBeTruthy();
      const priorSentAt = created.invitation.emailLastSentAt!.getTime();

      invitationEmailMock.failNext = true;
      invitationEmailMock.failMessage = "Resend 500 upstream";

      const afterFail = await sendInvitationEmail({
        invitation: created.invitation,
        rawToken: created.rawToken,
      });

      expect(afterFail.status).toBe("pending");
      expect(afterFail.emailLastSentAt?.getTime()).toBe(priorSentAt);
      expect(afterFail.lastEmailError).toMatch(/Resend 500 upstream/i);
      expect(afterFail.acceptedAt).toBeNull();
    } finally {
      await deleteInvitation(created.invitation.id);
    }
  });

  test("resend sends a new email with a new idempotency key", async () => {
    const { userId } = await ensureTestMembership({
      auth0Sub: TEST_AUTH_SUB_A,
      businessId: TEST_BUSINESS_A,
      role: "owner",
    });
    invitationEmailMock.reset();
    invitationEmailMock.install();

    const created = await createInvitation({
      businessId: TEST_BUSINESS_A,
      invitedByUserId: userId,
      email: uniqueEmail("email.resend"),
      role: "member",
    });

    try {
      expect(invitationEmailMock.calls).toHaveLength(1);
      const firstKey = invitationEmailMock.calls[0]!.idempotencyKey;

      const resent = await resendInvitation(created.invitation.id);
      expect(invitationEmailMock.calls).toHaveLength(2);
      const secondKey = invitationEmailMock.calls[1]!.idempotencyKey;
      expect(secondKey).not.toBe(firstKey);
      expect(secondKey).toBe(
        invitationEmailIdempotencyKey(
          created.invitation.id,
          hashInvitationToken(resent.rawToken),
        ),
      );
      expect(resent.invitation.emailLastSentAt).toBeTruthy();
      expect(resent.invitation.lastEmailError).toBeNull();
      expect(resent.invitation.status).toBe("pending");
      expect(invitationEmailMock.calls[1]!.payload.text).toContain(
        resent.rawToken,
      );
      expect(invitationEmailMock.calls[1]!.payload.text).not.toContain(
        created.rawToken,
      );
    } finally {
      await deleteInvitation(created.invitation.id);
    }
  });

  test("duplicate submission reuses idempotency key and does not double-send state", async () => {
    const { userId } = await ensureTestMembership({
      auth0Sub: TEST_AUTH_SUB_A,
      businessId: TEST_BUSINESS_A,
      role: "owner",
    });
    invitationEmailMock.reset();
    invitationEmailMock.install();

    const created = await createInvitation({
      businessId: TEST_BUSINESS_A,
      invitedByUserId: userId,
      email: uniqueEmail("email.dup"),
      role: "member",
    });

    try {
      expect(invitationEmailMock.calls).toHaveLength(1);
      const firstId = invitationEmailMock.idempotentIds.get(
        invitationEmailMock.calls[0]!.idempotencyKey,
      );

      const again = await sendInvitationEmail({
        invitation: created.invitation,
        rawToken: created.rawToken,
      });

      expect(invitationEmailMock.calls).toHaveLength(2);
      expect(invitationEmailMock.calls[1]!.idempotencyKey).toBe(
        invitationEmailMock.calls[0]!.idempotencyKey,
      );
      // Mock returns the same provider id for the same idempotency key.
      expect(
        invitationEmailMock.idempotentIds.get(
          invitationEmailMock.calls[1]!.idempotencyKey,
        ),
      ).toBe(firstId);
      expect(again.emailLastSentAt).toBeTruthy();
      expect(again.lastEmailError).toBeNull();
      expect(again.status).toBe("pending");
    } finally {
      await deleteInvitation(created.invitation.id);
    }
  });

  test("missing configuration records last_email_error without accepting", async () => {
    const { userId } = await ensureTestMembership({
      auth0Sub: TEST_AUTH_SUB_A,
      businessId: TEST_BUSINESS_A,
      role: "owner",
    });

    const previousKey = process.env.RESEND_API_KEY;
    const previousFrom = process.env.RESEND_FROM_EMAIL;
    const previousApp = process.env.APP_BASE_URL;
    delete process.env.RESEND_API_KEY;
    delete process.env.RESEND_FROM_EMAIL;
    delete process.env.APP_BASE_URL;
    invitationEmailMock.reset();
    invitationEmailMock.install();

    try {
      const created = await createInvitation({
        businessId: TEST_BUSINESS_A,
        invitedByUserId: userId,
        email: uniqueEmail("email.noconfig"),
        role: "member",
      });

      try {
        expect(created.invitation.status).toBe("pending");
        expect(created.invitation.emailLastSentAt).toBeNull();
        expect(created.invitation.lastEmailError).toMatch(
          /RESEND_API_KEY is not configured/i,
        );
        expect(invitationEmailMock.calls).toHaveLength(0);

        const reloaded = await getInvitationById(created.invitation.id);
        expect(reloaded?.status).toBe("pending");
        expect(reloaded?.acceptedAt).toBeNull();
      } finally {
        await deleteInvitation(created.invitation.id);
      }
    } finally {
      if (previousKey !== undefined) {
        process.env.RESEND_API_KEY = previousKey;
      }
      if (previousFrom !== undefined) {
        process.env.RESEND_FROM_EMAIL = previousFrom;
      }
      if (previousApp !== undefined) {
        process.env.APP_BASE_URL = previousApp;
      }
      invitationEmailMock.reset();
      invitationEmailMock.install();
    }
  });

  test("buildInvitationRedeemUrl keeps token only in the query string", () => {
    const token = `tok_${"x".repeat(40)}`;
    const url = buildInvitationRedeemUrl("http://localhost:3000/", token);
    expect(url).toBe(
      `http://localhost:3000/invite/redeem?token=${encodeURIComponent(token)}`,
    );
  });

  test("development allows onboarding From and falls back when unset", () => {
    expect(isResendOnboardingFromAddress(RESEND_ONBOARDING_FROM)).toBe(true);
    expect(
      resolveResendFromEmail({
        env: "development",
        fromEmail: "",
        inviteFromEmail: "",
      }),
    ).toBe(RESEND_ONBOARDING_FROM);
    expect(
      resolveResendFromEmail({
        env: "development",
        fromEmail: "KnowledgeBaseChat <onboarding@resend.dev>",
        inviteFromEmail: "",
      }),
    ).toBe("KnowledgeBaseChat <onboarding@resend.dev>");
    expect(
      resolveResendFromEmail({
        env: "development",
        fromEmail: "Dev <invites@example.com>",
        inviteFromEmail: "",
      }),
    ).toBe("Dev <invites@example.com>");
  });

  test("production requires a non-onboarding From address", () => {
    expect(() =>
      resolveResendFromEmail({
        env: "production",
        fromEmail: "",
        inviteFromEmail: "",
      }),
    ).toThrow(/RESEND_FROM_EMAIL is required in production/i);

    expect(() =>
      resolveResendFromEmail({
        env: "production",
        fromEmail: RESEND_ONBOARDING_FROM,
        inviteFromEmail: "",
      }),
    ).toThrow(/must not use onboarding@resend\.dev/i);

    expect(
      resolveResendFromEmail({
        env: "production",
        fromEmail: "KnowledgeBaseChat <invites@example.com>",
        inviteFromEmail: "",
      }),
    ).toBe("KnowledgeBaseChat <invites@example.com>");
  });

  test("dev send uses configurable RESEND_FROM_EMAIL including onboarding", async () => {
    const { userId } = await ensureTestMembership({
      auth0Sub: TEST_AUTH_SUB_A,
      businessId: TEST_BUSINESS_A,
      role: "owner",
    });
    const previousFrom = process.env.RESEND_FROM_EMAIL;
    process.env.RESEND_FROM_EMAIL = RESEND_ONBOARDING_FROM;
    invitationEmailMock.reset();
    invitationEmailMock.install();

    try {
      const created = await createInvitation({
        businessId: TEST_BUSINESS_A,
        invitedByUserId: userId,
        email: uniqueEmail("email.onboarding.from"),
        role: "member",
      });
      try {
        expect(invitationEmailMock.calls).toHaveLength(1);
        expect(invitationEmailMock.calls[0]!.payload.from).toBe(
          RESEND_ONBOARDING_FROM,
        );
        expect(created.invitation.status).toBe("pending");
      } finally {
        await deleteInvitation(created.invitation.id);
      }
    } finally {
      if (previousFrom !== undefined) {
        process.env.RESEND_FROM_EMAIL = previousFrom;
      } else {
        delete process.env.RESEND_FROM_EMAIL;
      }
      invitationEmailMock.reset();
      invitationEmailMock.install();
    }
  });
});
