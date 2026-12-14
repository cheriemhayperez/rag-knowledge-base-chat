import path from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig } from "@playwright/test";
import { applyTestEnv } from "./tests/helpers/env.js";

const geminiMockImport = `--import ${path.join(
  path.dirname(fileURLToPath(import.meta.url)),
  "tests/mocks/register.mjs",
)}`;
if (!process.env.NODE_OPTIONS?.includes("tests/mocks/register.mjs")) {
  process.env.NODE_OPTIONS = [process.env.NODE_OPTIONS, geminiMockImport]
    .filter(Boolean)
    .join(" ");
}

applyTestEnv();

export default defineConfig({
  testDir: "./tests",
  testMatch: "**/*.spec.ts",
  globalSetup: "./tests/global-setup.ts",
  fullyParallel: false,
  workers: 1,
  timeout: 60_000,
  expect: {
    timeout: 10_000,
  },
  reporter: [["list"]],
  projects: [
    { name: "unit", testMatch: "unit/**/*.spec.ts" },
    { name: "service", testMatch: "service/**/*.spec.ts" },
    { name: "api", testMatch: "api/**/*.spec.ts" },
  ],
});
