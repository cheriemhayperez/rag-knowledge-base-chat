import { expect, test } from "../fixtures/test-fixtures.js";
import {
  assertExpandedAuthSchema,
  ensureExpandedAuthSchema,
} from "../helpers/auth-schema.js";
import {
  assertTestDatabaseAllowed,
  getTestDatabaseUrl,
} from "../helpers/db.js";
import pg from "pg";
import { TEST_BUSINESS_A } from "../helpers/db.js";

async function withTestClient<T>(
  run: (client: pg.Client) => Promise<T>,
): Promise<T> {
  const url = getTestDatabaseUrl();
  assertTestDatabaseAllowed(url);
  const client = new pg.Client({
    connectionString: url,
    ssl: { rejectUnauthorized: true },
  });
  await client.connect();
  try {
    return await run(client);
  } finally {
    await client.end();
  }
}

test.describe("Expanded auth schema (Playwright test DB only)", () => {
  test("ensuring schema twice is idempotent and complete", async () => {
    await withTestClient(async (client) => {
      await ensureExpandedAuthSchema(client);
      await ensureExpandedAuthSchema(client);
      await assertExpandedAuthSchema(client);
    });
  });

  test("membership role allows admin and invitation role rejects owner", async () => {
    await withTestClient(async (client) => {
      await ensureExpandedAuthSchema(client);

      const user = await client.query<{ id: string }>(
        `INSERT INTO users (auth0_sub, email, status)
         VALUES ($1, $2, 'active')
         ON CONFLICT (auth0_sub) DO UPDATE
           SET email = EXCLUDED.email, updated_at = now()
         RETURNING id`,
        ["auth0|schema-admin-role-check", "schema-admin@example.test"],
      );
      const userId = user.rows[0]!.id;

      await client.query(
        `INSERT INTO business_memberships (user_id, business_id, role, status)
         VALUES ($1, $2, 'admin', 'active')
         ON CONFLICT (user_id, business_id) DO UPDATE
           SET role = 'admin', status = 'active', updated_at = now()`,
        [userId, TEST_BUSINESS_A],
      );

      await expect(
        client.query(
          `INSERT INTO invitations (
             business_id, email, email_normalized, role, invited_by_user_id,
             token_hash, expires_at, status
           ) VALUES ($1, $2, $3, 'owner', $4, $5, now() + interval '1 day', 'pending')`,
          [
            TEST_BUSINESS_A,
            "owner-invite@example.test",
            "owner-invite@example.test",
            userId,
            "schema-test-token-hash-owner",
          ],
        ),
      ).rejects.toThrow(/invitations_role_check|check constraint/i);

      await client.query(
        `DELETE FROM invitations
         WHERE business_id = $1 AND email_normalized = $2`,
        [TEST_BUSINESS_A, "member-invite@example.test"],
      );
      await client.query(
        `INSERT INTO invitations (
           business_id, email, email_normalized, role, invited_by_user_id,
           token_hash, expires_at, status
         ) VALUES ($1, $2, $3, 'member', $4, $5, now() + interval '1 day', 'pending')`,
        [
          TEST_BUSINESS_A,
          "member-invite@example.test",
          "member-invite@example.test",
          userId,
          "schema-test-token-hash-member",
        ],
      );

      // Pending uniqueness: second pending invite same business+email fails.
      await expect(
        client.query(
          `INSERT INTO invitations (
             business_id, email, email_normalized, role, invited_by_user_id,
             token_hash, expires_at, status
           ) VALUES ($1, $2, $3, 'admin', $4, $5, now() + interval '1 day', 'pending')`,
          [
            TEST_BUSINESS_A,
            "member-invite@example.test",
            "member-invite@example.test",
            userId,
            "schema-test-token-hash-member-dup",
          ],
        ),
      ).rejects.toThrow(/uq_invitations_pending_business_email|duplicate key/i);

      await client.query(`DELETE FROM invitations WHERE invited_by_user_id = $1`, [
        userId,
      ]);
      await client.query(`DELETE FROM business_memberships WHERE user_id = $1`, [
        userId,
      ]);
      await client.query(`DELETE FROM users WHERE id = $1`, [userId]);
    });
  });
});
