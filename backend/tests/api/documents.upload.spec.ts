import { expect, test } from "../fixtures/test-fixtures.js";
import { createApp } from "../../src/app.js";
import { withTestServer } from "../helpers/http.js";
import {
  createEmptyBuffer,
  createInvalidPdfBytes,
  createOversizedPdfBytes,
  createPdfOfExactSize,
  createSelectablePdf,
} from "../helpers/pdf.js";
import {
  TEST_BUSINESS_A,
  countChunksForBusiness,
} from "../helpers/db.js";
import { MAX_PDF_UPLOAD_BYTES } from "../fixtures/constants.js";
import { geminiMock } from "../mocks/state.mjs";

test.describe("POST /api/documents/upload", () => {
  test("accepts a valid PDF and stores chunks", async () => {
    await withTestServer(createApp(), async (baseUrl) => {
      const form = new FormData();
      form.append("businessId", TEST_BUSINESS_A);
      form.append(
        "file",
        new Blob(
          [
            createSelectablePdf(
              "KnowledgeBaseChat refund policy allows returns within 30 days.",
            ),
          ],
          { type: "application/pdf" },
        ),
        "sample.pdf",
      );

      const response = await fetch(`${baseUrl}/api/documents/upload`, {
        method: "POST",
        body: form,
      });
      const body = await response.json();

      expect(response.status).toBe(201);
      expect(body).toMatchObject({
        businessId: TEST_BUSINESS_A,
        filename: "sample.pdf",
        status: "ready",
      });
      expect(body.chunkCount).toBeGreaterThan(0);
      expect(await countChunksForBusiness(TEST_BUSINESS_A)).toBe(
        body.chunkCount,
      );
      expect(geminiMock.lastEmbedArgs?.config?.taskType).toBe(
        "RETRIEVAL_DOCUMENT",
      );
    });
  });

  test("rejects unsupported file types", async () => {
    await withTestServer(createApp(), async (baseUrl) => {
      const form = new FormData();
      form.append("businessId", TEST_BUSINESS_A);
      form.append(
        "file",
        new Blob(["hello"], { type: "text/plain" }),
        "notes.txt",
      );

      const response = await fetch(`${baseUrl}/api/documents/upload`, {
        method: "POST",
        body: form,
      });
      const body = await response.json();

      expect(response.status).toBe(400);
      expect(body.error).toMatch(/Only PDF files are allowed/i);
      expect(geminiMock.lastEmbedArgs).toBeNull();
    });
  });

  test("rejects a missing businessId", async () => {
    await withTestServer(createApp(), async (baseUrl) => {
      const form = new FormData();
      form.append(
        "file",
        new Blob([createSelectablePdf()], { type: "application/pdf" }),
        "sample.pdf",
      );

      const response = await fetch(`${baseUrl}/api/documents/upload`, {
        method: "POST",
        body: form,
      });
      const body = await response.json();

      expect(response.status).toBe(400);
      expect(body.error).toMatch(/businessId is required/i);
    });
  });

  test("rejects a missing file", async () => {
    await withTestServer(createApp(), async (baseUrl) => {
      const form = new FormData();
      form.append("businessId", TEST_BUSINESS_A);

      const response = await fetch(`${baseUrl}/api/documents/upload`, {
        method: "POST",
        body: form,
      });
      const body = await response.json();

      expect(response.status).toBe(400);
      expect(body.error).toMatch(/PDF file is required/i);
    });
  });

  test("rejects empty PDF files", async () => {
    await withTestServer(createApp(), async (baseUrl) => {
      const form = new FormData();
      form.append("businessId", TEST_BUSINESS_A);
      form.append(
        "file",
        new Blob([createEmptyBuffer()], { type: "application/pdf" }),
        "empty.pdf",
      );

      const response = await fetch(`${baseUrl}/api/documents/upload`, {
        method: "POST",
        body: form,
      });
      const body = await response.json();

      expect(response.status).toBe(400);
      expect(body.error).toMatch(/empty/i);
    });
  });

  test("rejects invalid PDF bytes", async () => {
    await withTestServer(createApp(), async (baseUrl) => {
      const form = new FormData();
      form.append("businessId", TEST_BUSINESS_A);
      form.append(
        "file",
        new Blob([createInvalidPdfBytes()], { type: "application/pdf" }),
        "bad.pdf",
      );

      const response = await fetch(`${baseUrl}/api/documents/upload`, {
        method: "POST",
        body: form,
      });
      const body = await response.json();

      expect(response.status).toBe(400);
      expect(body.error).toMatch(/Failed to extract text/i);
    });
  });

  test("rejects a PDF larger than the 10 MB limit", async () => {
    const oversized = createOversizedPdfBytes(MAX_PDF_UPLOAD_BYTES);
    expect(oversized.length).toBe(MAX_PDF_UPLOAD_BYTES + 1);

    await withTestServer(createApp(), async (baseUrl) => {
      const form = new FormData();
      form.append("businessId", TEST_BUSINESS_A);
      form.append(
        "file",
        new Blob([oversized], { type: "application/pdf" }),
        "too-large.pdf",
      );

      const response = await fetch(`${baseUrl}/api/documents/upload`, {
        method: "POST",
        body: form,
      });
      const body = await response.json();

      expect(response.status).toBe(413);
      expect(body.error).toMatch(/10 MB/i);
      expect(geminiMock.lastEmbedArgs).toBeNull();
    });
  });

  test("accepts a PDF at the exact 10 MB boundary", async () => {
    const boundary = createPdfOfExactSize(MAX_PDF_UPLOAD_BYTES);
    expect(boundary.length).toBe(MAX_PDF_UPLOAD_BYTES);

    await withTestServer(createApp(), async (baseUrl) => {
      const form = new FormData();
      form.append("businessId", TEST_BUSINESS_A);
      form.append(
        "file",
        new Blob([boundary], { type: "application/pdf" }),
        "max-size.pdf",
      );

      const response = await fetch(`${baseUrl}/api/documents/upload`, {
        method: "POST",
        body: form,
      });
      const body = await response.json();

      expect(response.status).toBe(201);
      expect(body).toMatchObject({
        filename: "max-size.pdf",
        status: "ready",
      });
      expect(body.chunkCount).toBeGreaterThan(0);
    });
  });
});
