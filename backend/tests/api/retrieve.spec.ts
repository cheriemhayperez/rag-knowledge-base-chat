import { expect, test } from "../fixtures/test-fixtures.js";
import { withTestServer } from "../helpers/http.js";
import { createSelectablePdf } from "../helpers/pdf.js";
import {
  authHeaders,
  createTestApp,
  TEST_AUTH_SUB_A,
  TEST_AUTH_SUB_B,
} from "../helpers/auth.js";
import { geminiMock } from "../mocks/state.mjs";

async function uploadPdf(
  baseUrl: string,
  authSub: string,
  filename: string,
  text: string,
): Promise<void> {
  const form = new FormData();
  form.append(
    "file",
    new Blob([createSelectablePdf(text)], { type: "application/pdf" }),
    filename,
  );
  const response = await fetch(`${baseUrl}/api/documents/upload`, {
    method: "POST",
    headers: await authHeaders(authSub),
    body: form,
  });
  expect(response.status).toBe(201);
}

test.describe("POST /api/retrieve", () => {
  test("returns retrieval results for a valid request", async () => {
    await withTestServer(createTestApp(), async (baseUrl) => {
      await uploadPdf(
        baseUrl,
        TEST_AUTH_SUB_A,
        "sample.pdf",
        "Refund policy allows returns within 30 days.",
      );

      const response = await fetch(`${baseUrl}/api/retrieve`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(await authHeaders(TEST_AUTH_SUB_A)),
        },
        body: JSON.stringify({
          question: "What is the refund policy?",
        }),
      });
      const body = await response.json();

      expect(response.status).toBe(200);
      expect(geminiMock.lastEmbedArgs).toMatchObject({
        contents: "What is the refund policy?",
        config: { taskType: "RETRIEVAL_QUERY" },
      });
      expect(body.results[0].filename).toBe("sample.pdf");
      expect(body.results[0].content).toMatch(/Refund policy/i);
    });
  });

  test("rejects invalid limit values", async () => {
    await withTestServer(createTestApp(), async (baseUrl) => {
      const response = await fetch(`${baseUrl}/api/retrieve`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(await authHeaders(TEST_AUTH_SUB_A)),
        },
        body: JSON.stringify({
          question: "refund",
          limit: "abc",
        }),
      });
      const body = await response.json();
      expect(response.status).toBe(400);
      expect(body.error).toMatch(/limit/i);
      expect(geminiMock.lastEmbedArgs).toBeNull();
    });
  });

  test("rejects spoofed businessId for a single-membership user with 403", async () => {
    await withTestServer(createTestApp(), async (baseUrl) => {
      const response = await fetch(`${baseUrl}/api/retrieve`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(await authHeaders(TEST_AUTH_SUB_A, {
            businessId: "33333333-3333-4333-8333-333333333333",
          })),
        },
        body: JSON.stringify({
          question: "refund",
        }),
      });
      const body = await response.json();
      expect(response.status).toBe(403);
      expect(body.error).toMatch(/Forbidden|No business/i);
    });
  });

  test("enforces business-level isolation", async () => {
    await withTestServer(createTestApp(), async (baseUrl) => {
      await uploadPdf(
        baseUrl,
        TEST_AUTH_SUB_A,
        "acme.pdf",
        "Acme refund policy allows returns within 30 days.",
      );
      await uploadPdf(
        baseUrl,
        TEST_AUTH_SUB_B,
        "other.pdf",
        "Other Co refund policy is store credit only.",
      );

      const response = await fetch(`${baseUrl}/api/retrieve`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(await authHeaders(TEST_AUTH_SUB_A)),
        },
        body: JSON.stringify({
          question: "What is the refund policy?",
          limit: 10,
        }),
      });
      const body = await response.json();

      expect(response.status).toBe(200);
      expect(body.results.length).toBeGreaterThan(0);
      for (const row of body.results) {
        expect(row.filename).toBe("acme.pdf");
      }
    });
  });

  test("returns empty results when the business has no documents", async () => {
    await withTestServer(createTestApp(), async (baseUrl) => {
      const response = await fetch(`${baseUrl}/api/retrieve`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(await authHeaders(TEST_AUTH_SUB_B)),
        },
        body: JSON.stringify({
          question: "anything",
        }),
      });
      const body = await response.json();
      expect(response.status).toBe(200);
      expect(body.results).toEqual([]);
    });
  });
});
