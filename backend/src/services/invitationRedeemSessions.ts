import { isTestEnv } from "../config/env.js";
import { pool } from "../config/database.js";
import {
  generateRedeemSessionId,
  hashInvitationToken,
  redeemSessionExpiresAt,
} from "../utils/invitationToken.js";
import {
  InvitationError,
  type InvitationRole,
  type InvitationStatus,
} from "./invitations.js";

export type RedeemInvitationMetadata = {
  id: string;
  businessId: string;
  role: InvitationRole;
  expiresAt: Date;
};

export type StartRedemptionResult = {
  redeemSessionId: string;
  invitation: RedeemInvitationMetadata;
  expiresAt: Date;
};

export type ValidatedRedeemSession = {
  sessionId: string;
  invitationId: string;
  sessionExpiresAt: Date;
  invitation: RedeemInvitationMetadata;
};

type InvitationLockRow = {
  id: string;
  businessId: string;
  role: string;
  status: string;
  expiresAt: Date;
};

type RedeemSessionRow = {
  id: string;
  invitationId: string;
  expiresAt: Date;
  consumedAt: Date | null;
  revokedAt: Date | null;
};

type RedeemSessionLookupRow = {
  id: string;
  invitationId: string;
};

const INVITATION_LOCK_SELECT = `
  id,
  business_id AS "businessId",
  role,
  status,
  expires_at AS "expiresAt"
`;

const REDEEM_SESSION_SELECT = `
  id,
  invitation_id AS "invitationId",
  expires_at AS "expiresAt",
  consumed_at AS "consumedAt",
  revoked_at AS "revokedAt"
`;

/**
 * Test-only synchronization points for lock-order / race regressions.
 * Production callers must leave this unset.
 */
export type RedeemSessionLockHooksForTests = {
  /** After invitation FOR UPDATE is held (start + validate). */
  afterInvitationLocked?: () => Promise<void>;
  /** After unlocked session lookup in validate (before invitation lock). */
  afterUnlockedSessionLookup?: () => Promise<void>;
  /** After session FOR UPDATE is held in validate. */
  afterSessionLocked?: () => Promise<void>;
};

let redeemSessionLockHooksForTests: RedeemSessionLockHooksForTests | null =
  null;

export function setRedeemSessionLockHooksForTests(
  hooks: RedeemSessionLockHooksForTests | null,
): void {
  if (!isTestEnv()) {
    throw new Error(
      "setRedeemSessionLockHooksForTests is only available when NODE_ENV=test",
    );
  }
  redeemSessionLockHooksForTests = hooks;
}

function toRole(role: string): InvitationRole | null {
  return role === "admin" || role === "member" ? role : null;
}

function toStatus(status: string): InvitationStatus | null {
  if (
    status === "pending" ||
    status === "accepted" ||
    status === "expired" ||
    status === "revoked"
  ) {
    return status;
  }
  return null;
}

function assertPendingInvitation(row: InvitationLockRow): RedeemInvitationMetadata {
  const role = toRole(row.role);
  const status = toStatus(row.status);
  if (!role || !status) {
    throw new InvitationError("Invalid invitation row", 500);
  }
  if (status === "accepted") {
    throw new InvitationError("Invitation already accepted", 409);
  }
  if (status === "revoked") {
    throw new InvitationError("Invitation has been revoked", 403);
  }
  if (status === "expired") {
    throw new InvitationError("Invitation has expired", 410);
  }
  if (status !== "pending") {
    throw new InvitationError("Invitation is not pending", 409);
  }
  return {
    id: row.id,
    businessId: row.businessId,
    role,
    expiresAt: row.expiresAt,
  };
}

function assertUsableSession(
  session: RedeemSessionRow,
  expectedInvitationId: string,
): void {
  if (session.invitationId !== expectedInvitationId) {
    throw new InvitationError("Redemption session invitation mismatch", 409);
  }
  if (session.revokedAt) {
    throw new InvitationError("Redemption session has been revoked", 403);
  }
  if (session.consumedAt) {
    throw new InvitationError("Redemption session has been consumed", 409);
  }
  if (session.expiresAt.getTime() <= Date.now()) {
    throw new InvitationError("Redemption session has expired", 410);
  }
}

/**
 * Validate raw invitation token, revoke prior active redeem sessions for that
 * invitation, and mint a new opaque session (raw id returned once).
 *
 * Lock order: invitation → redeem-session row(s).
 */
export async function startInvitationRedemption(
  rawInvitationToken: string,
): Promise<StartRedemptionResult> {
  const trimmed = rawInvitationToken.trim();
  if (!trimmed) {
    throw new InvitationError("token is required", 400);
  }

  const invitationTokenHash = hashInvitationToken(trimmed);
  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    const locked = await client.query<InvitationLockRow>(
      `SELECT ${INVITATION_LOCK_SELECT}
       FROM invitations
       WHERE token_hash = $1
       FOR UPDATE`,
      [invitationTokenHash],
    );
    if ((locked.rowCount ?? 0) === 0) {
      throw new InvitationError("Invitation not found", 404);
    }

    const row = locked.rows[0]!;
    if (row.status === "pending" && row.expiresAt.getTime() <= Date.now()) {
      await client.query(
        `UPDATE invitations
         SET status = 'expired', updated_at = now()
         WHERE id = $1 AND status = 'pending'`,
        [row.id],
      );
      await client.query("COMMIT");
      throw new InvitationError("Invitation has expired", 410);
    }

    const invitation = assertPendingInvitation(row);
    if (invitation.expiresAt.getTime() <= Date.now()) {
      await client.query(
        `UPDATE invitations
         SET status = 'expired', updated_at = now()
         WHERE id = $1 AND status = 'pending'`,
        [invitation.id],
      );
      await client.query("COMMIT");
      throw new InvitationError("Invitation has expired", 410);
    }

    if (redeemSessionLockHooksForTests?.afterInvitationLocked) {
      await redeemSessionLockHooksForTests.afterInvitationLocked();
    }

    await client.query(
      `UPDATE invitation_redeem_sessions
       SET revoked_at = now()
       WHERE invitation_id = $1
         AND consumed_at IS NULL
         AND revoked_at IS NULL`,
      [invitation.id],
    );

    const redeemSessionId = generateRedeemSessionId();
    const sessionHash = hashInvitationToken(redeemSessionId);
    const expiresAt = redeemSessionExpiresAt();

    await client.query(
      `INSERT INTO invitation_redeem_sessions (
         invitation_id,
         token_hash,
         expires_at
       ) VALUES ($1, $2, $3)`,
      [invitation.id, sessionHash, expiresAt],
    );

    await client.query("COMMIT");
    return {
      redeemSessionId,
      invitation,
      expiresAt,
    };
  } catch (error) {
    try {
      await client.query("ROLLBACK");
    } catch {
      // Ignore rollback errors after commit or failed BEGIN.
    }
    throw error;
  } finally {
    client.release();
  }
}

/**
 * Validate an opaque redeem session for a future accept path.
 * Does not consume the session and does not provision users.
 *
 * Lock order: invitation → redeem-session row.
 * Initial hash lookup is unlocked and must never be trusted as final state.
 */
export async function validateInvitationRedemptionSession(
  rawSessionId: string,
): Promise<ValidatedRedeemSession> {
  const trimmed = rawSessionId.trim();
  if (!trimmed) {
    throw new InvitationError("redeemSessionId is required", 400);
  }

  const sessionHash = hashInvitationToken(trimmed);
  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    // Unlocked lookup — only to discover invitation_id / session id.
    const lookup = await client.query<RedeemSessionLookupRow>(
      `SELECT id, invitation_id AS "invitationId"
       FROM invitation_redeem_sessions
       WHERE token_hash = $1`,
      [sessionHash],
    );
    if ((lookup.rowCount ?? 0) === 0) {
      throw new InvitationError("Redemption session not found", 404);
    }

    const preview = lookup.rows[0]!;
    if (redeemSessionLockHooksForTests?.afterUnlockedSessionLookup) {
      await redeemSessionLockHooksForTests.afterUnlockedSessionLookup();
    }

    // 1) Invitation first
    const lockedInvite = await client.query<InvitationLockRow>(
      `SELECT ${INVITATION_LOCK_SELECT}
       FROM invitations
       WHERE id = $1
       FOR UPDATE`,
      [preview.invitationId],
    );
    if ((lockedInvite.rowCount ?? 0) === 0) {
      throw new InvitationError("Invitation not found", 404);
    }

    if (redeemSessionLockHooksForTests?.afterInvitationLocked) {
      await redeemSessionLockHooksForTests.afterInvitationLocked();
    }

    // 2) Session second — re-fetch under lock; ignore unlocked preview state.
    const lockedSession = await client.query<RedeemSessionRow>(
      `SELECT ${REDEEM_SESSION_SELECT}
       FROM invitation_redeem_sessions
       WHERE id = $1
       FOR UPDATE`,
      [preview.id],
    );
    if ((lockedSession.rowCount ?? 0) === 0) {
      throw new InvitationError("Redemption session not found", 404);
    }

    if (redeemSessionLockHooksForTests?.afterSessionLocked) {
      await redeemSessionLockHooksForTests.afterSessionLocked();
    }

    const session = lockedSession.rows[0]!;
    assertUsableSession(session, preview.invitationId);

    const inviteRow = lockedInvite.rows[0]!;
    if (inviteRow.status === "pending" && inviteRow.expiresAt.getTime() <= Date.now()) {
      await client.query(
        `UPDATE invitations
         SET status = 'expired', updated_at = now()
         WHERE id = $1 AND status = 'pending'`,
        [inviteRow.id],
      );
      await client.query("COMMIT");
      throw new InvitationError("Invitation has expired", 410);
    }

    const invitation = assertPendingInvitation(inviteRow);

    await client.query("COMMIT");
    return {
      sessionId: session.id,
      invitationId: invitation.id,
      sessionExpiresAt: session.expiresAt,
      invitation,
    };
  } catch (error) {
    try {
      await client.query("ROLLBACK");
    } catch {
      // Ignore rollback errors after commit or failed BEGIN.
    }
    throw error;
  } finally {
    client.release();
  }
}
