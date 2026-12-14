import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { MOCK_GEMINI_API_KEY } from "../fixtures/constants.js";
import { assertTestDatabaseAllowed, getTestDatabaseUrl } from "./db.js";

const backendRoot = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../..",
);

function loadEnvFile(filePath: string): void {
  if (!existsSync(filePath)) {
    return;
  }
  const text = readFileSync(filePath, "utf8");
  for (const line of text.split("\n")) {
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
    if (process.env[key] === undefined) {
      process.env[key] = value;
    }
  }
}

export function applyTestEnv(): void {
  loadEnvFile(path.join(backendRoot, ".env.test.local"));
  loadEnvFile(path.join(backendRoot, ".env.test"));

  const databaseUrl = getTestDatabaseUrl();
  assertTestDatabaseAllowed(databaseUrl);

  process.env.DATABASE_URL = databaseUrl;
  process.env.TEST_DATABASE_URL = databaseUrl;
  process.env.GEMINI_API_KEY =
    process.env.GEMINI_API_KEY?.trim() || MOCK_GEMINI_API_KEY;
  process.env.GEMINI_EMBEDDING_MODEL = "gemini-embedding-001";
  process.env.GEMINI_EMBEDDING_DIMENSIONS = "768";
  process.env.GEMINI_CHAT_MODEL =
    process.env.GEMINI_CHAT_MODEL?.trim() || "gemini-3.5-flash-lite";
  process.env.AUTH0_DOMAIN =
    process.env.AUTH0_DOMAIN?.trim() || "knowledgebasechat-test.local";
  process.env.AUTH0_AUDIENCE =
    process.env.AUTH0_AUDIENCE?.trim() || "https://knowledgebasechat-api-test";
  process.env.AUTH0_ISSUER_BASE_URL =
    process.env.AUTH0_ISSUER_BASE_URL?.trim() ||
    "https://knowledgebasechat-test.local/";
  process.env.AUTH0_CLAIM_NAMESPACE =
    process.env.AUTH0_CLAIM_NAMESPACE?.trim() ||
    process.env.AUTH0_AUDIENCE.trim();
  process.env.APP_BASE_URL =
    process.env.APP_BASE_URL?.trim() || "http://127.0.0.1:3000";
  process.env.CORS_ORIGINS =
    process.env.CORS_ORIGINS?.trim() || process.env.APP_BASE_URL;
  process.env.NODE_ENV = "test";
}

applyTestEnv();
