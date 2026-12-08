import { expect, test } from "../fixtures/test-fixtures.js";
import {
  createEmptyBuffer,
  createInvalidPdfBytes,
  createSelectablePdf,
} from "../helpers/pdf.js";
import {
  TEST_BUSINESS_A,
  countChunksForBusiness,
} from "../helpers/db.js";
import { geminiMock } from "../mocks/state.mjs";
import {
  IngestError,
  ingestDocument,
} from "../../src/services/ingestDocument.js";

test.describe("ingestDocument", () => {
  test("stores a document and chunks with embeddings for a valid PDF", async () => {
    const pdf = createSelectablePdf(
      "Our refund policy allows returns within 30 days of purchase.",
    );

    const result = await ingestDocument({
      businessId: TEST_BUSINESS_A,
      filename: "sample.pdf",
      fileType: "application/pdf",
      data: pdf,
    });

    expect(result).toMatchObject({
      businessId: TEST_BUSINESS_A,
      filename: "sample.pdf",
      fileType: "application/pdf",
      status: "ready",
    });
    expect(result.documentId).toBeTruthy();
    expect(result.chunkCount).toBeGreaterThan(0);
    expect(geminiMock.lastEmbedArgs).toMatchObject({
      config: { taskType: "RETRIEVAL_DOCUMENT" },
    });
    const contents = geminiMock.lastEmbedArgs?.contents;
    const joined = Array.isArray(contents)
      ? contents.join(" ")
      : String(contents ?? "");
    expect(joined).toMatch(/refund policy/i);
    expect(await countChunksForBusiness(TEST_BUSINESS_A)).toBe(
      result.chunkCount,
    );
  });

  test("rejects an empty PDF buffer", async () => {
    await expect(
      ingestDocument({
        businessId: TEST_BUSINESS_A,
        filename: "empty.pdf",
        fileType: "application/pdf",
        data: createEmptyBuffer(),
      }),
    ).rejects.toMatchObject({
      name: "IngestError",
      statusCode: 400,
      message: expect.stringMatching(/empty/i),
    });
    expect(IngestError).toBeTruthy();
    expect(geminiMock.lastEmbedArgs).toBeNull();
  });

  test("rejects invalid PDF bytes", async () => {
    await expect(
      ingestDocument({
        businessId: TEST_BUSINESS_A,
        filename: "bad.pdf",
        fileType: "application/pdf",
        data: createInvalidPdfBytes(),
      }),
    ).rejects.toMatchObject({
      statusCode: 400,
      message: expect.stringMatching(/Failed to extract text/i),
    });
  });

  test("rejects an unknown business id", async () => {
    await expect(
      ingestDocument({
        businessId: "33333333-3333-4333-8333-333333333333",
        filename: "sample.pdf",
        fileType: "application/pdf",
        data: createSelectablePdf(),
      }),
    ).rejects.toMatchObject({
      statusCode: 404,
      message: "Business not found",
    });
  });

  test("rejects an invalid business UUID", async () => {
    await expect(
      ingestDocument({
        businessId: "not-a-uuid",
        filename: "sample.pdf",
        fileType: "application/pdf",
        data: createSelectablePdf(),
      }),
    ).rejects.toMatchObject({
      statusCode: 400,
      message: expect.stringMatching(/valid UUID/),
    });
  });

  test("maps embedding provider failures to a 502 IngestError", async () => {
    geminiMock.failEmbed = true;
    await expect(
      ingestDocument({
        businessId: TEST_BUSINESS_A,
        filename: "sample.pdf",
        fileType: "application/pdf",
        data: createSelectablePdf(),
      }),
    ).rejects.toMatchObject({
      statusCode: 502,
      message: expect.stringMatching(/embeddings/i),
    });
  });

  test("maps missing GEMINI_API_KEY embedding errors to 500", async () => {
    geminiMock.missingKeyEmbed = true;
    await expect(
      ingestDocument({
        businessId: TEST_BUSINESS_A,
        filename: "sample.pdf",
        fileType: "application/pdf",
        data: createSelectablePdf(),
      }),
    ).rejects.toMatchObject({
      statusCode: 500,
      message: expect.stringMatching(/not configured/i),
    });
  });
});
