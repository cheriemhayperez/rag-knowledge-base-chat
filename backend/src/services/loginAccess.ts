import { pool } from "../config/database.js";
import { findUserByAuth0Sub } from "./users.js";
import { listActiveMembershipsForUser } from "./memberships.js";
import { normalizeInvitationEmail } from "../utils/invitationToken.js";

export type LoginAccessDecision =
  | {
      allow: true;
      reason: "active_membership" | "pending_invitation";
    }
  | {
      allow: false;
      reason:
        | "disabled"
        | "revoked"
        | "no_membership"
        | "invalid_subject"
        | "error";
      message: string;
    };

/**
 * Auth0 Post-Login membership gate.
 * Identity is Auth0 `sub` only. Email is used solely to detect a pending
 * invitation for onboarding users who are not yet members.
 */
export async function evaluateLoginAccess(options: {
  auth0Sub: string;
  email?: string | null;
}): Promise<LoginAccessDecision> {
  const auth0Sub = options.auth0Sub?.trim() ?? "";
  if (!auth0Sub) {
    return {
      allow: false,
      reason: "invalid_subject",
      message: "Access denied.",
    };
  }

  try {
    const user = await findUserByAuth0Sub(auth0Sub);

    if (user && user.status === "disabled") {
      return {
        allow: false,
        reason: "disabled",
        message: "Access denied.",
      };
    }

    if (user && user.status !== "active") {
      return {
        allow: false,
        reason: "disabled",
        message: "Access denied.",
      };
    }

    if (user) {
      const active = await listActiveMembershipsForUser(user.id);
      if (active.length > 0) {
        return { allow: true, reason: "active_membership" };
      }

      const anyMembership = await pool.query<{ status: string }>(
        `SELECT status
         FROM business_memberships
         WHERE user_id = $1
         LIMIT 1`,
        [user.id],
      );
      if ((anyMembership.rowCount ?? 0) > 0) {
        return {
          allow: false,
          reason: "revoked",
          message: "Access denied.",
        };
      }
    }

    // No active membership (and no revoked row): allow only when a pending
    // invitation exists for the Auth0 email (onboarding / invite accept).
    const emailNormalized = options.email
      ? normalizeInvitationEmail(options.email)
      : "";
    if (emailNormalized && (await hasPendingInvitation(emailNormalized))) {
      return { allow: true, reason: "pending_invitation" };
    }

    return {
      allow: false,
      reason: "no_membership",
      message: "Access denied.",
    };
  } catch {
    return {
      allow: false,
      reason: "error",
      message: "Access denied.",
    };
  }
}

async function hasPendingInvitation(emailNormalized: string): Promise<boolean> {
  const result = await pool.query<{ id: string }>(
    `SELECT id
     FROM invitations
     WHERE email_normalized = $1
       AND status = 'pending'
       AND expires_at > now()
     LIMIT 1`,
    [emailNormalized],
  );
  return (result.rowCount ?? 0) > 0;
}
