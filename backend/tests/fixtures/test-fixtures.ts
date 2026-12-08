import { test as base, expect } from "@playwright/test";
import "../helpers/env.js";
import { MOCK_GEMINI_API_KEY } from "./constants.js";
import { geminiMock } from "../mocks/state.mjs";
import { resetDocumentTables } from "../helpers/db.js";

export const test = base.extend({
  _isolation: [
    async ({}, use) => {
      geminiMock.reset();
      process.env.GEMINI_API_KEY =
        process.env.GEMINI_API_KEY?.trim() || MOCK_GEMINI_API_KEY;
      await resetDocumentTables();
      await use(undefined);
      geminiMock.reset();
    },
    { auto: true },
  ],
});

export { expect };
