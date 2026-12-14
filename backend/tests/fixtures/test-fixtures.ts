import { test as base, expect } from "@playwright/test";
import "../helpers/env.js";
import { MOCK_GEMINI_API_KEY } from "./constants.js";
import { geminiMock } from "../mocks/state.mjs";
import { seedDefaultAuthFixtures } from "../helpers/auth.js";
import { resetDocumentTables } from "../helpers/db.js";
import { invitationEmailMock } from "../helpers/invitation-email-mock.js";
import { setInvitationEmailClientForTests } from "../../src/services/invitationEmail.js";

export const test = base.extend({
  _isolation: [
    async ({}, use) => {
      geminiMock.reset();
      process.env.GEMINI_API_KEY =
        process.env.GEMINI_API_KEY?.trim() || MOCK_GEMINI_API_KEY;
      // Prevent real Resend calls from invitation create/resend in Playwright.
      process.env.APP_BASE_URL =
        process.env.APP_BASE_URL?.trim() || "http://127.0.0.1:3000";
      process.env.RESEND_FROM_EMAIL =
        process.env.RESEND_FROM_EMAIL?.trim() ||
        "KnowledgeBaseChat <onboarding@resend.dev>";
      process.env.RESEND_API_KEY =
        process.env.RESEND_API_KEY?.trim() || "re_test_not_a_real_key";
      invitationEmailMock.reset();
      invitationEmailMock.install();
      await resetDocumentTables();
      await seedDefaultAuthFixtures();
      await use(undefined);
      setInvitationEmailClientForTests(null);
      invitationEmailMock.reset();
      geminiMock.reset();
    },
    { auto: true },
  ],
});

export { expect };
