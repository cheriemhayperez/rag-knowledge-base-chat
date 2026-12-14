import type { PoolClient } from "pg";
import { acceptTrustedGoogleIdentity } from "../auth/trustedGoogleIdentity.js";
import type { AuthPayload } from "../types/auth.js";
import { pool } from "../config/database.js";
import { hashInvitationToken } from "../utils/invitationToken.js";
import {
  InvitationError,
  type InvitationRole,
} from "./invitations.js";

export type AcceptInvitationResult = {
  invitationId: string;
  businessId: string;
  role: InvitationRole;
  userId: string;
  idempotent: boolean;
};

type InvitationLockRow = {
  id: string;
  businessId: string;
  emailNormalized: string;
  role: string;
  status: string;
  expiresAt: Date;
  acceptedAuth0Sub: string | null;
  acceptedUserId: string | null;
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

type UserRow = {
  id: string;
  auth0Sub: string;
  email: string | null;
  status: string;
};

type MembershipRow = {
  id: string;
  businessId: string;
  role: string;
  status: string;
};

const INVITATION_LOCK_SELECT = `
  id,
  business_id AS "businessId",
  email_normalized AS "emailNormalized",
  role,
  status,
  expires_at AS "expiresAt",
  accepted_auth0_sub AS "acceptedAuth0Sub",
  accepted_user_id AS "acceptedUserId"
`;

const REDEEM_SESSION_SELECT = `
  id,
  invitation_id AS "invitationId",
  expires_at AS "expiresAt",
  consumed_at AS "consumedAt",
  revoked_at AS "revokedAt"
`;

function toRole(role: string): InvitationRole | null {
  return role === "admin" || role === "member" ? role : null;
}

function isUniqueViolation(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error as { code?: string }).code === "23505"
  );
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

async function findUserByAuth0SubForUpdate(
  client: PoolClient,
  auth0Sub: string,
): Promise<UserRow | null> {
  const result = await client.query<UserRow>(
    `SELECT id,
            auth0_sub AS "auth0Sub",
            email,
            status
     FROM users
     WHERE auth0_sub = $1
     FOR UPDATE`,
    [auth0Sub],
  );
  return result.rows[0] ?? null;
}

async function createUserInTx(
  client: PoolClient,
  auth0Sub: string,
  email: string,
): Promise<UserRow> {
  try {
    const inserted = await client.query<UserRow>(
      `INSERT INTO users (auth0_sub, email, status)
       VALUES ($1, $2, 'active')
       RETURNING id, auth0_sub AS "auth0Sub", email, status`,
      [auth0Sub, email],
    );
    return inserted.rows[0]!;
  } catch (error) {
    if (!isUniqueViolation(error)) {
      throw error;
    }
    const existing = await findUserByAuth0SubForUpdate(client, auth0Sub);
    if (!existing) {
      throw new InvitationError("Failed to resolve user after conflict", 500);
    }
    return existing;
  }
}

async function consumeSession(
  client: PoolClient,
  sessionId: string,
): Promise<void> {
  const updated = await client.query(
    `UPDATE invitation_redeem_sessions
     SET consumed_at = now()
     WHERE id = $1
       AND consumed_at IS NULL
       AND revoked_at IS NULL`,
    [sessionId],
  );
  if ((updated.rowCount ?? 0) === 0) {
    throw new InvitationError("Redemption session has been consumed", 409);
  }
}

async function markInvitationAccepted(
  client: PoolClient,
  invitationId: string,
  userId: string,
  auth0Sub: string,
): Promise<void> {
  const updated = await client.query(
    `UPDATE invitations
     SET status = 'accepted',
         accepted_user_id = $2,
         accepted_at = now(),
         accepted_auth0_sub = $3,
         updated_at = now()
     WHERE id = $1
       AND status = 'pending'
     RETURNING id`,
    [invitationId, userId, auth0Sub],
  );
  if ((updated.rowCount ?? 0) === 0) {
    throw new InvitationError("Invitation cannot be accepted", 409);
  }
}

export async function acceptInvitation(input: {
  authPayload: AuthPayload;
  redeemSessionId: string;
}): Promise<AcceptInvitationResult> {
  const identity = acceptTrustedGoogleIdentity(input.authPayload);
  if (!identity) {
    throw new InvitationError(
      "Google identity with verified email is required",
      403,
    );
  }

  const trimmedSession = input.redeemSessionId.trim();
  if (!trimmedSession) {
    throw new InvitationError("redeemSessionId is required", 400);
  }

  const sessionHash = hashInvitationToken(trimmedSession);
  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    // Unlocked preview — invitation_id / session id only.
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
    const invite = lockedInvite.rows[0]!;
    const role = toRole(invite.role);
    if (!role) {
      throw new InvitationError("Invalid invitation role", 500);
    }

    // 2) Session second — re-fetch under lock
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
    const session = lockedSession.rows[0]!;

    // Idempotent: already accepted by this Google identity.
    if (invite.status === "accepted") {
      if (
        typeof invite.acceptedAuth0Sub === "string" &&
        invite.acceptedAuth0Sub === identity.sub
      ) {
        if (!session.consumedAt && !session.revokedAt) {
          if (session.expiresAt.getTime() > Date.now()) {
            await consumeSession(client, session.id);
          }
        }
        const userId =
          invite.acceptedUserId ??
          (
            await findUserByAuth0SubForUpdate(client, identity.sub)
          )?.id;
        if (!userId) {
          throw new InvitationError("Accepted invitation user missing", 500);
        }
        await client.query("COMMIT");
        return {
          invitationId: invite.id,
          businessId: invite.businessId,
          role,
          userId,
          idempotent: true,
        };
      }
      throw new InvitationError("Invitation already accepted", 409);
    }

    if (invite.status === "revoked") {
      throw new InvitationError("Invitation has been revoked", 403);
    }
    if (invite.status === "expired") {
      throw new InvitationError("Invitation has expired", 410);
    }
    if (invite.status !== "pending") {
      throw new InvitationError("Invitation is not pending", 409);
    }

    if (invite.expiresAt.getTime() <= Date.now()) {
      await client.query(
        `UPDATE invitations
         SET status = 'expired', updated_at = now()
         WHERE id = $1 AND status = 'pending'`,
        [invite.id],
      );
      await client.query("COMMIT");
      throw new InvitationError("Invitation has expired", 410);
    }

    assertUsableSession(session, invite.id);

    if (invite.emailNormalized !== identity.emailNormalized) {
      throw new InvitationError(
        "Signed-in Google email does not match this invitation",
        403,
      );
    }

    let user = await findUserByAuth0SubForUpdate(client, identity.sub);
    if (!user) {
      user = await createUserInTx(
        client,
        identity.sub,
        identity.emailNormalized,
      );
    }
    if (user.status === "disabled") {
      throw new InvitationError("User account is disabled", 403);
    }
    if (user.status !== "active") {
      throw new InvitationError("User account is not active", 403);
    }

    // 3) Membership lock — one user may belong to only one company
    // (active or revoked rows both occupy the slot).
    const membershipLocked = await client.query<MembershipRow>(
      `SELECT id, business_id AS "businessId", role, status
       FROM business_memberships
       WHERE user_id = $1
       FOR UPDATE`,
      [user.id],
    );

    if ((membershipLocked.rowCount ?? 0) > 0) {
      const membership = membershipLocked.rows[0]!;
      if (membership.businessId !== invite.businessId) {
        throw new InvitationError(
          "User already belongs to another company",
          409,
        );
      }
      if (membership.status === "revoked") {
        throw new InvitationError(
          "Membership was revoked; contact an admin",
          403,
        );
      }
      if (membership.status !== "active") {
        throw new InvitationError("Membership is not active", 403);
      }
      // Same company, already active — still consume invite + session.
    } else {
      try {
        await client.query(
          `INSERT INTO business_memberships (user_id, business_id, role, status)
           VALUES ($1, $2, $3, 'active')`,
          [user.id, invite.businessId, role],
        );
      } catch (error) {
        const code =
          error && typeof error === "object" && "code" in error
            ? String((error as { code: unknown }).code)
            : "";
        if (code === "23505") {
          throw new InvitationError(
            "User already belongs to another company",
            409,
          );
        }
        throw error;
      }
    }

    await markInvitationAccepted(client, invite.id, user.id, identity.sub);
    await consumeSession(client, session.id);

    await client.query("COMMIT");
    return {
      invitationId: invite.id,
      businessId: invite.businessId,
      role,
      userId: user.id,
      idempotent: false,
    };
  } catch (error) {
    try {
      await client.query("ROLLBACK");
    } catch {
    }
    throw error;
  } finally {
    client.release();
  }
}
