import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";
import {
  MOCK_GEMINI_API_KEY,
  TEST_BUSINESS_A,
  TEST_BUSINESS_B,
} from "./fixtures/constants.js";
import {
  assertTestDatabaseAllowed,
  getTestDatabaseUrl,
} from "./helpers/db.js";
import { applyTestEnv } from "./helpers/env.js";

const backendRoot = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "..",
);

async function tableExists(
  client: pg.Client,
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

async function ensureSchema(client: pg.Client): Promise<void> {
  const required = ["businesses", "documents", "document_chunks"] as const;
  const missing: string[] = [];
  for (const table of required) {
    if (!(await tableExists(client, table))) {
      missing.push(table);
    }
  }

  if (missing.length === 0) {
    await client.query("CREATE EXTENSION IF NOT EXISTS vector");
    return;
  }

  const migrationPath = path.join(
    backendRoot,
    "migrations",
    "001_initial_schema.sql",
  );
  const sql = readFileSync(migrationPath, "utf8");
  try {
    await client.query(sql);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    throw new Error(
      `Failed to apply ${migrationPath} (missing tables: ${missing.join(", ")}): ${message}`,
    );
  }

  for (const table of required) {
    if (!(await tableExists(client, table))) {
      throw new Error(
        `Schema init incomplete: public.${table} is still missing after migration.`,
      );
    }
  }
}

async function ensureBusinesses(client: pg.Client): Promise<void> {
  await client.query(
    `INSERT INTO businesses (id, name, slug)
     VALUES
       ($1, 'Acme Test', 'acme-test'),
       ($2, 'Other Co', 'other-co')
     ON CONFLICT (id) DO NOTHING`,
    [TEST_BUSINESS_A, TEST_BUSINESS_B],
  );
}

export default async function globalSetup(): Promise<void> {
  applyTestEnv();

  const databaseUrl = getTestDatabaseUrl();
  const identity = assertTestDatabaseAllowed(databaseUrl);

  process.env.TEST_DATABASE_URL = databaseUrl;
  process.env.DATABASE_URL = databaseUrl;
  process.env.GEMINI_API_KEY =
    process.env.GEMINI_API_KEY?.trim() || MOCK_GEMINI_API_KEY;
  process.env.NODE_ENV = "test";

  const client = new pg.Client({
    connectionString: databaseUrl,
    connectionTimeoutMillis: 15_000,
    ssl: { rejectUnauthorized: true },
  });

  try {
    await client.connect();
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    throw new Error(
      [
        "Playwright Neon test database is unavailable.",
        `endpoint=${identity.endpointId}`,
        "Confirm the playwright-tests branch is ready and TEST_DATABASE_URL in backend/.env.test.local is correct.",
        `Details: ${message}`,
      ].join(" "),
    );
  }

  try {
    await ensureSchema(client);
    await ensureBusinesses(client);
    await client.query(
      "TRUNCATE document_chunks, documents RESTART IDENTITY CASCADE",
    );
  } finally {
    await client.end();
  }
}
