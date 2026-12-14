import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import type pg from "pg";

const backendRoot = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../..",
);

async function tableExists(
  client: pg.Client | pg.PoolClient,
  tableName: string,
): Promise<boolean> {
  const result = await client.query<{ exists: boolean }>(
    `SELECT EXISTS (
       SELECT 1
       FROM information_schema.tables
       WHERE table_schema = 'public' AND table_name = $1
     ) AS exists`,
    [tableName],
  );
  return Boolean(result.rows[0]?.exists);
}

async function columnExists(
  client: pg.Client | pg.PoolClient,
  tableName: string,
  columnName: string,
): Promise<boolean> {
  const result = await client.query<{ exists: boolean }>(
    `SELECT EXISTS (
       SELECT 1
       FROM information_schema.columns
       WHERE table_schema = 'public'
         AND table_name = $1
         AND column_name = $2
     ) AS exists`,
    [tableName, columnName],
  );
  return Boolean(result.rows[0]?.exists);
}

async function indexExists(
  client: pg.Client | pg.PoolClient,
  indexName: string,
): Promise<boolean> {
  const result = await client.query<{ exists: boolean }>(
    `SELECT EXISTS (
       SELECT 1
       FROM pg_indexes
       WHERE schemaname = 'public' AND indexname = $1
     ) AS exists`,
    [indexName],
  );
  return Boolean(result.rows[0]?.exists);
}

async function constraintExists(
  client: pg.Client | pg.PoolClient,
  tableName: string,
  constraintName: string,
): Promise<boolean> {
  const result = await client.query<{ exists: boolean }>(
    `SELECT EXISTS (
       SELECT 1
       FROM pg_constraint con
       JOIN pg_class rel ON rel.oid = con.conrelid
       JOIN pg_namespace nsp ON nsp.oid = rel.relnamespace
       WHERE nsp.nspname = 'public'
         AND rel.relname = $1
         AND con.conname = $2
     ) AS exists`,
    [tableName, constraintName],
  );
  return Boolean(result.rows[0]?.exists);
}

/**
 * Idempotent upgrade from the older two-role 002 shape to the expanded auth schema.
 * Safe to re-run. Intended for the isolated Playwright Neon branch only.
 */
export async function upgradeExpandedAuthSchema(
  client: pg.Client | pg.PoolClient,
): Promise<void> {
  if (!(await tableExists(client, "users"))) {
    throw new Error(
      "upgradeExpandedAuthSchema requires public.users to already exist",
    );
  }
  if (!(await tableExists(client, "business_memberships"))) {
    throw new Error(
      "upgradeExpandedAuthSchema requires public.business_memberships to already exist",
    );
  }

  if (!(await columnExists(client, "users", "status"))) {
    await client.query(
      `ALTER TABLE users
       ADD COLUMN status text NOT NULL DEFAULT 'active'`,
    );
  }
  if (!(await constraintExists(client, "users", "users_status_check"))) {
    await client.query(
      `ALTER TABLE users
       ADD CONSTRAINT users_status_check
       CHECK (status IN ('active', 'disabled'))`,
    );
  }

  if (!(await columnExists(client, "business_memberships", "status"))) {
    await client.query(
      `ALTER TABLE business_memberships
       ADD COLUMN status text NOT NULL DEFAULT 'active'`,
    );
  }
  if (
    !(await constraintExists(
      client,
      "business_memberships",
      "business_memberships_status_check",
    ))
  ) {
    await client.query(
      `ALTER TABLE business_memberships
       ADD CONSTRAINT business_memberships_status_check
       CHECK (status IN ('active', 'revoked'))`,
    );
  }

  if (!(await columnExists(client, "business_memberships", "updated_at"))) {
    await client.query(
      `ALTER TABLE business_memberships
       ADD COLUMN updated_at timestamptz NOT NULL DEFAULT now()`,
    );
  }

  // Replace narrow role CHECK with owner|admin|member (idempotent).
  const roleCheck = await client.query<{ def: string }>(
    `SELECT pg_get_constraintdef(con.oid) AS def
     FROM pg_constraint con
     JOIN pg_class rel ON rel.oid = con.conrelid
     JOIN pg_namespace nsp ON nsp.oid = rel.relnamespace
     WHERE nsp.nspname = 'public'
       AND rel.relname = 'business_memberships'
       AND con.conname = 'business_memberships_role_check'`,
  );
  const roleDef = roleCheck.rows[0]?.def ?? "";
  const hasAdminRole = roleDef.includes("'admin'");
  if (!hasAdminRole) {
    await client.query(
      `ALTER TABLE business_memberships
       DROP CONSTRAINT IF EXISTS business_memberships_role_check`,
    );
    await client.query(
      `ALTER TABLE business_memberships
       ADD CONSTRAINT business_memberships_role_check
       CHECK (role IN ('owner', 'admin', 'member'))`,
    );
  }

  if (!(await indexExists(client, "idx_business_memberships_business_active"))) {
    await client.query(
      `CREATE INDEX idx_business_memberships_business_active
       ON business_memberships (business_id)
       WHERE status = 'active'`,
    );
  }

  if (!(await tableExists(client, "invitations"))) {
    await client.query(`
      CREATE TABLE invitations (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        business_id uuid NOT NULL REFERENCES businesses (id) ON DELETE CASCADE,
        email text NOT NULL,
        email_normalized text NOT NULL,
        role text NOT NULL CHECK (role IN ('admin', 'member')),
        invited_by_user_id uuid NOT NULL REFERENCES users (id) ON DELETE RESTRICT,
        token_hash text NOT NULL,
        expires_at timestamptz NOT NULL,
        status text NOT NULL DEFAULT 'pending'
          CHECK (status IN ('pending', 'accepted', 'expired', 'revoked')),
        accepted_user_id uuid REFERENCES users (id) ON DELETE SET NULL,
        accepted_at timestamptz,
        accepted_auth0_sub text,
        last_email_error text,
        email_last_sent_at timestamptz,
        created_at timestamptz NOT NULL DEFAULT now(),
        updated_at timestamptz NOT NULL DEFAULT now()
      )
    `);
  }

  if (!(await indexExists(client, "uq_invitations_pending_business_email"))) {
    await client.query(
      `CREATE UNIQUE INDEX uq_invitations_pending_business_email
       ON invitations (business_id, email_normalized)
       WHERE status = 'pending'`,
    );
  }
  if (!(await indexExists(client, "idx_invitations_business_status"))) {
    await client.query(
      `CREATE INDEX idx_invitations_business_status
       ON invitations (business_id, status)`,
    );
  }
  if (!(await indexExists(client, "idx_invitations_token_hash"))) {
    await client.query(
      `CREATE INDEX idx_invitations_token_hash
       ON invitations (token_hash)`,
    );
  }
  if (!(await indexExists(client, "idx_invitations_pending_expires"))) {
    await client.query(
      `CREATE INDEX idx_invitations_pending_expires
       ON invitations (expires_at)
       WHERE status = 'pending'`,
    );
  }
}

export async function applyFreshAuthMigration(
  client: pg.Client | pg.PoolClient,
): Promise<void> {
  const migrationPath = path.join(
    backendRoot,
    "migrations",
    "002_auth_users_memberships.sql",
  );
  const sql = readFileSync(migrationPath, "utf8");
  await client.query(sql);
}

/**
 * Ensure invitation_redeem_sessions from migration 003 (idempotent for test DB).
 */
export async function ensureInvitationRedeemSessionsSchema(
  client: pg.Client | pg.PoolClient,
): Promise<void> {
  if (await tableExists(client, "invitation_redeem_sessions")) {
    return;
  }
  if (!(await tableExists(client, "invitations"))) {
    throw new Error(
      "ensureInvitationRedeemSessionsSchema requires public.invitations",
    );
  }
  const migrationPath = path.join(
    backendRoot,
    "migrations",
    "003_invitation_redeem_sessions.sql",
  );
  const sql = readFileSync(migrationPath, "utf8");
  await client.query(sql);
  if (!(await tableExists(client, "invitation_redeem_sessions"))) {
    throw new Error(
      "invitation_redeem_sessions missing after applying 003_invitation_redeem_sessions.sql",
    );
  }
}

/**
 * Ensure the expanded auth schema on an isolated test database.
 * Fresh DBs get the full 002 file; older two-role DBs get an idempotent upgrade.
 */
export async function ensureExpandedAuthSchema(
  client: pg.Client | pg.PoolClient,
): Promise<void> {
  const hasUsers = await tableExists(client, "users");
  const hasMemberships = await tableExists(client, "business_memberships");

  if (!hasUsers && !hasMemberships) {
    await applyFreshAuthMigration(client);
  } else if (hasUsers && hasMemberships) {
    await upgradeExpandedAuthSchema(client);
  } else {
    throw new Error(
      "Auth schema is partially present (users/business_memberships mismatch). Refusing automatic repair.",
    );
  }

  for (const table of ["users", "business_memberships", "invitations"] as const) {
    if (!(await tableExists(client, table))) {
      throw new Error(
        `Expanded auth schema incomplete: public.${table} is still missing`,
      );
    }
  }

  await ensureInvitationRedeemSessionsSchema(client);
  await ensureOneMembershipPerUserConstraint(client);
}

/**
 * Enforce one company membership row per user (migration 005).
 * Test DB may still hold legacy multi-company rows — keep one per user
 * (prefer active, then oldest) before creating the unique index.
 */
export async function ensureOneMembershipPerUserConstraint(
  client: pg.Client | pg.PoolClient,
): Promise<void> {
  if (!(await tableExists(client, "business_memberships"))) {
    throw new Error(
      "ensureOneMembershipPerUserConstraint requires public.business_memberships",
    );
  }

  await client.query(`
    DELETE FROM business_memberships bm
    WHERE bm.id IN (
      SELECT id
      FROM (
        SELECT id,
               ROW_NUMBER() OVER (
                 PARTITION BY user_id
                 ORDER BY
                   CASE WHEN status = 'active' THEN 0 ELSE 1 END,
                   created_at ASC,
                   id ASC
               ) AS rn
        FROM business_memberships
      ) ranked
      WHERE rn > 1
    )
  `);

  const migrationPath = path.join(
    backendRoot,
    "migrations",
    "005_one_membership_per_user.sql",
  );
  const sql = readFileSync(migrationPath, "utf8");
  try {
    await client.query(sql);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    throw new Error(
      `Failed to apply one-membership-per-user constraint: ${message}`,
    );
  }
}

export async function assertExpandedAuthSchema(
  client: pg.Client | pg.PoolClient,
): Promise<void> {
  const requiredColumns: Record<string, string[]> = {
    users: ["id", "auth0_sub", "email", "status", "created_at", "updated_at"],
    business_memberships: [
      "id",
      "user_id",
      "business_id",
      "role",
      "status",
      "created_at",
      "updated_at",
    ],
    invitations: [
      "id",
      "business_id",
      "email",
      "email_normalized",
      "role",
      "invited_by_user_id",
      "token_hash",
      "expires_at",
      "status",
      "accepted_user_id",
      "accepted_at",
      "accepted_auth0_sub",
      "last_email_error",
      "email_last_sent_at",
      "created_at",
      "updated_at",
    ],
    invitation_redeem_sessions: [
      "id",
      "invitation_id",
      "token_hash",
      "expires_at",
      "consumed_at",
      "revoked_at",
      "created_at",
    ],
  };

  for (const [table, columns] of Object.entries(requiredColumns)) {
    if (!(await tableExists(client, table))) {
      throw new Error(`Missing table public.${table}`);
    }
    for (const column of columns) {
      if (!(await columnExists(client, table, column))) {
        throw new Error(`Missing column public.${table}.${column}`);
      }
    }
  }

  for (const indexName of [
    "idx_business_memberships_business_active",
    "uq_invitations_pending_business_email",
    "idx_invitations_business_status",
    "idx_invitations_token_hash",
    "idx_invitations_pending_expires",
    "idx_invitation_redeem_sessions_invitation_id",
    "idx_invitation_redeem_sessions_active_expires",
  ]) {
    if (!(await indexExists(client, indexName))) {
      throw new Error(`Missing index ${indexName}`);
    }
  }

  const roleCheck = await client.query<{ def: string }>(
    `SELECT pg_get_constraintdef(con.oid) AS def
     FROM pg_constraint con
     JOIN pg_class rel ON rel.oid = con.conrelid
     JOIN pg_namespace nsp ON nsp.oid = rel.relnamespace
     WHERE nsp.nspname = 'public'
       AND rel.relname = 'business_memberships'
       AND con.conname = 'business_memberships_role_check'`,
  );
  const roleDef = roleCheck.rows[0]?.def ?? "";
  if (!roleDef.includes("admin") || !roleDef.includes("owner") || !roleDef.includes("member")) {
    throw new Error(
      `business_memberships_role_check does not allow owner/admin/member: ${roleDef}`,
    );
  }

  const inviteRoleCheck = await client.query<{ def: string }>(
    `SELECT pg_get_constraintdef(con.oid) AS def
     FROM pg_constraint con
     JOIN pg_class rel ON rel.oid = con.conrelid
     JOIN pg_namespace nsp ON nsp.oid = rel.relnamespace
     WHERE nsp.nspname = 'public'
       AND rel.relname = 'invitations'
       AND con.contype = 'c'
       AND pg_get_constraintdef(con.oid) ILIKE '%role%'`,
  );
  const inviteRoleDef = inviteRoleCheck.rows.map((row) => row.def).join(" ");
  if (!inviteRoleDef.includes("admin") || !inviteRoleDef.includes("member")) {
    throw new Error(`invitations role CHECK missing admin/member: ${inviteRoleDef}`);
  }
  if (/\bowner\b/i.test(inviteRoleDef)) {
    throw new Error(`invitations role CHECK must exclude owner: ${inviteRoleDef}`);
  }
}
