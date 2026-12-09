import { expect, test } from "../fixtures/test-fixtures.js";
import { createSelectablePdf } from "../helpers/pdf.js";
import {
  LEAVE_POLICY_FILENAME,
  LEAVE_POLICY_V2_FILENAME,
  createLeavePolicyPdf,
  createLeavePolicyV2Pdf,
} from "../fixtures/rag-facts.js";
import { TEST_BUSINESS_A, TEST_BUSINESS_B } from "../helpers/db.js";
import { geminiMock } from "../mocks/state.mjs";
import { ingestDocument } from "../../src/services/ingestDocument.js";
import { retrieveChunks } from "../../src/services/retrieveChunks.js";

test.describe("retrieveChunks", () => {
  test.beforeEach(async () => {
    await ingestDocument({
      businessId: TEST_BUSINESS_A,
      filename: "refunds.pdf",
      fileType: "application/pdf",
      data: createSelectablePdf(
        "Refund policy allows returns within 30 days of purchase.",
      ),
    });
  });

  test("returns ranked chunks for the requested business", async () => {
    const result = await retrieveChunks({
      businessId: TEST_BUSINESS_A,
      question: "What is the refund policy?",
      limit: 3,
    });

    expect(geminiMock.lastEmbedArgs).toMatchObject({
      contents: "What is the refund policy?",
      config: { taskType: "RETRIEVAL_QUERY" },
    });
    expect(result.limit).toBe(3);
    expect(result.results.length).toBeGreaterThan(0);
    expect(result.results[0]).toMatchObject({
      filename: "refunds.pdf",
      chunkIndex: 0,
    });
    expect(result.results[0]?.content).toMatch(/Refund policy/i);
    expect(result.results[0]?.similarity).toBeGreaterThan(0);
  });

  test("never returns chunks belonging to another business", async () => {
    await ingestDocument({
      businessId: TEST_BUSINESS_B,
      filename: "other.pdf",
      fileType: "application/pdf",
      data: createSelectablePdf(
        "Refund policy for Other Co is only store credit after 14 days.",
      ),
    });

    const result = await retrieveChunks({
      businessId: TEST_BUSINESS_A,
      question: "What is the refund policy?",
      limit: 10,
    });

    expect(result.results.length).toBeGreaterThan(0);
    for (const chunk of result.results) {
      expect(chunk.filename).toBe("refunds.pdf");
      expect(chunk.filename).not.toBe("other.pdf");
    }
  });

  test("returns empty results when the business has no documents", async () => {
    const emptyBusiness = await retrieveChunks({
      businessId: TEST_BUSINESS_B,
      question: "unrelated quantum topic",
    });
    expect(emptyBusiness.results).toEqual([]);
    expect(emptyBusiness.limit).toBe(5);
  });

  test("rejects missing question and invalid limit", async () => {
    await expect(
      retrieveChunks({ businessId: TEST_BUSINESS_A, question: "   " }),
    ).rejects.toMatchObject({ statusCode: 400 });
    await expect(
      retrieveChunks({
        businessId: TEST_BUSINESS_A,
        question: "hello",
        limit: 0,
      }),
    ).rejects.toMatchObject({ statusCode: 400 });
  });

  test("rejects unknown business ids", async () => {
    await expect(
      retrieveChunks({
        businessId: "33333333-3333-4333-8333-333333333333",
        question: "refund",
      }),
    ).rejects.toMatchObject({
      statusCode: 404,
      message: "Business not found",
    });
  });

  test("maps embedding failures to RetrieveError", async () => {
    geminiMock.failEmbed = true;
    await expect(
      retrieveChunks({ businessId: TEST_BUSINESS_A, question: "refund" }),
    ).rejects.toMatchObject({
      statusCode: 502,
      message: expect.stringMatching(/query embeddings/i),
    });
  });

  test("can retrieve both conflicting leave-policy documents in top-K", async () => {
    await ingestDocument({
      businessId: TEST_BUSINESS_A,
      filename: LEAVE_POLICY_FILENAME,
      fileType: "application/pdf",
      data: createLeavePolicyPdf(),
    });
    await ingestDocument({
      businessId: TEST_BUSINESS_A,
      filename: LEAVE_POLICY_V2_FILENAME,
      fileType: "application/pdf",
      data: createLeavePolicyV2Pdf(),
    });

    const result = await retrieveChunks({
      businessId: TEST_BUSINESS_A,
      question: "What is the AcmeLeavePolicy AnnualLeaveAllowance?",
      limit: 5,
    });

    const filenames = new Set(result.results.map((chunk) => chunk.filename));
    expect(filenames.has(LEAVE_POLICY_FILENAME)).toBe(true);
    expect(filenames.has(LEAVE_POLICY_V2_FILENAME)).toBe(true);

    const leaveChunk = result.results.find(
      (chunk) => chunk.filename === LEAVE_POLICY_FILENAME,
    );
    const leaveV2Chunk = result.results.find(
      (chunk) => chunk.filename === LEAVE_POLICY_V2_FILENAME,
    );
    expect(leaveChunk?.content).toMatch(/eighteen days/i);
    expect(leaveV2Chunk?.content).toMatch(/twenty two days/i);
  });
});
