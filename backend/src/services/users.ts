import { pool } from "../config/database.js";

export type UserStatus = "active" | "disabled";

export type AppUser = {
  id: string;
  auth0Sub: string;
  email: string | null;
  status: UserStatus;
};

type UserRow = {
  id: string;
  auth0Sub: string;
  email: string | null;
  status: string;
};

function toAppUser(row: UserRow): AppUser | null {
  if (row.status !== "active" && row.status !== "disabled") {
    return null;
  }
  return {
    id: row.id,
    auth0Sub: row.auth0Sub,
    email: row.email,
    status: row.status,
  };
}

/**
 * Lookup-only resolution by verified Auth0 subject.
 * Does not create users and does not match on email.
 */
export async function findUserByAuth0Sub(
  auth0Sub: string,
): Promise<AppUser | null> {
  const sub = auth0Sub.trim();
  if (!sub) {
    return null;
  }

  const result = await pool.query<UserRow>(
    `SELECT id,
            auth0_sub AS "auth0Sub",
            email,
            status
     FROM users
     WHERE auth0_sub = $1`,
    [sub],
  );
  if ((result.rowCount ?? 0) === 0) {
    return null;
  }
  return toAppUser(result.rows[0]!);
}

export type ProvisionedUserResult =
  | { ok: true; user: AppUser }
  | { ok: false; statusCode: 401 | 403; error: string };

export async function loadProvisionedUser(
  auth0Sub: string | null | undefined,
): Promise<ProvisionedUserResult> {
  const sub = auth0Sub?.trim() ?? "";
  if (!sub) {
    return { ok: false, statusCode: 401, error: "Unauthorized" };
  }

  const user = await findUserByAuth0Sub(sub);
  if (!user) {
    return { ok: false, statusCode: 403, error: "User is not provisioned" };
  }
  if (user.status !== "active") {
    return { ok: false, statusCode: 403, error: "User is disabled" };
  }
  return { ok: true, user };
}

export async function createUserByAuth0Sub(options: {
  auth0Sub: string;
  email?: string | null;
  status?: UserStatus;
}): Promise<AppUser> {
  const sub = options.auth0Sub.trim();
  if (!sub) {
    throw new Error("auth0 sub is required");
  }
  const email =
    typeof options.email === "string" && options.email.trim().length > 0
      ? options.email.trim()
      : null;
  const status = options.status ?? "active";

  const inserted = await pool.query<UserRow>(
    `INSERT INTO users (auth0_sub, email, status)
     VALUES ($1, $2, $3)
     RETURNING id, auth0_sub AS "auth0Sub", email, status`,
    [sub, email, status],
  );
  const user = toAppUser(inserted.rows[0]!);
  if (!user) {
    throw new Error("Failed to create user");
  }
  return user;
}
