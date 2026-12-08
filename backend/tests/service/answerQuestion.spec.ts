import { expect, test } from "../fixtures/test-fixtures.js";
import { createSelectablePdf } from "../helpers/pdf.js";
import { TEST_BUSINESS_A } from "../helpers/db.js";
import { geminiMock } from "../mocks/state.mjs";
import { ingestDocument } from "../../src/services/ingestDocument.js";
import {
  INSUFFICIENT_INFORMATION_ANSWER,
  answerQuestion,
} from "../../src/services/answerQuestion.js";

test.describe("answerQuestion", () => {
  test("passes the question into retrieval and includes context when generating", async () => {
    await ingestDocument({
      businessId: TEST_BUSINESS_A,
      filename: "sample.pdf",
      fileType: "application/pdf",
      data: createSelectablePdf(
        "Refund policy allows returns within 30 days.",
      ),
    });

    const result = await answerQuestion({
      businessId: TEST_BUSINESS_A,
      question: "What is the refund policy?",
    });

    expect(geminiMock.lastGenerateArgs?.contents).toMatch(
      /Refund policy allows returns within 30 days[\s\S]*What is the refund policy\?/,
    );
    expect(result.answer.length).toBeGreaterThan(0);
    expect(result.answer).toMatch(/Refund policy|30 days/i);
    expect(result.sources).toEqual([
      expect.objectContaining({
        filename: "sample.pdf",
        chunkIndex: 0,
        pageNumber: 1,
        section: expect.any(String),
      }),
    ]);
    expect(result.sources[0]).not.toHaveProperty("content");
  });

  test("returns the insufficient-information answer when retrieval is empty", async () => {
    const result = await answerQuestion({
      businessId: TEST_BUSINESS_A,
      question: "Unknown topic with no documents uploaded",
    });

    expect(geminiMock.lastGenerateArgs).toBeNull();
    expect(result.answer).toBe(INSUFFICIENT_INFORMATION_ANSWER);
    expect(result.sources).toEqual([]);
  });

  test("maps Gemini failures to ChatError 502", async () => {
    await ingestDocument({
      businessId: TEST_BUSINESS_A,
      filename: "sample.pdf",
      fileType: "application/pdf",
      data: createSelectablePdf("Refund policy"),
    });
    geminiMock.failGenerate = true;

    await expect(
      answerQuestion({ businessId: TEST_BUSINESS_A, question: "refund?" }),
    ).rejects.toMatchObject({
      statusCode: 502,
      message: expect.stringMatching(/Failed to generate an answer/i),
    });
  });

  test("propagates RetrieveError from retrieval", async () => {
    await expect(
      answerQuestion({
        businessId: "33333333-3333-4333-8333-333333333333",
        question: "refund?",
      }),
    ).rejects.toMatchObject({
      statusCode: 404,
      message: "Business not found",
    });
  });
});
