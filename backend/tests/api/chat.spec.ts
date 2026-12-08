import { expect, test } from "../fixtures/test-fixtures.js";
import { createApp } from "../../src/app.js";
import { withTestServer } from "../helpers/http.js";
import { createSelectablePdf } from "../helpers/pdf.js";
import { TEST_BUSINESS_A } from "../helpers/db.js";
import { geminiMock } from "../mocks/state.mjs";
import { INSUFFICIENT_INFORMATION_ANSWER } from "../../src/services/answerQuestion.js";

async function uploadPdf(baseUrl: string, text: string): Promise<void> {
  const form = new FormData();
  form.append("businessId", TEST_BUSINESS_A);
  form.append(
    "file",
    new Blob([createSelectablePdf(text)], { type: "application/pdf" }),
    "sample.pdf",
  );
  const response = await fetch(`${baseUrl}/api/documents/upload`, {
    method: "POST",
    body: form,
  });
  expect(response.status).toBe(201);
}

test.describe("POST /api/chat", () => {
  test("validates required input and returns a grounded answer", async () => {
    await withTestServer(createApp(), async (baseUrl) => {
      await uploadPdf(
        baseUrl,
        "Refund policy allows returns within 30 days.",
      );

      const response = await fetch(`${baseUrl}/api/chat`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          businessId: TEST_BUSINESS_A,
          question: "What is the refund policy?",
          limit: 4,
        }),
      });
      const body = await response.json();

      expect(response.status).toBe(200);
      expect(geminiMock.lastGenerateArgs?.contents).toMatch(
        /Refund policy allows returns within 30 days[\s\S]*What is the refund policy\?/,
      );
      expect(body.answer).toMatch(/30 days|Refund policy/i);
      expect(body.sources[0]).toMatchObject({ filename: "sample.pdf" });
      expect(body.sources[0]).not.toHaveProperty("content");
    });
  });

  test("rejects non-numeric limit values before calling Gemini", async () => {
    await withTestServer(createApp(), async (baseUrl) => {
      const response = await fetch(`${baseUrl}/api/chat`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          businessId: TEST_BUSINESS_A,
          question: "refund",
          limit: "nope",
        }),
      });
      const body = await response.json();
      expect(response.status).toBe(400);
      expect(body.error).toMatch(/limit/i);
      expect(geminiMock.lastGenerateArgs).toBeNull();
    });
  });

  test("returns insufficient-information when no context is found", async () => {
    await withTestServer(createApp(), async (baseUrl) => {
      const response = await fetch(`${baseUrl}/api/chat`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          businessId: TEST_BUSINESS_A,
          question: "topic with no uploaded documents",
        }),
      });
      const body = await response.json();
      expect(response.status).toBe(200);
      expect(body.answer).toBe(INSUFFICIENT_INFORMATION_ANSWER);
      expect(body.sources).toEqual([]);
      expect(geminiMock.lastGenerateArgs).toBeNull();
    });
  });

  test("maps Gemini generation failures to 502", async () => {
    await withTestServer(createApp(), async (baseUrl) => {
      await uploadPdf(baseUrl, "Refund policy allows returns within 30 days.");
      geminiMock.failGenerate = true;

      const response = await fetch(`${baseUrl}/api/chat`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          businessId: TEST_BUSINESS_A,
          question: "refund",
        }),
      });
      const body = await response.json();
      expect(response.status).toBe(502);
      expect(body.error).toMatch(/Failed to generate/);
    });
  });

  test("maps missing business to 404", async () => {
    await withTestServer(createApp(), async (baseUrl) => {
      const response = await fetch(`${baseUrl}/api/chat`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          businessId: "33333333-3333-4333-8333-333333333333",
          question: "refund",
        }),
      });
      const body = await response.json();
      expect(response.status).toBe(404);
      expect(body.error).toBe("Business not found");
    });
  });
});
