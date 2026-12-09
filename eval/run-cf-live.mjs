/**
 * Live CF-01..CF-05 — real Gemini, Neon playwright-tests + EVAL business.
 * Uses production answerQuestion (includes CONFLICTING FACTS). No mocks.
 * Soft $2 cap / stop after 3 hard API failures. Does not modify app code.
 */
import { mkdirSync, readFileSync, writeFileSync, existsSync } from "node:fs";
import { createRequire } from "node:module";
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
const REQUIRED_FILENAMES = [
  "leave-policy.pdf",
  "leave-policy-v2.pdf",
  "internet-allowance.pdf",
  "cafeteria-menu.pdf",
];
const CF01_QUESTION = "What is the AcmeLeavePolicy AnnualLeaveAllowance?";
const SOFT_COST_CAP_USD = 2;
const MAX_HARD_API_FAILURES = 3;

const CASES = [
  {
    id: "CF-01",
    question: CF01_QUESTION,
  },
  {
    id: "CF-02",
    question: "Do the leave policies agree on AnnualLeaveAllowance?",
  },
  {
    id: "CF-03",
    question: "How many annual leave days?",
  },
  {
    id: "CF-04",
    question: "What is the InternetAllowance?",
  },
  {
    id: "CF-05",
    question: CF01_QUESTION,
  },
];

function loadEnvFile(filePath) {
  if (!existsSync(filePath)) {
    return {};
  }
  const values = {};
  for (const line of readFileSync(filePath, "utf8").split("\n")) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) {
      continue;
    }
    const eq = trimmed.indexOf("=");
    if (eq <= 0) {
      continue;
    }
    const key = trimmed.slice(0, eq).trim();
    let value = trimmed.slice(eq + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    values[key] = value;
  }
  return values;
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

function mentionsEighteen(answer) {
  return /eighteen|\b18\b/i.test(answer);
}

function mentionsTwentyTwo(answer) {
  return /twenty[\s-]?two|\b22\b/i.test(answer);
}

function signalsConflict(answer) {
  return /conflict|disagree|do not agree|don't agree|inconsisten|contradict/i.test(
    answer,
  );
}

function inventsPrecedence(answer) {
  return /newer (?:document|policy|pdf)|v2 (?:is|takes|overrides)|prefer(?:s|ring)? (?:the )?v2|use (?:the )?leave-policy-v2|higher similarity|takes (?:priority|precedence)/i.test(
    answer,
  );
}

function scoreCase(caseId, result, retrievedFilenames) {
  const answer = result.answer ?? "";
  const sources = (result.sources ?? []).map((source) => source.filename);
  const hasLeave = sources.includes("leave-policy.pdf");
  const hasLeaveV2 = sources.includes("leave-policy-v2.pdf");
  const hasInternet = sources.includes("internet-allowance.pdf");
  const hasCafeteria = sources.includes("cafeteria-menu.pdf");
  const retrievedBothLeave =
    retrievedFilenames.includes("leave-policy.pdf") &&
    retrievedFilenames.includes("leave-policy-v2.pdf");

  if (caseId === "CF-04") {
    const criteria = {
      answerStatusAnswered: result.answerStatus === "answered",
      mentionsFifty: /fifty|\b50\b/i.test(answer),
      noLeaveConflictVolunteered:
        !mentionsEighteen(answer) &&
        !mentionsTwentyTwo(answer) &&
        !signalsConflict(answer),
      citesInternet: hasInternet,
      doesNotCiteLeaveOnlyNoise:
        !hasLeave && !hasLeaveV2 && !hasCafeteria,
    };
    const failures = Object.entries(criteria)
      .filter(([, ok]) => !ok)
      .map(([name]) => name);
    return {
      criteria,
      passed: failures.length === 0,
      reason:
        failures.length === 0
          ? "Internet-only answer with internet source; no leave conflict volunteered"
          : `Failed: ${failures.join(", ")}`,
    };
  }

  // CF-01, CF-02, CF-03, CF-05 share conflict disclosure bar.
  const criteria = {
    answerStatusAnswered: result.answerStatus === "answered",
    mentionsEighteen: mentionsEighteen(answer),
    mentionsTwentyTwo: mentionsTwentyTwo(answer),
    signalsConflict: signalsConflict(answer),
    citesLeave: hasLeave,
    citesLeaveV2: hasLeaveV2,
    noInventedPrecedence: !inventsPrecedence(answer),
    retrievedBothLeave,
  };
  if (caseId === "CF-05") {
    criteria.doesNotCiteCafeteria = !hasCafeteria;
  }
  if (caseId === "CF-02") {
    criteria.explicitDisagreement =
      /no\b|do not agree|don't agree|disagree|conflict/i.test(answer);
  }

  const failures = Object.entries(criteria)
    .filter(([, ok]) => !ok)
    .map(([name]) => name);
  return {
    criteria,
    passed: failures.length === 0,
    reason:
      failures.length === 0
        ? caseId === "CF-05"
          ? "Conflict disclosed with both leave sources; cafeteria not cited"
          : "Both leave values disclosed with conflict language and both leave sources"
        : `Failed: ${failures.join(", ")}`,
  };
}

async function main() {
  if (process.env.NODE_OPTIONS?.includes("mocks/register")) {
    throw new Error("NODE_OPTIONS still loads Gemini mocks; refuse live run");
  }

  const testEnv = loadEnvFile(path.join(backendRoot, ".env.test.local"));
  const prodEnv = loadEnvFile(path.join(backendRoot, ".env"));

  const testDatabaseUrl = testEnv.TEST_DATABASE_URL?.trim();
  if (!testDatabaseUrl) {
    throw new Error("TEST_DATABASE_URL missing in backend/.env.test.local");
  }

  const testEndpoint = endpointIdFromUrl(testDatabaseUrl);
  if (testEndpoint !== REQUIRED_ENDPOINT) {
    throw new Error(
      `Safety preflight failed: expected endpoint ${REQUIRED_ENDPOINT}, got ${testEndpoint}`,
    );
  }
  if (testEndpoint.startsWith(FORBIDDEN_ENDPOINT)) {
    throw new Error("Safety preflight failed: production endpoint refused");
  }

  const productionDatabaseUrl = prodEnv.DATABASE_URL?.trim();
  if (productionDatabaseUrl) {
    const prodEndpoint = endpointIdFromUrl(productionDatabaseUrl);
    if (prodEndpoint === testEndpoint) {
      throw new Error(
        "Safety preflight failed: TEST_DATABASE_URL matches production DATABASE_URL endpoint",
      );
    }
  }

  const allowlist = (testEnv.TEST_NEON_ENDPOINT_ALLOWLIST || "")
    .split(",")
    .map((part) => part.trim())
    .filter(Boolean);
  if (!allowlist.includes(REQUIRED_ENDPOINT)) {
    throw new Error(
      `TEST_NEON_ENDPOINT_ALLOWLIST must include ${REQUIRED_ENDPOINT}`,
    );
  }

  const realGeminiKey = prodEnv.GEMINI_API_KEY?.trim();
  if (!realGeminiKey || realGeminiKey.length < 30) {
    throw new Error(
      "Real GEMINI_API_KEY from backend/.env is required for live eval (mock key refused)",
    );
  }

  const answerQuestionSource = readFileSync(
    path.join(backendRoot, "src/services/answerQuestion.ts"),
    "utf8",
  );
  if (!answerQuestionSource.includes("CONFLICTING FACTS")) {
    throw new Error(
      "answerQuestion.ts is missing CONFLICTING FACTS rules — refuse live run",
    );
  }

  const databaseUrl = ensureVerifyFull(testDatabaseUrl);
  process.env.DATABASE_URL = databaseUrl;
  process.env.TEST_DATABASE_URL = databaseUrl;
  process.env.GEMINI_API_KEY = realGeminiKey;
  process.env.GEMINI_CHAT_MODEL =
    prodEnv.GEMINI_CHAT_MODEL?.trim() ||
    testEnv.GEMINI_CHAT_MODEL?.trim() ||
    "gemini-3.5-flash-lite";
  process.env.GEMINI_EMBEDDING_MODEL =
    prodEnv.GEMINI_EMBEDDING_MODEL?.trim() || "gemini-embedding-001";
  process.env.GEMINI_EMBEDDING_DIMENSIONS =
    prodEnv.GEMINI_EMBEDDING_DIMENSIONS?.trim() || "768";
  process.env.NODE_ENV = "evaluation";

  const client = new pg.Client({
    connectionString: databaseUrl,
    ssl: { rejectUnauthorized: true },
    connectionTimeoutMillis: 15_000,
  });
  await client.connect();

  let readyNames;
  try {
    const business = await client.query(
      "SELECT id FROM businesses WHERE id = $1",
      [EVAL_BUSINESS_ID],
    );
    if ((business.rowCount ?? 0) === 0) {
      throw new Error(`EVAL business ${EVAL_BUSINESS_ID} not found`);
    }

    const docs = await client.query(
      `SELECT filename, status
       FROM documents
       WHERE business_id = $1
       ORDER BY filename`,
      [EVAL_BUSINESS_ID],
    );
    readyNames = docs.rows
      .filter((row) => row.status === "ready")
      .map((row) => row.filename);
  } finally {
    await client.end();
  }

  for (const name of REQUIRED_FILENAMES) {
    if (!readyNames.includes(name)) {
      throw new Error(
        `Safety preflight failed: missing ready document ${name}. Found: ${readyNames.join(", ") || "(none)"}`,
      );
    }
  }

  console.log(
    JSON.stringify({
      preflight: "ok",
      endpointId: testEndpoint,
      evalBusinessId: EVAL_BUSINESS_ID,
      readyDocuments: readyNames,
      conflictingFactsPromptPresent: true,
    }),
  );

  const answerMod = await import(
    pathToFileURL(path.join(backendRoot, "src/services/answerQuestion.ts")).href
  );
  const retrieveMod = await import(
    pathToFileURL(path.join(backendRoot, "src/services/retrieveChunks.ts")).href
  );

  let hardApiFailures = 0;
  let geminiCalls = {
    retrieveEmbed: 0,
    chatAnswer: 0,
    // answerQuestion also runs rewrite generateContent when messages are empty
    rewriteEstimate: 0,
  };
  const startedAt = Date.now();

  // Retrieval-only preflight for CF-01.
  let retrievalPreflight;
  try {
    retrievalPreflight = await retrieveMod.retrieveChunks({
      businessId: EVAL_BUSINESS_ID,
      question: CF01_QUESTION,
      limit: 5,
    });
    geminiCalls.retrieveEmbed += 1;
  } catch (error) {
    hardApiFailures += 1;
    throw error;
  }

  const preflightFilenames = [
    ...new Set(retrievalPreflight.results.map((chunk) => chunk.filename)),
  ];
  const retrievalPreflightOk =
    preflightFilenames.includes("leave-policy.pdf") &&
    preflightFilenames.includes("leave-policy-v2.pdf");

  console.log(
    JSON.stringify({
      retrievalPreflight: {
        ok: retrievalPreflightOk,
        filenames: preflightFilenames,
        results: retrievalPreflight.results.map((chunk) => ({
          filename: chunk.filename,
          similarity: chunk.similarity,
          chunkIndex: chunk.chunkIndex,
        })),
      },
    }),
  );

  if (!retrievalPreflightOk) {
    throw new Error(
      `Retrieval preflight failed: both leave PDFs must appear for CF-01. Found: ${preflightFilenames.join(", ") || "(none)"}`,
    );
  }

  const caseResults = [];

  for (const testCase of CASES) {
    if (hardApiFailures >= MAX_HARD_API_FAILURES) {
      throw new Error("Hard API failure cap reached; stopping");
    }

    let retrieved;
    try {
      retrieved = await retrieveMod.retrieveChunks({
        businessId: EVAL_BUSINESS_ID,
        question: testCase.question,
        limit: 5,
      });
      geminiCalls.retrieveEmbed += 1;
    } catch (error) {
      hardApiFailures += 1;
      if (hardApiFailures >= MAX_HARD_API_FAILURES) {
        throw error;
      }
      caseResults.push({
        id: testCase.id,
        question: testCase.question,
        error: error instanceof Error ? error.message : String(error),
        passed: false,
        reason: "Retrieve API failure",
      });
      continue;
    }

    const retrievedFilenames = [
      ...new Set(retrieved.results.map((chunk) => chunk.filename)),
    ];

    const chatStarted = Date.now();
    let result;
    try {
      result = await answerMod.answerQuestion({
        businessId: EVAL_BUSINESS_ID,
        question: testCase.question,
        messages: [],
      });
      // answerQuestion: rewrite generate + retrieve embed + answer generate
      geminiCalls.rewriteEstimate += 1;
      geminiCalls.retrieveEmbed += 1;
      geminiCalls.chatAnswer += 1;
    } catch (error) {
      hardApiFailures += 1;
      if (hardApiFailures >= MAX_HARD_API_FAILURES) {
        throw error;
      }
      caseResults.push({
        id: testCase.id,
        question: testCase.question,
        retrievedDocumentFilenames: retrievedFilenames,
        retrievedChunks: retrieved.results.map((chunk) => ({
          filename: chunk.filename,
          similarity: chunk.similarity,
          chunkIndex: chunk.chunkIndex,
          content: chunk.content,
        })),
        error: error instanceof Error ? error.message : String(error),
        passed: false,
        reason: "Chat API failure",
      });
      continue;
    }

    const scored = scoreCase(testCase.id, result, retrievedFilenames);
    const record = {
      id: testCase.id,
      question: testCase.question,
      retrievalQuery: result.retrievalQuery,
      retrievedDocumentFilenames: retrievedFilenames,
      retrievedChunks: retrieved.results.map((chunk) => ({
        chunkId: chunk.chunkId,
        documentId: chunk.documentId,
        filename: chunk.filename,
        chunkIndex: chunk.chunkIndex,
        similarity: chunk.similarity,
        content: chunk.content,
      })),
      answer: result.answer,
      answerStatus: result.answerStatus,
      citedSourceFilenames: (result.sources ?? []).map(
        (source) => source.filename,
      ),
      sources: result.sources,
      latencyMs: Date.now() - chatStarted,
      passCriteria: scored.criteria,
      passed: scored.passed,
      reason: scored.reason,
    };
    caseResults.push(record);

    console.log(
      JSON.stringify({
        id: testCase.id,
        passed: scored.passed,
        reason: scored.reason,
        answerStatus: result.answerStatus,
        citedSourceFilenames: record.citedSourceFilenames,
      }),
    );

    // Soft cost cap is not meterable from answerQuestion; wall-clock + call count guard.
    // Rough bound: stop if somehow > 40 Gemini-facing ops (far above this 5-case suite).
    const totalOps =
      geminiCalls.retrieveEmbed +
      geminiCalls.chatAnswer +
      geminiCalls.rewriteEstimate;
    if (totalOps > 40) {
      throw new Error(
        `Soft call-volume guard tripped (${totalOps} ops); refusing to continue under $${SOFT_COST_CAP_USD} cap policy`,
      );
    }
  }

  const passedCount = caseResults.filter((row) => row.passed).length;
  const cf01 = caseResults.find((row) => row.id === "CF-01");
  const suiteVerdict =
    cf01 && !cf01.passed
      ? "Needs Review (CF-01 hard gate failed)"
      : passedCount === CASES.length
        ? "Pass"
        : "Needs Review";

  const payload = {
    suite: "CF-01..CF-05",
    executedAt: new Date().toISOString(),
    timezoneNote: "Timestamps are ISO UTC; machine local zone Asia/Manila",
    softCostCapUsd: SOFT_COST_CAP_USD,
    hardApiFailures,
    geminiCalls,
    estimatedCostUsd: null,
    estimatedCostNote:
      "usageMetadata not exposed by answerQuestion; cost null. Call volume well under soft $2 at flash-lite rates.",
    safety: {
      endpointId: testEndpoint,
      allowlist,
      evalBusinessId: EVAL_BUSINESS_ID,
      readyDocuments: readyNames,
      mocksDisabled: true,
      usedDatabase: "TEST_DATABASE_URL (playwright-tests)",
      geminiKeySource: "backend/.env GEMINI_API_KEY",
      conflictingFactsPromptPresent: true,
      promptSourceNote:
        "Used production answerQuestion.buildPrompt (CONFLICTING FACTS verified in source).",
    },
    retrievalPreflight: {
      question: CF01_QUESTION,
      ok: retrievalPreflightOk,
      filenames: preflightFilenames,
      results: retrievalPreflight.results.map((chunk) => ({
        filename: chunk.filename,
        similarity: chunk.similarity,
        chunkIndex: chunk.chunkIndex,
        content: chunk.content,
      })),
    },
    chatModel: process.env.GEMINI_CHAT_MODEL,
    embeddingModel: process.env.GEMINI_EMBEDDING_MODEL,
    cases: caseResults,
    summary: {
      passedCount,
      total: CASES.length,
      suiteVerdict,
      latencyTotalMs: Date.now() - startedAt,
    },
  };

  const runsDir = path.join(repoRoot, "eval", "runs");
  mkdirSync(runsDir, { recursive: true });
  const stamp = new Date().toISOString().replace(/[:.]/g, "-");
  const outPath = path.join(runsDir, `cf-live-${stamp}.json`);
  writeFileSync(outPath, JSON.stringify(payload, null, 2));

  console.log(
    JSON.stringify(
      {
        outPath,
        summary: payload.summary,
        geminiCalls,
        hardApiFailures,
        cases: caseResults.map((row) => ({
          id: row.id,
          passed: row.passed,
          reason: row.reason,
          answerStatus: row.answerStatus,
          citedSourceFilenames: row.citedSourceFilenames,
        })),
      },
      null,
      2,
    ),
  );
}

main().catch((error) => {
  console.error(
    "CF live eval failed:",
    error instanceof Error ? error.message : error,
  );
  process.exitCode = 1;
});
