import type { PoolClient } from "pg";
import { pool } from "../config/database.js";
import type {
  ProvisionBusinessWithOwnerInput,
  ProvisionBusinessWithOwnerResult,
  ProvisionedBusiness,
  ProvisionedOwner,
  ProvisionedOwnerMembership,
  BusinessRow,
} from "../types/business.js";
import type {
  UserRow,
} from "../types/user.js";

export type {
  ProvisionBusinessWithOwnerInput,
  ProvisionBusinessWithOwnerResult,
  ProvisionedBusiness,
  ProvisionedOwner,
  ProvisionedOwnerMembership,
};

const OWNER_ROLE = "owner" as const;
const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export class BusinessProvisionError extends Error {
  readonly statusCode: number;

  constructor(message: string, statusCode: number) {
    super(message);
    this.name = "BusinessProvisionError";
    this.statusCode = statusCode;
  }
}

function isUniqueViolation(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error as { code?: string }).code === "23505"
  );
}

function uniqueViolationHint(error: unknown): string {
  if (typeof error !== "object" || error === null) {
    return "";
  }
  const record = error as { constraint?: unknown; detail?: unknown };
  const constraint =
    typeof record.constraint === "string" ? record.constraint : "";
  const detail = typeof record.detail === "string" ? record.detail : "";
  return `${constraint} ${detail}`.toLowerCase();
}

function normalizeName(value: string): string {
  const name = value.trim();
  if (!name) {
    throw new BusinessProvisionError("Business name is required", 400);
  }
  return name;
}

function normalizeSlug(value: string): string {
  const slug = value.trim().toLowerCase();
  if (!slug) {
    throw new BusinessProvisionError("Business slug is required", 400);
  }
  if (!SLUG_RE.test(slug)) {
    throw new BusinessProvisionError("Business slug is invalid", 400);
  }
  return slug;
}

function normalizeAuth0Sub(value: string): string {
  const auth0Sub = value.trim();
  if (!auth0Sub) {
    throw new BusinessProvisionError("auth0 sub is required", 400);
  }
  return auth0Sub;
}

function normalizeEmail(value: string | null | undefined): string | null {
  if (typeof value !== "string") {
    return null;
  }
  const email = value.trim();
  return email.length > 0 ? email : null;
}

function toOwnerUser(row: UserRow): ProvisionedOwner {
  if (row.status !== "active") {
    throw new BusinessProvisionError("User account is not active", 403);
  }
  return {
    id: row.id,
    auth0Sub: row.auth0Sub,
    email: row.email,
  };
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
  email: string | null,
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
      throw new BusinessProvisionError(
        "Failed to resolve user after conflict",
        500,
      );
    }
    return existing;
  }
}

function throwForUniqueViolation(error: unknown): never {
  const hint = uniqueViolationHint(error);
  if (hint.includes("slug")) {
    throw new BusinessProvisionError("Business slug already exists", 409);
  }
  if (
    hint.includes("one_user") ||
    hint.includes("business_memberships")
  ) {
    throw new BusinessProvisionError(
      "User already belongs to another company",
      409,
    );
  }
  throw new BusinessProvisionError("Business could not be provisioned", 409);
}

/**
 * Create a business and its first owner in one transaction.
 * The membership role is always owner.
 */
export async function provisionBusinessWithOwner(
  input: ProvisionBusinessWithOwnerInput,
): Promise<ProvisionBusinessWithOwnerResult> {
  const name = normalizeName(input.name);
  const slug = normalizeSlug(input.slug);
  const auth0Sub = normalizeAuth0Sub(input.auth0Sub);
  const email = normalizeEmail(input.email);

  const client = await pool.connect();
  try {
    await client.query("BEGIN");

    let userRow = await findUserByAuth0SubForUpdate(client, auth0Sub);
    if (!userRow) {
      userRow = await createUserInTx(client, auth0Sub, email);
    }
    if (userRow.status === "disabled") {
      throw new BusinessProvisionError("User account is disabled", 403);
    }
    const user = toOwnerUser(userRow);

    const membershipLocked = await client.query<{ id: string }>(
      `SELECT id
       FROM business_memberships
       WHERE user_id = $1
       FOR UPDATE`,
      [user.id],
    );
    if ((membershipLocked.rowCount ?? 0) > 0) {
      throw new BusinessProvisionError(
        "User already belongs to another company",
        409,
      );
    }

    let business: ProvisionedBusiness;
    try {
      const inserted = await client.query<BusinessRow>(
        `INSERT INTO businesses (name, slug)
         VALUES ($1, $2)
         RETURNING id, name, slug`,
        [name, slug],
      );
      business = inserted.rows[0]!;
    } catch (error) {
      if (isUniqueViolation(error)) {
        throwForUniqueViolation(error);
      }
      throw error;
    }

    try {
      await client.query(
        `INSERT INTO business_memberships (user_id, business_id, role, status)
         VALUES ($1, $2, $3, 'active')`,
        [user.id, business.id, OWNER_ROLE],
      );
    } catch (error) {
      if (isUniqueViolation(error)) {
        throwForUniqueViolation(error);
      }
      throw error;
    }

    await client.query("COMMIT");
    return {
      business,
      user,
      membership: {
        userId: user.id,
        businessId: business.id,
        role: OWNER_ROLE,
      },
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
