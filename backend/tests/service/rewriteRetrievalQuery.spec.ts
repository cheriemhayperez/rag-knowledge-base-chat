import { expect, test } from "@playwright/test";
import { geminiMock } from "../mocks/state.mjs";
import { MOCK_GEMINI_API_KEY } from "../fixtures/constants.js";
import {
  REWRITE_TASK_MARKER,
  rewriteRetrievalQuery,
} from "../../src/services/rewriteRetrievalQuery.js";

test.describe("rewriteRetrievalQuery", () => {
  test.beforeEach(() => {
    geminiMock.reset();
    process.env.GEMINI_API_KEY =
      process.env.GEMINI_API_KEY?.trim() || MOCK_GEMINI_API_KEY;
  });

  test.afterEach(() => {
    geminiMock.reset();
  });

  test("R01 skips Gemini when messages are empty and returns the original question", async () => {
    const result = await rewriteRetrievalQuery({
      question: "What is the refund policy?",
      messages: [],
    });

    expect(geminiMock.lastGenerateArgs).toBeNull();
    expect(result).toEqual({
      dependsOnHistory: false,
      retrievalQuery: "What is the refund policy?",
      ambiguous: false,
    });
  });

  test("R02 rewrites a normal follow-up into a standalone retrieval query", async () => {
    geminiMock.generateImpl = async () => ({
      text: JSON.stringify({
        dependsOnHistory: true,
        retrievalQuery: "What is the monthly annual leave accrual rate?",
        ambiguous: false,
      }),
    });

    const result = await rewriteRetrievalQuery({
      question: "How much monthly?",
      messages: [
        { role: "user", content: "How many annual leave days?" },
        {
          role: "assistant",
          content: "Employees receive 15 annual leave days per year.",
        },
      ],
    });

    expect(result).toEqual({
      dependsOnHistory: true,
      retrievalQuery: "What is the monthly annual leave accrual rate?",
      ambiguous: false,
    });
    expect(String(geminiMock.lastGenerateArgs?.contents ?? "")).toContain(
      REWRITE_TASK_MARKER,
    );
  });

  test("R03 keeps an independent question without forcing history dependence", async () => {
    geminiMock.generateImpl = async () => ({
      text: JSON.stringify({
        dependsOnHistory: false,
        retrievalQuery: "What is the InternetAllowance?",
        ambiguous: false,
      }),
    });

    const result = await rewriteRetrievalQuery({
      question: "What is the InternetAllowance?",
      messages: [
        { role: "user", content: "How many annual leave days?" },
        { role: "assistant", content: "Eighteen days." },
      ],
    });

    expect(result.dependsOnHistory).toBe(false);
    expect(result.retrievalQuery).toBe("What is the InternetAllowance?");
    expect(result.ambiguous).toBe(false);
  });

  test("R04 accepts an ambiguous rewrite with a best-effort retrieval query", async () => {
    geminiMock.generateImpl = async () => ({
      text: JSON.stringify({
        dependsOnHistory: true,
        retrievalQuery: "What is the allowance amount?",
        ambiguous: true,
      }),
    });

    const result = await rewriteRetrievalQuery({
      question: "What about that?",
      messages: [
        { role: "user", content: "Tell me about leave and internet." },
        { role: "assistant", content: "Leave is eighteen days. Internet is fifty." },
      ],
    });

    expect(result.ambiguous).toBe(true);
    expect(result.dependsOnHistory).toBe(true);
    expect(result.retrievalQuery).toBe("What is the allowance amount?");
  });

  test("R05 falls back to the original question on empty Gemini text", async () => {
    geminiMock.generateImpl = async () => ({ text: "   " });

    const result = await rewriteRetrievalQuery({
      question: "How much monthly?",
      messages: [{ role: "user", content: "Leave days?" }],
    });

    expect(result).toEqual({
      dependsOnHistory: false,
      retrievalQuery: "How much monthly?",
      ambiguous: false,
    });
  });

  test("R06 falls back to the original question on malformed JSON", async () => {
    geminiMock.generateImpl = async () => ({ text: "not-json{" });

    const result = await rewriteRetrievalQuery({
      question: "How much monthly?",
      messages: [{ role: "user", content: "Leave days?" }],
    });

    expect(result.retrievalQuery).toBe("How much monthly?");
    expect(result.dependsOnHistory).toBe(false);
    expect(result.ambiguous).toBe(false);
  });

  test("R07 falls back when retrievalQuery is an empty string", async () => {
    geminiMock.generateImpl = async () => ({
      text: JSON.stringify({
        dependsOnHistory: true,
        retrievalQuery: "   ",
        ambiguous: false,
      }),
    });

    const result = await rewriteRetrievalQuery({
      question: "How much monthly?",
      messages: [{ role: "user", content: "Leave days?" }],
    });

    expect(result.retrievalQuery).toBe("How much monthly?");
  });

  test("R08 falls back on Gemini API errors without throwing", async () => {
    geminiMock.failGenerate = true;

    const result = await rewriteRetrievalQuery({
      question: "How much monthly?",
      messages: [
        { role: "user", content: "How many annual leave days?" },
        { role: "assistant", content: "Fifteen days." },
      ],
    });

    expect(result).toEqual({
      dependsOnHistory: false,
      retrievalQuery: "How much monthly?",
      ambiguous: false,
    });
  });

  test("R09 includes rewrite marker, not-evidence history label, and CURRENT_QUESTION", async () => {
    geminiMock.generateImpl = async (args) => {
      const prompt = String(args?.contents ?? "");
      expect(prompt).toContain(REWRITE_TASK_MARKER);
      expect(prompt).toMatch(/not document evidence/i);
      expect(prompt).toContain("USER: Prior leave question");
      expect(prompt).toContain("ASSISTANT: Eighteen days per year.");
      expect(prompt).toMatch(/CURRENT_QUESTION:\nHow much monthly\?/);
      return {
        text: JSON.stringify({
          dependsOnHistory: true,
          retrievalQuery: "What is the monthly leave accrual?",
          ambiguous: false,
        }),
      };
    };

    await rewriteRetrievalQuery({
      question: "How much monthly?",
      messages: [
        { role: "user", content: "Prior leave question" },
        { role: "assistant", content: "Eighteen days per year." },
      ],
    });
  });
});
