import path from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";
import {
  DEFAULT_TEST_NEON_ENDPOINT_ALLOWLIST,
  TEST_BUSINESS_A,
  TEST_BUSINESS_B,
  TEST_BUSINESS_UM,
} from "../fixtures/constants.js";
import {
  assertAllowedTestDatabase,
  ensureVerifyFullSslMode,
  readDatabaseUrlFromEnvFile,
} from "./db-identity.js";

export { TEST_BUSINESS_A, TEST_BUSINESS_B, TEST_BUSINESS_UM };

const backendRoot = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../..",
);

export function getEndpointAllowlist(): string[] {
  const fromEnv = process.env.TEST_NEON_ENDPOINT_ALLOWLIST?.trim();
  if (fromEnv) {
    return fromEnv.split(",").map((part) => part.trim()).filter(Boolean);
  }
  return [DEFAULT_TEST_NEON_ENDPOINT_ALLOWLIST];
}

export function getProductionDatabaseUrl(): string | undefined {
  return (
    process.env.PRODUCTION_DATABASE_URL?.trim() ||
    readDatabaseUrlFromEnvFile(path.join(backendRoot, ".env"))
  );
}

export function getTestDatabaseUrl(): string {
  const fromEnv = process.env.TEST_DATABASE_URL?.trim();
  if (!fromEnv) {
    throw new Error(
      "TEST_DATABASE_URL is required. Set it to the dedicated Neon playwright-tests branch URL in backend/.env.test.local (see tests/README.md).",
    );
  }
  return ensureVerifyFullSslMode(fromEnv);
}

export function assertTestDatabaseAllowed(url = getTestDatabaseUrl()) {
  return assertAllowedTestDatabase({
    testDatabaseUrl: url,
    productionDatabaseUrl: getProductionDatabaseUrl(),
    endpointAllowlist: getEndpointAllowlist(),
  });
}

async function withAllowedTestClient<T>(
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

export async function resetDocumentTables(): Promise<void> {
  await withAllowedTestClient(async (client) => {
    await client.query(
      "TRUNCATE document_chunks, documents RESTART IDENTITY CASCADE",
    );
  });
}

export async function countChunksForBusiness(
  businessId: string,
): Promise<number> {
  return withAllowedTestClient(async (client) => {
    const result = await client.query<{ count: string }>(
      "SELECT COUNT(*)::text AS count FROM document_chunks WHERE business_id = $1",
      [businessId],
    );
    return Number(result.rows[0]?.count ?? 0);
  });
}
