import { randomBytes } from "node:crypto";
import { expect, test } from "../fixtures/test-fixtures.js";
import { pool } from "../../src/config/database.js";
import { createInvitation, revokeInvitation } from "../../src/services/invitations.js";
import {
  setRedeemSessionLockHooksForTests,
  startInvitationRedemption,
  validateInvitationRedemptionSession,
} from "../../src/services/invitationRedeemSessions.js";
import { InvitationError } from "../../src/services/invitations.js";
import {
  hashInvitationToken,
  REDEEM_SESSION_TTL_MS,
} from "../../src/utils/invitationToken.js";
import {
  assertTestDatabaseAllowed,
  getTestDatabaseUrl,
  TEST_BUSINESS_A,
} from "../helpers/db.js";
import { ensureTestMembership, TEST_AUTH_SUB_A } from "../helpers/auth.js";
import { ensureInvitationRedeemSessionsSchema } from "../helpers/auth-schema.js";

function uniqueEmail(prefix: string): string {
  return `${prefix}.${randomBytes(6).toString("hex")}@example.test`;
}

async function deleteInvitation(invitationId: string): Promise<void> {
  await pool.query(`DELETE FROM invitations WHERE id = $1`, [invitationId]);
}

async function readSessionRowByHash(tokenHash: string): Promise<{
  id: string;
  invitation_id: string;
  token_hash: string;
  expires_at: Date;
  consumed_at: Date | null;
  revoked_at: Date | null;
} | null> {
  const result = await pool.query<{
    id: string;
    invitation_id: string;
    token_hash: string;
    expires_at: Date;
    consumed_at: Date | null;
    revoked_at: Date | null;
  }>(
    `SELECT id, invitation_id, token_hash, expires_at, consumed_at, revoked_at
     FROM invitation_redeem_sessions
     WHERE token_hash = $1`,
    [tokenHash],
  );
  return result.rows[0] ?? null;
}

async function withAllowedClient<T>(
  run: (client: import("pg").PoolClient) => Promise<T>,
): Promise<T> {
  const client = await pool.connect();
  try {
    return await run(client);
  } finally {
    client.release();
  }
}

function isPostgresDeadlock(error: unknown): boolean {
  if (!error || typeof error !== "object") {
    return false;
  }
  const code = (error as { code?: string }).code;
  if (code === "40P01") {
    return true;
  }
  const message = error instanceof Error ? error.message : String(error);
  return /deadlock detected/i.test(message);
}

async function countActiveSessions(invitationId: string): Promise<number> {
  const active = await pool.query<{ n: string }>(
    `SELECT count(*)::text AS n
     FROM invitation_redeem_sessions
     WHERE invitation_id = $1
       AND consumed_at IS NULL
       AND revoked_at IS NULL
       AND expires_at > now()`,
    [invitationId],
  );
  return Number(active.rows[0]?.n ?? 0);
}

async function countConsumedSessions(invitationId: string): Promise<number> {
  const consumed = await pool.query<{ n: string }>(
    `SELECT count(*)::text AS n
     FROM invitation_redeem_sessions
     WHERE invitation_id = $1
       AND consumed_at IS NOT NULL`,
    [invitationId],
  );
  return Number(consumed.rows[0]?.n ?? 0);
}

function createGate() {
  let release!: () => void;
  const promise = new Promise<void>((resolve) => {
    release = resolve;
  });
  return {
    wait: () => promise,
    release: () => release(),
  };
}

test.describe("Invitation redemption sessions", () => {
  test.beforeAll(async () => {
    assertTestDatabaseAllowed(getTestDatabaseUrl());
    await withAllowedClient(async (client) => {
      await ensureInvitationRedeemSessionsSchema(client);
    });
  });

  test("valid invitation creates a redemption session with hash-only storage", async () => {
    const { userId } = await ensureTestMembership({
      auth0Sub: TEST_AUTH_SUB_A,
      businessId: TEST_BUSINESS_A,
      role: "owner",
    });
    const created = await createInvitation({
      businessId: TEST_BUSINESS_A,
      invitedByUserId: userId,
      email: uniqueEmail("redeem.valid"),
      role: "member",
    });

    try {
      const started = await startInvitationRedemption(created.rawToken);
      expect(started.redeemSessionId.length).toBeGreaterThan(40);
      expect(started.invitation.id).toBe(created.invitation.id);
      expect(started.invitation.role).toBe("member");
      expect(started.expiresAt.getTime()).toBeGreaterThan(Date.now());
      expect(started.expiresAt.getTime()).toBeLessThanOrEqual(
        Date.now() + REDEEM_SESSION_TTL_MS + 5_000,
      );

      const sessionHash = hashInvitationToken(started.redeemSessionId);
      const row = await readSessionRowByHash(sessionHash);
      expect(row).toBeTruthy();
      expect(row!.token_hash).toBe(sessionHash);
      expect(row!.token_hash).not.toBe(started.redeemSessionId);
      expect(row!.invitation_id).toBe(created.invitation.id);
      expect(row!.consumed_at).toBeNull();
      expect(row!.revoked_at).toBeNull();

      // Raw invitation token and raw session id are never stored as columns.
      const leak = await pool.query(
        `SELECT 1 AS hit
         FROM invitation_redeem_sessions
         WHERE token_hash = $1
            OR token_hash = $2
            OR id::text = $1
            OR id::text = $2`,
        [created.rawToken, started.redeemSessionId],
      );
      expect(leak.rowCount).toBe(0);

      const validated = await validateInvitationRedemptionSession(
        started.redeemSessionId,
      );
      expect(validated.invitationId).toBe(created.invitation.id);
      expect(JSON.stringify(validated)).not.toContain(created.rawToken);
      expect(JSON.stringify(validated)).not.toContain(started.redeemSessionId);
      expect(JSON.stringify(validated)).not.toContain(sessionHash);
    } finally {
      await deleteInvitation(created.invitation.id);
    }
  });

  test("invalid invitation token is rejected", async () => {
    await expect(
      startInvitationRedemption("not-a-real-invitation-token"),
    ).rejects.toMatchObject({
      name: "InvitationError",
      statusCode: 404,
    });
  });

  test("expired invitation is rejected and marked expired", async () => {
    const { userId } = await ensureTestMembership({
      auth0Sub: TEST_AUTH_SUB_A,
      businessId: TEST_BUSINESS_A,
      role: "owner",
    });
    const created = await createInvitation({
      businessId: TEST_BUSINESS_A,
      invitedByUserId: userId,
      email: uniqueEmail("redeem.expired-invite"),
      role: "admin",
    });

    try {
      await pool.query(
        `UPDATE invitations
         SET expires_at = now() - interval '1 minute', updated_at = now()
         WHERE id = $1`,
        [created.invitation.id],
      );
      await expect(
        startInvitationRedemption(created.rawToken),
      ).rejects.toMatchObject({
        name: "InvitationError",
        statusCode: 410,
      });
      const status = await pool.query<{ status: string }>(
        `SELECT status FROM invitations WHERE id = $1`,
        [created.invitation.id],
      );
      expect(status.rows[0]?.status).toBe("expired");
    } finally {
      await deleteInvitation(created.invitation.id);
    }
  });

  test("revoked and accepted invitations are rejected", async () => {
    const { userId } = await ensureTestMembership({
      auth0Sub: TEST_AUTH_SUB_A,
      businessId: TEST_BUSINESS_A,
      role: "owner",
    });
    const revoked = await createInvitation({
      businessId: TEST_BUSINESS_A,
      invitedByUserId: userId,
      email: uniqueEmail("redeem.revoked-invite"),
      role: "member",
    });
    const accepted = await createInvitation({
      businessId: TEST_BUSINESS_A,
      invitedByUserId: userId,
      email: uniqueEmail("redeem.accepted-invite"),
      role: "admin",
    });

    try {
      await revokeInvitation(revoked.invitation.id);
      await expect(
        startInvitationRedemption(revoked.rawToken),
      ).rejects.toMatchObject({
        name: "InvitationError",
        statusCode: 403,
      });

      await pool.query(
        `UPDATE invitations
         SET status = 'accepted', accepted_at = now(), updated_at = now()
         WHERE id = $1`,
        [accepted.invitation.id],
      );
      await expect(
        startInvitationRedemption(accepted.rawToken),
      ).rejects.toMatchObject({
        name: "InvitationError",
        statusCode: 409,
      });
    } finally {
      await deleteInvitation(revoked.invitation.id);
      await deleteInvitation(accepted.invitation.id);
    }
  });

  test("expired, consumed, and revoked sessions are rejected", async () => {
    const { userId } = await ensureTestMembership({
      auth0Sub: TEST_AUTH_SUB_A,
      businessId: TEST_BUSINESS_A,
      role: "owner",
    });
    const created = await createInvitation({
      businessId: TEST_BUSINESS_A,
      invitedByUserId: userId,
      email: uniqueEmail("redeem.session-states"),
      role: "member",
    });

    try {
      const started = await startInvitationRedemption(created.rawToken);
      const sessionHash = hashInvitationToken(started.redeemSessionId);

      await pool.query(
        `UPDATE invitation_redeem_sessions
         SET expires_at = now() - interval '1 minute'
         WHERE token_hash = $1`,
        [sessionHash],
      );
      await expect(
        validateInvitationRedemptionSession(started.redeemSessionId),
      ).rejects.toMatchObject({
        name: "InvitationError",
        statusCode: 410,
        message: expect.stringMatching(/session has expired/i),
      });

      // Fresh session then mark consumed.
      const fresh = await startInvitationRedemption(created.rawToken);
      const freshHash = hashInvitationToken(fresh.redeemSessionId);
      await pool.query(
        `UPDATE invitation_redeem_sessions
         SET consumed_at = now()
         WHERE token_hash = $1`,
        [freshHash],
      );
      await expect(
        validateInvitationRedemptionSession(fresh.redeemSessionId),
      ).rejects.toMatchObject({
        name: "InvitationError",
        statusCode: 409,
        message: expect.stringMatching(/consumed/i),
      });

      // Fresh session then mark revoked.
      const again = await startInvitationRedemption(created.rawToken);
      const againHash = hashInvitationToken(again.redeemSessionId);
      await pool.query(
        `UPDATE invitation_redeem_sessions
         SET revoked_at = now()
         WHERE token_hash = $1`,
        [againHash],
      );
      await expect(
        validateInvitationRedemptionSession(again.redeemSessionId),
      ).rejects.toMatchObject({
        name: "InvitationError",
        statusCode: 403,
        message: expect.stringMatching(/revoked/i),
      });
    } finally {
      await deleteInvitation(created.invitation.id);
    }
  });

  test("new start invalidates previous active session; concurrent starts leave one active", async () => {
    const { userId } = await ensureTestMembership({
      auth0Sub: TEST_AUTH_SUB_A,
      businessId: TEST_BUSINESS_A,
      role: "owner",
    });
    const created = await createInvitation({
      businessId: TEST_BUSINESS_A,
      invitedByUserId: userId,
      email: uniqueEmail("redeem.rotate"),
      role: "member",
    });

    try {
      const first = await startInvitationRedemption(created.rawToken);
      const second = await startInvitationRedemption(created.rawToken);
      expect(second.redeemSessionId).not.toBe(first.redeemSessionId);

      await expect(
        validateInvitationRedemptionSession(first.redeemSessionId),
      ).rejects.toMatchObject({
        name: "InvitationError",
        statusCode: 403,
      });
      const ok = await validateInvitationRedemptionSession(second.redeemSessionId);
      expect(ok.invitationId).toBe(created.invitation.id);

      const concurrent = await Promise.all([
        startInvitationRedemption(created.rawToken),
        startInvitationRedemption(created.rawToken),
      ]);
      const active = await pool.query<{ n: string }>(
        `SELECT count(*)::text AS n
         FROM invitation_redeem_sessions
         WHERE invitation_id = $1
           AND consumed_at IS NULL
           AND revoked_at IS NULL
           AND expires_at > now()`,
        [created.invitation.id],
      );
      expect(Number(active.rows[0]?.n ?? 0)).toBe(1);

      const winners = await Promise.allSettled(
        concurrent.map((result) =>
          validateInvitationRedemptionSession(result.redeemSessionId),
        ),
      );
      const validatedCount = winners.filter((item) => item.status === "fulfilled")
        .length;
      expect(validatedCount).toBe(1);
    } finally {
      await deleteInvitation(created.invitation.id);
    }
  });

  test("session cannot redeem a different invitation; revoke after start blocks validation", async () => {
    const { userId } = await ensureTestMembership({
      auth0Sub: TEST_AUTH_SUB_A,
      businessId: TEST_BUSINESS_A,
      role: "owner",
    });
    const firstInvite = await createInvitation({
      businessId: TEST_BUSINESS_A,
      invitedByUserId: userId,
      email: uniqueEmail("redeem.a"),
      role: "member",
    });
    const secondInvite = await createInvitation({
      businessId: TEST_BUSINESS_A,
      invitedByUserId: userId,
      email: uniqueEmail("redeem.b"),
      role: "admin",
    });

    try {
      const sessionA = await startInvitationRedemption(firstInvite.rawToken);
      const sessionB = await startInvitationRedemption(secondInvite.rawToken);

      const validatedA = await validateInvitationRedemptionSession(
        sessionA.redeemSessionId,
      );
      expect(validatedA.invitationId).toBe(firstInvite.invitation.id);
      expect(validatedA.invitationId).not.toBe(secondInvite.invitation.id);

      const validatedB = await validateInvitationRedemptionSession(
        sessionB.redeemSessionId,
      );
      expect(validatedB.invitationId).toBe(secondInvite.invitation.id);

      await revokeInvitation(firstInvite.invitation.id);
      await expect(
        validateInvitationRedemptionSession(sessionA.redeemSessionId),
      ).rejects.toMatchObject({
        name: "InvitationError",
        statusCode: 403,
        message: expect.stringMatching(/invitation has been revoked/i),
      });
    } finally {
      await deleteInvitation(firstInvite.invitation.id);
      await deleteInvitation(secondInvite.invitation.id);
    }
  });

  test("session lifetime is fifteen minutes and invalid session id is rejected", async () => {
    const { userId } = await ensureTestMembership({
      auth0Sub: TEST_AUTH_SUB_A,
      businessId: TEST_BUSINESS_A,
      role: "owner",
    });
    const created = await createInvitation({
      businessId: TEST_BUSINESS_A,
      invitedByUserId: userId,
      email: uniqueEmail("redeem.ttl"),
      role: "member",
    });

    try {
      const before = Date.now();
      const started = await startInvitationRedemption(created.rawToken);
      const after = Date.now();
      expect(started.expiresAt.getTime()).toBeGreaterThanOrEqual(
        before + REDEEM_SESSION_TTL_MS - 1_000,
      );
      expect(started.expiresAt.getTime()).toBeLessThanOrEqual(
        after + REDEEM_SESSION_TTL_MS + 1_000,
      );

      await expect(
        validateInvitationRedemptionSession("totally-invalid-session"),
      ).rejects.toMatchObject({
        name: "InvitationError",
        statusCode: 404,
      });
    } finally {
      await deleteInvitation(created.invitation.id);
    }
  });

  test("concurrent start and validate never deadlock; at most one active session", async () => {
    const { userId } = await ensureTestMembership({
      auth0Sub: TEST_AUTH_SUB_A,
      businessId: TEST_BUSINESS_A,
      role: "owner",
    });
    const created = await createInvitation({
      businessId: TEST_BUSINESS_A,
      invitedByUserId: userId,
      email: uniqueEmail("redeem.lock-race"),
      role: "member",
    });

    try {
      let sessionId = (await startInvitationRedemption(created.rawToken))
        .redeemSessionId;

      for (let round = 0; round < 12; round += 1) {
        const results = await Promise.allSettled([
          startInvitationRedemption(created.rawToken),
          validateInvitationRedemptionSession(sessionId),
          startInvitationRedemption(created.rawToken),
          validateInvitationRedemptionSession(sessionId),
        ]);

        for (const result of results) {
          if (result.status === "rejected") {
            expect(isPostgresDeadlock(result.reason)).toBe(false);
            expect(result.reason).toBeInstanceOf(InvitationError);
          } else if (
            result.value &&
            typeof result.value === "object" &&
            "redeemSessionId" in result.value
          ) {
            sessionId = result.value.redeemSessionId;
          }
        }

        expect(await countActiveSessions(created.invitation.id)).toBe(1);
        expect(await countConsumedSessions(created.invitation.id)).toBe(0);
      }

      const latest = await validateInvitationRedemptionSession(sessionId);
      expect(latest.invitationId).toBe(created.invitation.id);
      expect(await countConsumedSessions(created.invitation.id)).toBe(0);
    } finally {
      setRedeemSessionLockHooksForTests(null);
      await deleteInvitation(created.invitation.id);
    }
  });

  test("start that revokes during validate unlocked lookup is observed on locked re-fetch", async () => {
    const { userId } = await ensureTestMembership({
      auth0Sub: TEST_AUTH_SUB_A,
      businessId: TEST_BUSINESS_A,
      role: "owner",
    });
    const created = await createInvitation({
      businessId: TEST_BUSINESS_A,
      invitedByUserId: userId,
      email: uniqueEmail("redeem.stale-lookup"),
      role: "admin",
    });

    const lookupDone = createGate();
    const startFinished = createGate();
    let rotatedSessionId = "";

    try {
      const first = await startInvitationRedemption(created.rawToken);

      setRedeemSessionLockHooksForTests({
        afterUnlockedSessionLookup: async () => {
          lookupDone.release();
          await startFinished.wait();
        },
      });

      const validatePromise = validateInvitationRedemptionSession(
        first.redeemSessionId,
      );

      await lookupDone.wait();
      // Start runs while validate has only done the unlocked preview lookup.
      const rotated = await startInvitationRedemption(created.rawToken);
      rotatedSessionId = rotated.redeemSessionId;
      startFinished.release();

      let validateError: unknown;
      try {
        await validatePromise;
      } catch (error) {
        validateError = error;
      }
      expect(isPostgresDeadlock(validateError)).toBe(false);
      expect(validateError).toMatchObject({
        name: "InvitationError",
        statusCode: 403,
        message: expect.stringMatching(/session has been revoked/i),
      });

      expect(rotatedSessionId).not.toBe(first.redeemSessionId);
      expect(await countActiveSessions(created.invitation.id)).toBe(1);

      const latest = await validateInvitationRedemptionSession(rotatedSessionId);
      expect(latest.invitationId).toBe(created.invitation.id);
      expect(await countConsumedSessions(created.invitation.id)).toBe(0);
    } finally {
      setRedeemSessionLockHooksForTests(null);
      await deleteInvitation(created.invitation.id);
    }
  });

  test("validation after concurrent start accepts only the latest session and never consumes", async () => {
    const { userId } = await ensureTestMembership({
      auth0Sub: TEST_AUTH_SUB_A,
      businessId: TEST_BUSINESS_A,
      role: "owner",
    });
    const created = await createInvitation({
      businessId: TEST_BUSINESS_A,
      invitedByUserId: userId,
      email: uniqueEmail("redeem.latest-after-start"),
      role: "member",
    });

    try {
      const first = await startInvitationRedemption(created.rawToken);
      const concurrentStarts = await Promise.allSettled([
        startInvitationRedemption(created.rawToken),
        startInvitationRedemption(created.rawToken),
      ]);
      for (const result of concurrentStarts) {
        if (result.status === "rejected") {
          expect(isPostgresDeadlock(result.reason)).toBe(false);
        }
      }
      const successfulStarts = concurrentStarts.flatMap((result) =>
        result.status === "fulfilled" ? [result.value] : [],
      );
      expect(successfulStarts.length).toBe(2);

      expect(await countActiveSessions(created.invitation.id)).toBe(1);

      const validateFirst = await Promise.allSettled([
        validateInvitationRedemptionSession(first.redeemSessionId),
      ]);
      expect(validateFirst[0]?.status).toBe("rejected");
      if (validateFirst[0]?.status === "rejected") {
        expect(isPostgresDeadlock(validateFirst[0].reason)).toBe(false);
      }

      const latestCandidates = successfulStarts.map(
        (started) => started.redeemSessionId,
      );
      const settled = await Promise.allSettled(
        latestCandidates.map((id) => validateInvitationRedemptionSession(id)),
      );
      const fulfilled = settled.filter((item) => item.status === "fulfilled");
      const rejected = settled.filter((item) => item.status === "rejected");
      expect(fulfilled.length).toBe(1);
      expect(rejected.length).toBe(1);
      for (const item of rejected) {
        if (item.status === "rejected") {
          expect(isPostgresDeadlock(item.reason)).toBe(false);
        }
      }

      expect(await countConsumedSessions(created.invitation.id)).toBe(0);
      expect(await countActiveSessions(created.invitation.id)).toBe(1);
    } finally {
      setRedeemSessionLockHooksForTests(null);
      await deleteInvitation(created.invitation.id);
    }
  });

  test("start/validate paths never log tokens, hashes, or session IDs", async () => {
    const { userId } = await ensureTestMembership({
      auth0Sub: TEST_AUTH_SUB_A,
      businessId: TEST_BUSINESS_A,
      role: "owner",
    });
    const created = await createInvitation({
      businessId: TEST_BUSINESS_A,
      invitedByUserId: userId,
      email: uniqueEmail("redeem.nolog"),
      role: "member",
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

    let sessionId = "";
    let sessionHash = "";

    try {
      const started = await startInvitationRedemption(created.rawToken);
      sessionId = started.redeemSessionId;
      sessionHash = hashInvitationToken(sessionId);
      await validateInvitationRedemptionSession(sessionId);

      const joined = chunks.join("\n");
      expect(joined).not.toContain(created.rawToken);
      expect(joined).not.toContain(sessionId);
      expect(joined).not.toContain(sessionHash);
      expect(joined).not.toContain(hashInvitationToken(created.rawToken));
    } finally {
      console.log = original.log;
      console.info = original.info;
      console.warn = original.warn;
      console.error = original.error;
      console.debug = original.debug;
      await deleteInvitation(created.invitation.id);
    }
  });
});
