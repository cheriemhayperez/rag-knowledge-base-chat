import { expect, test } from "../fixtures/test-fixtures.js";
import { createApp } from "../../src/app.js";
import { withTestServer } from "../helpers/http.js";
import { createSelectablePdf } from "../helpers/pdf.js";
import { TEST_BUSINESS_A, TEST_BUSINESS_B } from "../helpers/db.js";

async function uploadPdf(
  baseUrl: string,
  businessId: string,
  filename: string,
  text: string,
): Promise<void> {
  const form = new FormData();
  form.append("businessId", businessId);
  form.append(
    "file",
    new Blob([createSelectablePdf(text)], { type: "application/pdf" }),
    filename,
  );
  const response = await fetch(`${baseUrl}/api/documents/upload`, {
    method: "POST",
    body: form,
  });
  expect(response.status).toBe(201);
}

test.describe("GET /api/documents", () => {
  test("lists ready documents for the requested business", async () => {
    await withTestServer(createApp(), async (baseUrl) => {
      await uploadPdf(
        baseUrl,
        TEST_BUSINESS_A,
        "acme-policy.pdf",
        "Acme refund policy allows returns within 30 days.",
      );

      const response = await fetch(
        `${baseUrl}/api/documents?businessId=${TEST_BUSINESS_A}`,
      );
      const body = await response.json();

      expect(response.status).toBe(200);
      expect(body.businessId).toBe(TEST_BUSINESS_A);
      expect(Array.isArray(body.documents)).toBe(true);
      expect(body.documents.length).toBeGreaterThan(0);
      expect(body.documents[0]).toMatchObject({
        filename: "acme-policy.pdf",
        status: "ready",
      });
      expect(body.documents[0].chunkCount).toBeGreaterThan(0);
      expect(body.documents[0].documentId).toBeTruthy();
      expect(body.documents[0].createdAt).toBeTruthy();
    });
  });

  test("never returns documents belonging to another business", async () => {
    await withTestServer(createApp(), async (baseUrl) => {
      await uploadPdf(
        baseUrl,
        TEST_BUSINESS_A,
        "acme-only.pdf",
        "Acme confidential refund policy.",
      );
      await uploadPdf(
        baseUrl,
        TEST_BUSINESS_B,
        "other-only.pdf",
        "Other Co store credit policy.",
      );

      const response = await fetch(
        `${baseUrl}/api/documents?businessId=${TEST_BUSINESS_A}`,
      );
      const body = await response.json();

      expect(response.status).toBe(200);
      expect(body.documents.length).toBeGreaterThan(0);
      for (const doc of body.documents) {
        expect(doc.businessId).toBe(TEST_BUSINESS_A);
        expect(doc.filename).not.toBe("other-only.pdf");
      }
    });
  });

  test("rejects a missing businessId", async () => {
    await withTestServer(createApp(), async (baseUrl) => {
      const response = await fetch(`${baseUrl}/api/documents`);
      const body = await response.json();
      expect(response.status).toBe(400);
      expect(body.error).toMatch(/businessId is required/i);
    });
  });

  test("maps unknown business to 404", async () => {
    await withTestServer(createApp(), async (baseUrl) => {
      const response = await fetch(
        `${baseUrl}/api/documents?businessId=33333333-3333-4333-8333-333333333333`,
      );
      const body = await response.json();
      expect(response.status).toBe(404);
      expect(body.error).toBe("Business not found");
    });
  });
});

test.describe("chat after prior upload", () => {
  test("retrieves answer sources from a previously uploaded document", async () => {
    await withTestServer(createApp(), async (baseUrl) => {
      await uploadPdf(
        baseUrl,
        TEST_BUSINESS_A,
        "refunds.pdf",
        "Refund policy allows returns within 30 days of purchase.",
      );

      const response = await fetch(`${baseUrl}/api/chat`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          businessId: TEST_BUSINESS_A,
          question: "What is the refund policy?",
        }),
      });
      const body = await response.json();

      expect(response.status).toBe(200);
      expect(body.answer).toMatch(/30 days|Refund policy/i);
      expect(body.sources[0]).toMatchObject({ filename: "refunds.pdf" });
    });
  });
});
