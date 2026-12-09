/**
 * Restore the three Phase 1 synthetic PDFs into the EVAL business on the
 * Neon playwright-tests branch only. Real Gemini embeddings (no mocks).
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

async function main() {
  if (process.env.NODE_OPTIONS?.includes("mocks/register")) {
    throw new Error("Refuse restore while Gemini mocks are loaded");
  }

  const testEnv = loadEnv(path.join(backendRoot, ".env.test.local"));
  const prodEnv = loadEnv(path.join(backendRoot, ".env"));
  const testDatabaseUrl = testEnv.TEST_DATABASE_URL?.trim();
  if (!testDatabaseUrl) {
    throw new Error("TEST_DATABASE_URL missing");
  }
  const url = new URL(testDatabaseUrl);
  url.searchParams.set("sslmode", "verify-full");
  const endpoint = url.hostname.split(".")[0]?.replace(/-pooler$/, "");
  if (endpoint !== REQUIRED_ENDPOINT) {
    throw new Error(`Unexpected endpoint ${endpoint}`);
  }
  const key = prodEnv.GEMINI_API_KEY?.trim();
  if (!key || key.length < 30) {
    throw new Error("Real GEMINI_API_KEY required");
  }

  process.env.DATABASE_URL = url.toString();
  process.env.GEMINI_API_KEY = key;
  process.env.GEMINI_EMBEDDING_MODEL =
    prodEnv.GEMINI_EMBEDDING_MODEL?.trim() || "gemini-embedding-001";
  process.env.GEMINI_EMBEDDING_DIMENSIONS =
    prodEnv.GEMINI_EMBEDDING_DIMENSIONS?.trim() || "768";

  const { createSelectablePdf } = await import(
    pathToFileURL(path.join(backendRoot, "tests/helpers/pdf.ts")).href
  );
  const { ingestDocument } = await import(
    pathToFileURL(path.join(backendRoot, "src/services/ingestDocument.ts")).href
  );

  const fixtures = [
    [
      "leave-policy.pdf",
      "AcmeLeavePolicy AnnualLeaveAllowance is eighteen days per calendar year. Manager notice requires ten business days. MonthlyLeaveAccrual is one point two five days per month. UnusedAnnualLeave may carry over up to five days; remainder is forfeited.",
    ],
    [
      "internet-allowance.pdf",
      "InternetAllowance is fifty US dollars per month. InternetEligibility is full time remote employees only.",
    ],
    [
      "cafeteria-menu.pdf",
      "CafeteriaMenu today serves tomato soup and grilled cheese.",
    ],
  ];

  const fixturesDir = path.join(repoRoot, "eval", "fixtures");
  mkdirSync(fixturesDir, { recursive: true });

  const client = new pg.Client({
    connectionString: process.env.DATABASE_URL,
    ssl: { rejectUnauthorized: true },
  });
  await client.connect();
  try {
    await client.query(
      `INSERT INTO businesses (id, name, slug)
       VALUES ($1, 'Eval Business', 'eval-business')
       ON CONFLICT (id) DO NOTHING`,
      [EVAL_BUSINESS_ID],
    );
    await client.query("DELETE FROM document_chunks WHERE business_id = $1", [
      EVAL_BUSINESS_ID,
    ]);
    await client.query("DELETE FROM documents WHERE business_id = $1", [
      EVAL_BUSINESS_ID,
    ]);
  } finally {
    await client.end();
  }

  for (const [filename, text] of fixtures) {
    const buf = createSelectablePdf(text);
    writeFileSync(path.join(fixturesDir, filename), buf);
    const result = await ingestDocument({
      businessId: EVAL_BUSINESS_ID,
      filename,
      fileType: "application/pdf",
      data: buf,
    });
    console.log(
      JSON.stringify({
        ingested: filename,
        documentId: result.documentId,
        chunkCount: result.chunkCount,
        status: result.status,
      }),
    );
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
