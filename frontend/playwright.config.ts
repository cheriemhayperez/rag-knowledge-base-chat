import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { defineConfig, devices } from "@playwright/test";
import {
  BACKEND_TEST_API_PORT,
  DEFAULT_TEST_NEON_ENDPOINT_ALLOWLIST,
  FRONTEND_E2E_PORT,
  MOCK_GEMINI_API_KEY,
  TEST_BUSINESS_A,
} from "../backend/tests/fixtures/constants";
import {
  assertAllowedTestDatabase,
  ensureVerifyFullSslMode,
} from "../backend/tests/helpers/db-identity";
import { e2eAuth0Env } from "./tests/helpers/auth-session";

const frontendRoot = process.cwd();
const backendRoot = path.resolve(frontendRoot, "../backend");

function loadEnvFile(filePath: string, target: Record<string, string>): void {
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
    if (target[key] === undefined && process.env[key] === undefined) {
      target[key] = value;
    }
  }
}

function readDatabaseUrlFromEnvFile(filePath: string): string | undefined {
  if (!existsSync(filePath)) {
    return undefined;
  }
  const text = readFileSync(filePath, "utf8");
  const match = text.match(/^DATABASE_URL=(.*)$/m);
  if (!match?.[1]) {
    return undefined;
  }
  return match[1].trim().replace(/^['"]|['"]$/g, "");
}

const loaded: Record<string, string> = {};
loadEnvFile(path.join(backendRoot, ".env.test.local"), loaded);
loadEnvFile(path.join(backendRoot, ".env.test"), loaded);

const rawTestDatabaseUrl =
  process.env.TEST_DATABASE_URL?.trim() || loaded.TEST_DATABASE_URL;
if (!rawTestDatabaseUrl) {
  throw new Error(
    "TEST_DATABASE_URL is required for frontend E2E. Set backend/.env.test.local to the Neon playwright-tests branch URL.",
  );
}
const testDatabaseUrl = ensureVerifyFullSslMode(rawTestDatabaseUrl);

const endpointAllowlist = (
  process.env.TEST_NEON_ENDPOINT_ALLOWLIST?.trim() ||
  loaded.TEST_NEON_ENDPOINT_ALLOWLIST ||
  DEFAULT_TEST_NEON_ENDPOINT_ALLOWLIST
)
  .split(",")
  .map((part) => part.trim())
  .filter(Boolean);

assertAllowedTestDatabase({
  testDatabaseUrl,
  productionDatabaseUrl: readDatabaseUrlFromEnvFile(
    path.join(backendRoot, ".env"),
  ),
  endpointAllowlist,
});

process.env.TEST_DATABASE_URL = testDatabaseUrl;
process.env.TEST_NEON_ENDPOINT_ALLOWLIST = endpointAllowlist.join(",");
process.env.DATABASE_URL = testDatabaseUrl;

export default defineConfig({
  testDir: "./tests",
  testMatch: "**/*.spec.ts",
  globalSetup: "./tests/global-setup.ts",
  fullyParallel: false,
  workers: 1,
  timeout: 90_000,
  expect: { timeout: 15_000 },
  reporter: [["list"]],
  use: {
    ...devices["Desktop Chrome"],
    baseURL: `http://127.0.0.1:${FRONTEND_E2E_PORT}`,
    trace: "on-first-retry",
  },
  projects: [
    { name: "unit", testMatch: "unit/**/*.spec.ts" },
    { name: "e2e", testMatch: "e2e/**/*.spec.ts" },
  ],
  webServer: [
    {
      command:
        "node --import ./tests/mocks/register.mjs --import tsx tests/helpers/server.ts",
      cwd: backendRoot,
      url: `http://127.0.0.1:${BACKEND_TEST_API_PORT}/health`,
      reuseExistingServer: false,
      timeout: 120_000,
      env: {
        ...process.env,
        ...loaded,
        PORT: String(BACKEND_TEST_API_PORT),
        DATABASE_URL: testDatabaseUrl,
        TEST_DATABASE_URL: testDatabaseUrl,
        TEST_NEON_ENDPOINT_ALLOWLIST: endpointAllowlist.join(","),
        GEMINI_API_KEY: MOCK_GEMINI_API_KEY,
        GEMINI_EMBEDDING_MODEL: "gemini-embedding-001",
        GEMINI_EMBEDDING_DIMENSIONS: "768",
        GEMINI_CHAT_MODEL: "gemini-3.5-flash-lite",
        AUTH0_DOMAIN: "knowledgebasechat-test.local",
        AUTH0_AUDIENCE: "https://knowledgebasechat-api-test",
        AUTH0_ISSUER_BASE_URL: "https://knowledgebasechat-test.local/",
        AUTH0_CLAIM_NAMESPACE: "https://knowledgebasechat-api-test",
        APP_BASE_URL: `http://127.0.0.1:${FRONTEND_E2E_PORT}`,
        CORS_ORIGINS: `http://127.0.0.1:${FRONTEND_E2E_PORT}`,
        NODE_ENV: "test",
      },
    },
    {
      command: `npx next dev -p ${FRONTEND_E2E_PORT}`,
      cwd: frontendRoot,
      url: `http://127.0.0.1:${FRONTEND_E2E_PORT}/__next_health`,
      reuseExistingServer: false,
      timeout: 120_000,
      env: {
        ...process.env,
        NEXT_PUBLIC_API_BASE_URL: `http://127.0.0.1:${BACKEND_TEST_API_PORT}`,
        NEXT_PUBLIC_BUSINESS_ID: TEST_BUSINESS_A,
        ...e2eAuth0Env(FRONTEND_E2E_PORT),
      },
    },
  ],
});
