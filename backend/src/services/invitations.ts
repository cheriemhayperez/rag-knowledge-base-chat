import { pool } from "../config/database.js";
import {
  generateInvitationToken,
  hashInvitationToken,
  invitationExpiresAt,
  normalizeInvitationEmail,
} from "../utils/invitationToken.js";
import { assertUuid } from "../utils/uuid.js";
import type {
  CreateInvitationInput,
  CreateInvitationResult,
  InvitationRecord,
  InvitationRole,
  InvitationStatus,
  ResendInvitationResult,
} from "../types/invitation.js";

export type {
  CreateInvitationInput,
  CreateInvitationResult,
  InvitationRecord,
  InvitationRole,
  InvitationStatus,
  ResendInvitationResult,
};

export class InvitationError extends Error {
  readonly statusCode: number;

  constructor(message: string, statusCode: number) {
    super(message);
    this.name = "InvitationError";
    this.statusCode = statusCode;
  }
}

type InvitationRow = {
  id: string;
  businessId: string;
  email: string;
  emailNormalized: string;
  role: string;
  invitedByUserId: string;
  status: string;
  expiresAt: Date;
  acceptedUserId: string | null;
  acceptedAt: Date | null;
  acceptedAuth0Sub: string | null;
  lastEmailError: string | null;
  emailLastSentAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
  tokenHash?: string;
};

const INVITATION_SELECT = `
  id,
  business_id AS "businessId",
  email,
  email_normalized AS "emailNormalized",
  role,
  invited_by_user_id AS "invitedByUserId",
  status,
  expires_at AS "expiresAt",
  accepted_user_id AS "acceptedUserId",
  accepted_at AS "acceptedAt",
  accepted_auth0_sub AS "acceptedAuth0Sub",
  last_email_error AS "lastEmailError",
  email_last_sent_at AS "emailLastSentAt",
  created_at AS "createdAt",
  updated_at AS "updatedAt"
`;

function toInvitationRole(role: string): InvitationRole | null {
  return role === "admin" || role === "member" ? role : null;
}

function toInvitationStatus(status: string): InvitationStatus | null {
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

function toInvitationRecord(row: InvitationRow): InvitationRecord {
  const role = toInvitationRole(row.role);
  const status = toInvitationStatus(row.status);
  if (!role || !status) {
    throw new InvitationError("Invalid invitation row", 500);
  }
  return {
    id: row.id,
    businessId: row.businessId,
    email: row.email,
    emailNormalized: row.emailNormalized,
    role,
    invitedByUserId: row.invitedByUserId,
    status,
    expiresAt: row.expiresAt,
    acceptedUserId: row.acceptedUserId,
    acceptedAt: row.acceptedAt,
    acceptedAuth0Sub: row.acceptedAuth0Sub,
    lastEmailError: row.lastEmailError,
    emailLastSentAt: row.emailLastSentAt,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

function assertInvitationRole(role: string): InvitationRole {
  if (role === "owner") {
    throw new InvitationError("Invitations cannot grant owner", 400);
  }
  if (role !== "admin" && role !== "member") {
    throw new InvitationError("Invitation role must be admin or member", 400);
  }
  return role;
}

function isUniqueViolation(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error as { code?: string }).code === "23505"
  );
}

async function markExpiredIfNeeded(
  client: { query: typeof pool.query },
  row: InvitationRow,
): Promise<InvitationRecord | null> {
  if (row.status !== "pending") {
    return toInvitationRecord(row);
  }
  if (row.expiresAt.getTime() > Date.now()) {
    return toInvitationRecord(row);
  }
  const updated = await client.query<InvitationRow>(
    `UPDATE invitations
     SET status = 'expired', updated_at = now()
     WHERE id = $1 AND status = 'pending'
     RETURNING ${INVITATION_SELECT}`,
    [row.id],
  );
  if ((updated.rowCount ?? 0) === 0) {
    return null;
  }
  return toInvitationRecord(updated.rows[0]!);
}

export async function createInvitation(
  input: CreateInvitationInput,
): Promise<CreateInvitationResult> {
  const businessId = assertUuid(input.businessId, "businessId", InvitationError);
  const invitedByUserId = assertUuid(
    input.invitedByUserId,
    "invitedByUserId",
    InvitationError,
  );
  const role = assertInvitationRole(input.role);
  const email = input.email.trim();
  if (!email) {
    throw new InvitationError("email is required", 400);
  }
  const emailNormalized = normalizeInvitationEmail(email);
  const rawToken = generateInvitationToken();
  const tokenHash = hashInvitationToken(rawToken);
  const expiresAt = invitationExpiresAt();

  try {
    const result = await pool.query<InvitationRow>(
      `INSERT INTO invitations (
         business_id,
         email,
         email_normalized,
         role,
         invited_by_user_id,
         token_hash,
         expires_at,
         status
       ) VALUES ($1, $2, $3, $4, $5, $6, $7, 'pending')
       RETURNING ${INVITATION_SELECT}`,
      [
        businessId,
        email,
        emailNormalized,
        role,
        invitedByUserId,
        tokenHash,
        expiresAt,
      ],
    );
    const invitation = toInvitationRecord(result.rows[0]!);
    const { sendInvitationEmail } = await import("./invitationEmail.js");
    const afterEmail = await sendInvitationEmail({
      invitation,
      rawToken,
    });
    return {
      invitation: afterEmail,
      rawToken,
    };
  } catch (error) {
    if (isUniqueViolation(error)) {
      throw new InvitationError(
        "A pending invitation already exists for this business and email",
        409,
      );
    }
    throw error;
  }
}

export async function resendInvitation(
  invitationId: string,
): Promise<ResendInvitationResult> {
  const id = assertUuid(invitationId, "invitationId", InvitationError);
  const client = await pool.connect();

  try {
    await client.query("BEGIN");
    const locked = await client.query<InvitationRow>(
      `SELECT ${INVITATION_SELECT}
       FROM invitations
       WHERE id = $1
       FOR UPDATE`,
      [id],
    );
    if ((locked.rowCount ?? 0) === 0) {
      throw new InvitationError("Invitation not found", 404);
    }

    const current = locked.rows[0]!;
    if (current.status === "accepted") {
      throw new InvitationError("Accepted invitations cannot be resent", 409);
    }
    if (current.status === "revoked") {
      throw new InvitationError("Revoked invitations cannot be resent", 409);
    }
    if (current.status === "expired") {
      throw new InvitationError("Expired invitations cannot be resent", 409);
    }
    if (current.status !== "pending") {
      throw new InvitationError("Invitation cannot be resent", 409);
    }
    if (current.expiresAt.getTime() <= Date.now()) {
      await client.query(
        `UPDATE invitations
         SET status = 'expired', updated_at = now()
         WHERE id = $1 AND status = 'pending'`,
        [id],
      );
      await client.query("COMMIT");
      throw new InvitationError("Expired invitations cannot be resent", 409);
    }

    const rawToken = generateInvitationToken();
    const tokenHash = hashInvitationToken(rawToken);
    const expiresAt = invitationExpiresAt();

    const updated = await client.query<InvitationRow>(
      `UPDATE invitations
       SET token_hash = $2,
           expires_at = $3,
           updated_at = now()
       WHERE id = $1 AND status = 'pending'
       RETURNING ${INVITATION_SELECT}`,
      [id, tokenHash, expiresAt],
    );
    if ((updated.rowCount ?? 0) === 0) {
      throw new InvitationError("Invitation cannot be resent", 409);
    }

    await client.query("COMMIT");
    const invitation = toInvitationRecord(updated.rows[0]!);
    const { sendInvitationEmail } = await import("./invitationEmail.js");
    const afterEmail = await sendInvitationEmail({
      invitation,
      rawToken,
    });
    return {
      invitation: afterEmail,
      rawToken,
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

export async function revokeInvitation(
  invitationId: string,
): Promise<InvitationRecord> {
  const id = assertUuid(invitationId, "invitationId", InvitationError);
  const client = await pool.connect();

  try {
    await client.query("BEGIN");
    const locked = await client.query<InvitationRow>(
      `SELECT ${INVITATION_SELECT}
       FROM invitations
       WHERE id = $1
       FOR UPDATE`,
      [id],
    );
    if ((locked.rowCount ?? 0) === 0) {
      throw new InvitationError("Invitation not found", 404);
    }

    const current = locked.rows[0]!;
    if (current.status === "accepted") {
      throw new InvitationError("Accepted invitations cannot be revoked", 409);
    }
    if (current.status === "revoked") {
      await client.query("COMMIT");
      return toInvitationRecord(current);
    }
    if (current.status === "expired") {
      throw new InvitationError("Expired invitations cannot be revoked", 409);
    }

    const updated = await client.query<InvitationRow>(
      `UPDATE invitations
       SET status = 'revoked', updated_at = now()
       WHERE id = $1 AND status = 'pending'
       RETURNING ${INVITATION_SELECT}`,
      [id],
    );
    if ((updated.rowCount ?? 0) === 0) {
      throw new InvitationError("Invitation cannot be revoked", 409);
    }

    await client.query("COMMIT");
    return toInvitationRecord(updated.rows[0]!);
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
 * Lookup a pending, unexpired invitation by raw token.
 * Does not return token material and does not accept/provision users.
 */
export async function findPendingInvitationByRawToken(
  rawToken: string,
): Promise<InvitationRecord> {
  const tokenHash = hashInvitationToken(rawToken);
  const client = await pool.connect();

  try {
    await client.query("BEGIN");
    const found = await client.query<InvitationRow>(
      `SELECT ${INVITATION_SELECT}
       FROM invitations
       WHERE token_hash = $1
       FOR UPDATE`,
      [tokenHash],
    );
    if ((found.rowCount ?? 0) === 0) {
      throw new InvitationError("Invitation not found", 404);
    }

    const row = found.rows[0]!;
    if (row.status === "accepted") {
      throw new InvitationError("Invitation already accepted", 409);
    }
    if (row.status === "revoked") {
      throw new InvitationError("Invitation has been revoked", 403);
    }
    if (row.status === "expired") {
      throw new InvitationError("Invitation has expired", 410);
    }
    if (row.status !== "pending") {
      throw new InvitationError("Invitation is not pending", 409);
    }

    if (row.expiresAt.getTime() <= Date.now()) {
      await client.query(
        `UPDATE invitations
         SET status = 'expired', updated_at = now()
         WHERE id = $1 AND status = 'pending'`,
        [row.id],
      );
      await client.query("COMMIT");
      throw new InvitationError("Invitation has expired", 410);
    }

    await client.query("COMMIT");
    return toInvitationRecord(row);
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

/** Team list: one query, no token fields. */
export async function listInvitationsByBusiness(
  businessId: string,
  statuses: InvitationStatus[],
): Promise<InvitationRecord[]> {
  const id = assertUuid(businessId, "businessId", InvitationError);
  if (statuses.length === 0) {
    return [];
  }
  const result = await pool.query<InvitationRow>(
    `SELECT ${INVITATION_SELECT}
     FROM invitations
     WHERE business_id = $1
       AND status = ANY($2::text[])
     ORDER BY created_at DESC`,
    [id, statuses],
  );
  const invitations: InvitationRecord[] = [];
  for (const row of result.rows) {
    const marked = await markExpiredIfNeeded(pool, row);
    if (marked) {
      invitations.push(marked);
    }
  }
  return invitations;
}

/** Test/helper: load invitation metadata by id without token fields. */
export async function getInvitationById(
  invitationId: string,
): Promise<InvitationRecord | null> {
  const id = assertUuid(invitationId, "invitationId", InvitationError);
  const result = await pool.query<InvitationRow>(
    `SELECT ${INVITATION_SELECT}
     FROM invitations
     WHERE id = $1`,
    [id],
  );
  if ((result.rowCount ?? 0) === 0) {
    return null;
  }
  const marked = await markExpiredIfNeeded(pool, result.rows[0]!);
  return marked;
}
