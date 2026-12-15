import { pool } from "../config/database.js";
import type { BusinessMembership } from "../types/auth.js";
import type { ResolveBusinessResult, MembershipRow } from "../types/business.js";

export type { ResolveBusinessResult };
import { UUID_RE } from "../utils/uuid.js";

function toMembership(row: MembershipRow): BusinessMembership | null {
  if (
    row.role !== "owner" &&
    row.role !== "admin" &&
    row.role !== "member"
  ) {
    return null;
  }
  return {
    businessId: row.businessId,
    role: row.role,
  };
}

/** Active memberships only — revoked rows never grant access. */
export async function listActiveMembershipsForUser(
  userId: string,
): Promise<BusinessMembership[]> {
  const result = await pool.query<MembershipRow>(
    `SELECT business_id AS "businessId", role
     FROM business_memberships
     WHERE user_id = $1
       AND status = 'active'
     ORDER BY created_at ASC`,
    [userId],
  );
  return result.rows
    .map(toMembership)
    .filter((row): row is BusinessMembership => row !== null);
}


export async function hasAnyMembershipForUser(
  userId: string,
): Promise<boolean> {
  const result = await pool.query(
    `SELECT 1
     FROM business_memberships
     WHERE user_id = $1
     LIMIT 1`,
    [userId],
  );
  return (result.rowCount ?? 0) > 0;
}

export function resolveAuthorizedBusiness(
  memberships: BusinessMembership[],
  requestedBusinessId: string | undefined,
): ResolveBusinessResult {
  if (memberships.length === 0) {
    return {
      ok: false,
      statusCode: 403,
      error: "No business membership",
    };
  }

  if (memberships.length > 1) {
    return {
      ok: false,
      statusCode: 403,
      error: "Invalid membership state",
    };
  }

  const only = memberships[0]!;
  if (
    requestedBusinessId &&
    requestedBusinessId.trim() &&
    requestedBusinessId.trim() !== only.businessId
  ) {
    return {
      ok: false,
      statusCode: 403,
      error: "Forbidden",
    };
  }
  if (
    requestedBusinessId &&
    requestedBusinessId.trim() &&
    !UUID_RE.test(requestedBusinessId.trim())
  ) {
    return {
      ok: false,
      statusCode: 403,
      error: "Forbidden",
    };
  }
  return {
    ok: true,
    businessId: only.businessId,
    role: only.role,
  };
}

/** Optional client hint. Tenant is the sole membership; a mismatch is 403. */
export function readRequestedBusinessId(req: {
  header(name: string): string | undefined;
  query: Record<string, unknown>;
  body?: unknown;
}): string | undefined {
  const fromHeader = req.header("x-business-id")?.trim();
  if (fromHeader) {
    return fromHeader;
  }

  const queryValue = req.query.businessId;
  if (typeof queryValue === "string" && queryValue.trim()) {
    return queryValue.trim();
  }

  if (req.body && typeof req.body === "object" && !Array.isArray(req.body)) {
    const bodyValue = (req.body as Record<string, unknown>).businessId;
    if (typeof bodyValue === "string" && bodyValue.trim()) {
      return bodyValue.trim();
    }
  }

  return undefined;
}
