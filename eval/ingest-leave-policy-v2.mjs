/**
 * Ingest leave-policy-v2.pdf into EVAL business only.
 * Does NOT delete or re-ingest Phase 1 PDFs.
 * Neon playwright-tests (ep-falling-cherry-a136qx2r) + real Gemini embeddings.
 */
import { createRequire } from "node:module";
import { mkdirSync, readFileSync, writeFileSync, existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, "..");
const backendRoot = path.join(repoRoot, "backend");
const requireFromBackend = createRequire(path.join(backendRoot, "package.json"));
const pg = requireFromBackend("pg");

const EVAL_BUSINESS_ID = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const REQUIRED_ENDPOINT = "ep-falling-cherry-a136qx2r";
const FORBIDDEN_ENDPOINT = "ep-restless-paper";
const FILENAME = "leave-policy-v2.pdf";
const BODY =
  "AcmeLeavePolicy AnnualLeaveAllowance is twenty two days per calendar year.";

function loadEnv(filePath) {
  if (!existsSync(filePath)) {
    return {};
  }
  const out = {};
  for (const line of readFileSync(filePath, "utf8").split("\n")) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) {
      continue;
    }
    const eq = trimmed.indexOf("=");
    if (eq <= 0) {
      continue;
    }
    let value = trimmed.slice(eq + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    out[trimmed.slice(0, eq).trim()] = value;
  }
  return out;
}

function endpointIdFromUrl(rawUrl) {
  const url = new URL(rawUrl);
  return url.hostname.toLowerCase().split(".")[0]?.replace(/-pooler$/, "") ?? "";
}

function ensureVerifyFull(rawUrl) {
  const url = new URL(rawUrl);
  url.searchParams.set("sslmode", "verify-full");
  return url.toString();
}

async function main() {
  if (process.env.NODE_OPTIONS?.includes("mocks/register")) {
    throw new Error("Refuse ingest while Gemini mocks are loaded");
  }

  const testEnv = loadEnv(path.join(backendRoot, ".env.test.local"));
  const prodEnv = loadEnv(path.join(backendRoot, ".env"));
  const testDatabaseUrl = testEnv.TEST_DATABASE_URL?.trim();
  if (!testDatabaseUrl) {
    throw new Error("TEST_DATABASE_URL missing");
  }

  const endpoint = endpointIdFromUrl(testDatabaseUrl);
  if (endpoint !== REQUIRED_ENDPOINT) {
    throw new Error(`Unexpected endpoint ${endpoint}`);
  }
  if (endpoint.startsWith(FORBIDDEN_ENDPOINT)) {
    throw new Error("Production endpoint refused");
  }
  if (prodEnv.DATABASE_URL?.trim()) {
    const prodEndpoint = endpointIdFromUrl(prodEnv.DATABASE_URL.trim());
    if (prodEndpoint === endpoint) {
      throw new Error("TEST_DATABASE_URL matches production DATABASE_URL endpoint");
    }
  }

  const key = prodEnv.GEMINI_API_KEY?.trim();
  if (!key || key.length < 30) {
    throw new Error("Real GEMINI_API_KEY required");
  }

  const databaseUrl = ensureVerifyFull(testDatabaseUrl);
  process.env.DATABASE_URL = databaseUrl;
  process.env.GEMINI_API_KEY = key;
  process.env.GEMINI_EMBEDDING_MODEL =
    prodEnv.GEMINI_EMBEDDING_MODEL?.trim() || "gemini-embedding-001";
  process.env.GEMINI_EMBEDDING_DIMENSIONS =
    prodEnv.GEMINI_EMBEDDING_DIMENSIONS?.trim() || "768";

  const client = new pg.Client({
    connectionString: databaseUrl,
    ssl: { rejectUnauthorized: true },
  });
  await client.connect();
  try {
    const business = await client.query(
      "SELECT id FROM businesses WHERE id = $1",
      [EVAL_BUSINESS_ID],
    );
    if ((business.rowCount ?? 0) === 0) {
      throw new Error(`EVAL business ${EVAL_BUSINESS_ID} not found`);
    }

    const phase1 = await client.query(
      `SELECT filename, status FROM documents
       WHERE business_id = $1
         AND filename = ANY($2::text[])
       ORDER BY filename`,
      [
        EVAL_BUSINESS_ID,
        ["leave-policy.pdf", "internet-allowance.pdf", "cafeteria-menu.pdf"],
      ],
    );
    const readyPhase1 = phase1.rows
      .filter((row) => row.status === "ready")
      .map((row) => row.filename);
    for (const name of [
      "leave-policy.pdf",
      "internet-allowance.pdf",
      "cafeteria-menu.pdf",
    ]) {
      if (!readyPhase1.includes(name)) {
        throw new Error(
          `Phase 1 document missing or not ready: ${name}. Found ready: ${readyPhase1.join(", ") || "(none)"}`,
        );
      }
    }

    // Replace only leave-policy-v2 if a prior copy exists; never touch Phase 1 rows.
    const existingV2 = await client.query(
      `SELECT id FROM documents
       WHERE business_id = $1 AND filename = $2`,
      [EVAL_BUSINESS_ID, FILENAME],
    );
    for (const row of existingV2.rows) {
      await client.query(`DELETE FROM document_chunks WHERE document_id = $1`, [
        row.id,
      ]);
      await client.query(`DELETE FROM documents WHERE id = $1`, [row.id]);
    }

    console.log(
      JSON.stringify({
        preflight: "ok",
        endpointId: endpoint,
        evalBusinessId: EVAL_BUSINESS_ID,
        phase1Ready: readyPhase1,
        replacedPriorLeaveV2: existingV2.rowCount > 0,
      }),
    );
  } finally {
    await client.end();
  }

  const { createSelectablePdf } = await import(
    pathToFileURL(path.join(backendRoot, "tests/helpers/pdf.ts")).href
  );
  const { ingestDocument } = await import(
    pathToFileURL(path.join(backendRoot, "src/services/ingestDocument.ts")).href
  );

  const fixturesDir = path.join(repoRoot, "eval", "fixtures");
  mkdirSync(fixturesDir, { recursive: true });
  const buf = createSelectablePdf(BODY);
  writeFileSync(path.join(fixturesDir, FILENAME), buf);

  const result = await ingestDocument({
    businessId: EVAL_BUSINESS_ID,
    filename: FILENAME,
    fileType: "application/pdf",
    data: buf,
  });

  console.log(
    JSON.stringify({
      ingested: FILENAME,
      documentId: result.documentId,
      chunkCount: result.chunkCount,
      status: result.status,
      body: BODY,
    }),
  );
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
