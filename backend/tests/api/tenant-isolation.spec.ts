import { expect, test } from "../fixtures/test-fixtures.js";
import { withTestServer } from "../helpers/http.js";
import { createSelectablePdf } from "../helpers/pdf.js";
import { TEST_BUSINESS_A, TEST_BUSINESS_B } from "../helpers/db.js";
import {
  authHeaders,
  createTestApp,
  TEST_AUTH_SUB_A,
  TEST_AUTH_SUB_B,
} from "../helpers/auth.js";
import { geminiMock } from "../mocks/state.mjs";
import { INSUFFICIENT_INFORMATION_ANSWER } from "../../src/services/answerQuestion.js";

const SECRET_A = "Acme tenant isolation marker ALPHA-KBC-A-ONLY";
const SECRET_B = "Other Co tenant isolation marker BETA-KBC-B-ONLY";

async function uploadPdf(
  baseUrl: string,
  authSub: string,
  filename: string,
  text: string,
): Promise<string> {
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
  const body = await response.json();
  expect(response.status).toBe(201);
  expect(typeof body.documentId).toBe("string");
  return body.documentId as string;
}

function generatePromptText(): string {
  const args = geminiMock.lastGenerateArgs as
    | { contents?: unknown }
    | null
    | undefined;
  return String(args?.contents ?? "");
}

test.describe("RAG tenant isolation", () => {
  test("chat documentIds from another business do not leak that tenant's content", async () => {
    await withTestServer(createTestApp(), async (baseUrl) => {
      const documentIdA = await uploadPdf(
        baseUrl,
        TEST_AUTH_SUB_A,
        "acme-secret.pdf",
        SECRET_A,
      );
      await uploadPdf(
        baseUrl,
        TEST_AUTH_SUB_B,
        "other-secret.pdf",
        SECRET_B,
      );

      const response = await fetch(`${baseUrl}/api/chat`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(await authHeaders(TEST_AUTH_SUB_B)),
        },
        body: JSON.stringify({
          question: "What is the tenant isolation marker?",
          documentIds: [documentIdA],
          limit: 10,
        }),
      });
      const body = await response.json();

      expect(response.status).toBe(200);
      expect(body.businessId).toBe(TEST_BUSINESS_B);
      expect(body.answerStatus).toBe("insufficient");
      expect(body.answer).toBe(INSUFFICIENT_INFORMATION_ANSWER);
      expect(body.answer).not.toMatch(/ALPHA-KBC-A-ONLY/i);
      expect(body.sources).toEqual([]);
      expect(geminiMock.lastGenerateArgs).toBeNull();
      expect(generatePromptText()).not.toMatch(/ALPHA-KBC-A-ONLY/i);
    });
  });

  test("JSON body businessId cannot override the authenticated tenant", async () => {
    await withTestServer(createTestApp(), async (baseUrl) => {
      await uploadPdf(baseUrl, TEST_AUTH_SUB_A, "acme-secret.pdf", SECRET_A);

      const retrieve = await fetch(`${baseUrl}/api/retrieve`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(await authHeaders(TEST_AUTH_SUB_B)),
        },
        body: JSON.stringify({
          question: "What is the tenant isolation marker?",
          businessId: TEST_BUSINESS_A,
          limit: 10,
        }),
      });
      const retrieveBody = await retrieve.json();
      expect(retrieve.status).toBe(403);
      expect(retrieveBody.error).toBe("Forbidden");
      expect(JSON.stringify(retrieveBody)).not.toMatch(/ALPHA-KBC-A-ONLY/i);

      const chat = await fetch(`${baseUrl}/api/chat`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(await authHeaders(TEST_AUTH_SUB_B)),
        },
        body: JSON.stringify({
          question: "What is the tenant isolation marker?",
          businessId: TEST_BUSINESS_A,
        }),
      });
      const chatBody = await chat.json();
      expect(chat.status).toBe(403);
      expect(chatBody.error).toBe("Forbidden");
      expect(JSON.stringify(chatBody)).not.toMatch(/ALPHA-KBC-A-ONLY/i);
      expect(geminiMock.lastGenerateArgs).toBeNull();
    });
  });

  test("query businessId cannot override the authenticated tenant", async () => {
    await withTestServer(createTestApp(), async (baseUrl) => {
      await uploadPdf(baseUrl, TEST_AUTH_SUB_A, "acme-secret.pdf", SECRET_A);

      const list = await fetch(
        `${baseUrl}/api/documents?businessId=${TEST_BUSINESS_A}`,
        { headers: await authHeaders(TEST_AUTH_SUB_B) },
      );
      const listBody = await list.json();
      expect(list.status).toBe(403);
      expect(listBody.error).toBe("Forbidden");
      expect(listBody.documents).toBeUndefined();

      const retrieve = await fetch(
        `${baseUrl}/api/retrieve?businessId=${TEST_BUSINESS_A}`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            ...(await authHeaders(TEST_AUTH_SUB_B)),
          },
          body: JSON.stringify({
            question: "What is the tenant isolation marker?",
            limit: 10,
          }),
        },
      );
      const retrieveBody = await retrieve.json();
      expect(retrieve.status).toBe(403);
      expect(retrieveBody.error).toBe("Forbidden");
      expect(JSON.stringify(retrieveBody)).not.toMatch(/ALPHA-KBC-A-ONLY/i);
    });
  });

  test("user B retrieval does not return Business A chunks", async () => {
    await withTestServer(createTestApp(), async (baseUrl) => {
      await uploadPdf(baseUrl, TEST_AUTH_SUB_A, "acme-secret.pdf", SECRET_A);

      const response = await fetch(`${baseUrl}/api/retrieve`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(await authHeaders(TEST_AUTH_SUB_B)),
        },
        body: JSON.stringify({
          question: "What is the tenant isolation marker?",
          limit: 10,
        }),
      });
      const body = await response.json();

      expect(response.status).toBe(200);
      expect(body.businessId).toBe(TEST_BUSINESS_B);
      expect(body.results).toEqual([]);
      expect(JSON.stringify(body)).not.toMatch(/ALPHA-KBC-A-ONLY/i);
      expect(JSON.stringify(body)).not.toMatch(/acme-secret/i);
    });
  });
});
