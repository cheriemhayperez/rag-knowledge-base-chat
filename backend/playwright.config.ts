import { defineConfig } from "@playwright/test";
import { applyTestEnv } from "./tests/helpers/env.js";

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
