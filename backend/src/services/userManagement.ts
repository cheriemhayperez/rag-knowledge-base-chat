import { pool } from "../config/database.js";
import type { MembershipRole } from "../types/auth.js";
import { assertUuid } from "../utils/uuid.js";
import {
  createInvitation,
  getInvitationById,
  InvitationError,
  resendInvitation,
  revokeInvitation,
  type InvitationRecord,
  type InvitationRole,
} from "./invitations.js";

export class UserManagementError extends Error {
  readonly statusCode: number;

  constructor(message: string, statusCode: number) {
    super(message);
    this.name = "UserManagementError";
    this.statusCode = statusCode;
  }
}

export type MemberListItem = {
  userId: string;
  email: string | null;
  role: MembershipRole;
  status: "active" | "revoked";
  createdAt: Date;
  updatedAt: Date;
};

type MemberRow = {
  userId: string;
  email: string | null;
  role: string;
  status: string;
  createdAt: Date;
  updatedAt: Date;
};

function toMembershipRole(role: string): MembershipRole | null {
  return role === "owner" || role === "admin" || role === "member"
    ? role
    : null;
}

function toMemberItem(row: MemberRow): MemberListItem {
  const role = toMembershipRole(row.role);
  if (!role || (row.status !== "active" && row.status !== "revoked")) {
    throw new UserManagementError("Invalid membership row", 500);
  }
  return {
    userId: row.userId,
    email: row.email,
    role,
    status: row.status,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

/** Owner/admin may manage users; members cannot. */
export function assertCanManageUsers(actorRole: MembershipRole): void {
  if (actorRole !== "owner" && actorRole !== "admin") {
    throw new UserManagementError(
      "Only owners and admins can manage users",
      403,
    );
  }
}

export async function listMembersForBusiness(
  businessId: string,
): Promise<MemberListItem[]> {
  const id = assertUuid(businessId, "businessId", UserManagementError);
  const result = await pool.query<MemberRow>(
    `SELECT m.user_id AS "userId",
            u.email,
            m.role,
            m.status,
            m.created_at AS "createdAt",
            m.updated_at AS "updatedAt"
     FROM business_memberships m
     INNER JOIN users u ON u.id = m.user_id
     WHERE m.business_id = $1
     ORDER BY
       CASE m.role
         WHEN 'owner' THEN 0
         WHEN 'admin' THEN 1
         ELSE 2
       END,
       m.created_at ASC`,
    [id],
  );
  return result.rows.map(toMemberItem);
}

export async function listInvitationsForBusiness(
  businessId: string,
): Promise<InvitationRecord[]> {
  const id = assertUuid(businessId, "businessId", UserManagementError);
  const result = await pool.query(
    `SELECT id
     FROM invitations
     WHERE business_id = $1
       AND status IN ('pending', 'expired', 'revoked')
     ORDER BY created_at DESC`,
    [id],
  );

  const invitations: InvitationRecord[] = [];
  for (const row of result.rows as Array<{ id: string }>) {
    const invitation = await getInvitationById(row.id);
    if (invitation) {
      invitations.push(invitation);
    }
  }
  return invitations;
}

export async function createBusinessInvitation(options: {
  businessId: string;
  invitedByUserId: string;
  email: string;
  role: string;
  actorRole: MembershipRole;
}): Promise<InvitationRecord> {
  assertCanManageUsers(options.actorRole);
  if (options.role === "owner") {
    throw new UserManagementError(
      "Invitations cannot grant the owner role",
      400,
    );
  }
  if (options.role !== "admin" && options.role !== "member") {
    throw new UserManagementError(
      "Invitation role must be admin or member",
      400,
    );
  }

  try {
    const created = await createInvitation({
      businessId: options.businessId,
      invitedByUserId: options.invitedByUserId,
      email: options.email,
      role: options.role as InvitationRole,
    });
    return created.invitation;
  } catch (error) {
    if (error instanceof InvitationError) {
      throw new UserManagementError(error.message, error.statusCode);
    }
    throw error;
  }
}

async function loadInvitationForBusiness(
  invitationId: string,
  businessId: string,
): Promise<InvitationRecord> {
  const invitation = await getInvitationById(invitationId);
  if (!invitation || invitation.businessId !== businessId) {
    throw new UserManagementError("Invitation not found", 404);
  }
  return invitation;
}

export async function resendBusinessInvitation(options: {
  businessId: string;
  invitationId: string;
  actorRole: MembershipRole;
}): Promise<InvitationRecord> {
  assertCanManageUsers(options.actorRole);
  await loadInvitationForBusiness(options.invitationId, options.businessId);
  try {
    const resent = await resendInvitation(options.invitationId);
    return resent.invitation;
  } catch (error) {
    if (error instanceof InvitationError) {
      throw new UserManagementError(error.message, error.statusCode);
    }
    throw error;
  }
}

export async function revokeBusinessInvitation(options: {
  businessId: string;
  invitationId: string;
  actorRole: MembershipRole;
}): Promise<InvitationRecord> {
  assertCanManageUsers(options.actorRole);
  await loadInvitationForBusiness(options.invitationId, options.businessId);
  try {
    return await revokeInvitation(options.invitationId);
  } catch (error) {
    if (error instanceof InvitationError) {
      throw new UserManagementError(error.message, error.statusCode);
    }
    throw error;
  }
}

export async function revokeBusinessMembership(options: {
  businessId: string;
  targetUserId: string;
  actorUserId: string;
  actorRole: MembershipRole;
}): Promise<MemberListItem> {
  assertCanManageUsers(options.actorRole);
  const businessId = assertUuid(
    options.businessId,
    "businessId",
    UserManagementError,
  );
  const targetUserId = assertUuid(
    options.targetUserId,
    "userId",
    UserManagementError,
  );

  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const locked = await client.query<{
      userId: string;
      role: string;
      status: string;
      createdAt: Date;
      updatedAt: Date;
    }>(
      `SELECT user_id AS "userId",
              role,
              status,
              created_at AS "createdAt",
              updated_at AS "updatedAt"
       FROM business_memberships
       WHERE business_id = $1
         AND user_id = $2
       FOR UPDATE`,
      [businessId, targetUserId],
    );
    if ((locked.rowCount ?? 0) === 0) {
      throw new UserManagementError("Membership not found", 404);
    }

    const lockedRow = locked.rows[0]!;
    const role = toMembershipRole(lockedRow.role);
    if (
      !role ||
      (lockedRow.status !== "active" && lockedRow.status !== "revoked")
    ) {
      throw new UserManagementError("Invalid membership row", 500);
    }

    if (lockedRow.status === "revoked") {
      const emailResult = await client.query<{ email: string | null }>(
        `SELECT email FROM users WHERE id = $1`,
        [targetUserId],
      );
      await client.query("COMMIT");
      return {
        userId: lockedRow.userId,
        email: emailResult.rows[0]?.email ?? null,
        role,
        status: "revoked",
        createdAt: lockedRow.createdAt,
        updatedAt: lockedRow.updatedAt,
      };
    }

    if (role === "owner") {
      if (options.actorRole !== "owner") {
        throw new UserManagementError(
          "Admins cannot modify owner access",
          403,
        );
      }
      const ownersResult = await client.query<{ n: string }>(
        `SELECT count(*)::text AS n
         FROM business_memberships
         WHERE business_id = $1
           AND role = 'owner'
           AND status = 'active'`,
        [businessId],
      );
      if (Number(ownersResult.rows[0]?.n ?? 0) <= 1) {
        throw new UserManagementError(
          "Cannot revoke the last active owner",
          409,
        );
      }
    }

    const updated = await client.query<{
      userId: string;
      role: string;
      status: string;
      createdAt: Date;
      updatedAt: Date;
    }>(
      `UPDATE business_memberships
       SET status = 'revoked',
           updated_at = now()
       WHERE business_id = $1
         AND user_id = $2
         AND status = 'active'
       RETURNING user_id AS "userId",
                 role,
                 status,
                 created_at AS "createdAt",
                 updated_at AS "updatedAt"`,
      [businessId, targetUserId],
    );
    if ((updated.rowCount ?? 0) === 0) {
      throw new UserManagementError("Membership cannot be revoked", 409);
    }

    const emailResult = await client.query<{ email: string | null }>(
      `SELECT email FROM users WHERE id = $1`,
      [targetUserId],
    );
    await client.query("COMMIT");

    const row = updated.rows[0]!;
    const updatedRole = toMembershipRole(row.role);
    if (!updatedRole || row.status !== "revoked") {
      throw new UserManagementError("Invalid membership row", 500);
    }
    return {
      userId: row.userId,
      email: emailResult.rows[0]?.email ?? null,
      role: updatedRole,
      status: "revoked",
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
    };
  } catch (error) {
    try {
      await client.query("ROLLBACK");
    } catch {
      // Ignore rollback errors.
    }
    throw error;
  } finally {
    client.release();
  }
}

/**
 * Reactivate a revoked membership in place (same role). No new invitation.
 * Disabled users cannot be reactivated. Admins cannot reactivate owners.
 */
export async function reactivateBusinessMembership(options: {
  businessId: string;
  targetUserId: string;
  actorRole: MembershipRole;
}): Promise<MemberListItem> {
  assertCanManageUsers(options.actorRole);
  const businessId = assertUuid(
    options.businessId,
    "businessId",
    UserManagementError,
  );
  const targetUserId = assertUuid(
    options.targetUserId,
    "userId",
    UserManagementError,
  );

  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const locked = await client.query<{
      userId: string;
      role: string;
      status: string;
      createdAt: Date;
      updatedAt: Date;
      userStatus: string;
      email: string | null;
    }>(
      `SELECT m.user_id AS "userId",
              m.role,
              m.status,
              m.created_at AS "createdAt",
              m.updated_at AS "updatedAt",
              u.status AS "userStatus",
              u.email
       FROM business_memberships m
       INNER JOIN users u ON u.id = m.user_id
       WHERE m.business_id = $1
         AND m.user_id = $2
       FOR UPDATE OF m`,
      [businessId, targetUserId],
    );
    if ((locked.rowCount ?? 0) === 0) {
      throw new UserManagementError("Membership not found", 404);
    }

    const lockedRow = locked.rows[0]!;
    const role = toMembershipRole(lockedRow.role);
    if (
      !role ||
      (lockedRow.status !== "active" && lockedRow.status !== "revoked")
    ) {
      throw new UserManagementError("Invalid membership row", 500);
    }

    if (lockedRow.userStatus === "disabled") {
      throw new UserManagementError(
        "Cannot reactivate a disabled user account",
        403,
      );
    }
    if (lockedRow.userStatus !== "active") {
      throw new UserManagementError("User account is not active", 403);
    }

    if (role === "owner" && options.actorRole !== "owner") {
      throw new UserManagementError(
        "Admins cannot modify owner access",
        403,
      );
    }

    if (lockedRow.status === "active") {
      await client.query("COMMIT");
      return {
        userId: lockedRow.userId,
        email: lockedRow.email,
        role,
        status: "active",
        createdAt: lockedRow.createdAt,
        updatedAt: lockedRow.updatedAt,
      };
    }

    const updated = await client.query<{
      userId: string;
      role: string;
      status: string;
      createdAt: Date;
      updatedAt: Date;
    }>(
      `UPDATE business_memberships
       SET status = 'active',
           updated_at = now()
       WHERE business_id = $1
         AND user_id = $2
         AND status = 'revoked'
       RETURNING user_id AS "userId",
                 role,
                 status,
                 created_at AS "createdAt",
                 updated_at AS "updatedAt"`,
      [businessId, targetUserId],
    );
    if ((updated.rowCount ?? 0) === 0) {
      throw new UserManagementError("Membership cannot be reactivated", 409);
    }

    await client.query("COMMIT");
    const row = updated.rows[0]!;
    const updatedRole = toMembershipRole(row.role);
    if (!updatedRole || row.status !== "active") {
      throw new UserManagementError("Invalid membership row", 500);
    }
    return {
      userId: row.userId,
      email: lockedRow.email,
      role: updatedRole,
      status: "active",
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
    };
  } catch (error) {
    try {
      await client.query("ROLLBACK");
    } catch {
      // Ignore rollback errors.
    }
    throw error;
  } finally {
    client.release();
  }
}
