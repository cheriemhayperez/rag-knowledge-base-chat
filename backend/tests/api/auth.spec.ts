import { expect, test } from "../fixtures/test-fixtures.js";
import { withTestServer } from "../helpers/http.js";
import { createSelectablePdf } from "../helpers/pdf.js";
import { TEST_BUSINESS_A, TEST_BUSINESS_B } from "../helpers/db.js";
import {
  authHeaders,
  countUsersByAuth0Sub,
  createTestApp,
  ensureTestMembership,
  signTestAccessToken,
  TEST_AUTH_AUDIENCE,
  TEST_AUTH_ISSUER,
  TEST_AUTH_SUB_A,
  TEST_AUTH_SUB_B,
  TEST_AUTH_SUB_MULTI,
  TEST_AUTH_SUB_NONE,
} from "../helpers/auth.js";
import { resolveAuthorizedBusiness } from "../../src/services/memberships.js";
import { geminiMock } from "../mocks/state.mjs";

const TEST_AUTH_SUB_UNKNOWN = "auth0|test-user-unknown-closed";
const TEST_AUTH_SUB_DISABLED = "auth0|test-user-disabled";
const TEST_AUTH_SUB_REVOKED = "auth0|test-user-revoked-only";

test.describe("Auth0 JWT + tenant authorization", () => {
  test("missing token returns 401", async () => {
    await withTestServer(createTestApp(), async (baseUrl) => {
      const response = await fetch(`${baseUrl}/api/documents`);
      const body = await response.json();
      expect(response.status).toBe(401);
      expect(body.error).toBe("Unauthorized");
    });
  });

  test("invalid token returns 401", async () => {
    await withTestServer(createTestApp(), async (baseUrl) => {
      const response = await fetch(`${baseUrl}/api/documents`, {
        headers: { Authorization: "Bearer not-a-real-jwt" },
      });
      const body = await response.json();
      expect(response.status).toBe(401);
      expect(body.error).toBe("Unauthorized");
    });
  });

  test("expired token returns 401", async () => {
    await withTestServer(createTestApp(), async (baseUrl) => {
      const token = await signTestAccessToken({
        sub: TEST_AUTH_SUB_A,
        expiresInSec: -30,
      });
      const response = await fetch(`${baseUrl}/api/documents`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const body = await response.json();
      expect(response.status).toBe(401);
      expect(body.error).toBe("Unauthorized");
    });
  });

  test("token with wrong audience returns 401", async () => {
    await withTestServer(createTestApp(), async (baseUrl) => {
      const token = await signTestAccessToken({
        sub: TEST_AUTH_SUB_A,
        audience: "https://wrong-audience",
      });
      const response = await fetch(`${baseUrl}/api/me`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      expect(response.status).toBe(401);
    });
  });

  test("token with wrong issuer returns 401", async () => {
    await withTestServer(createTestApp(), async (baseUrl) => {
      const token = await signTestAccessToken({
        sub: TEST_AUTH_SUB_A,
        issuer: "https://wrong-issuer.example/",
      });
      const response = await fetch(`${baseUrl}/api/me`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      expect(response.status).toBe(401);
    });
  });

  test("authenticated provisioned user without membership returns 403 on tenant APIs", async () => {
    await withTestServer(createTestApp(), async (baseUrl) => {
      const response = await fetch(`${baseUrl}/api/documents`, {
        headers: await authHeaders(TEST_AUTH_SUB_NONE),
      });
      const body = await response.json();
      expect(response.status).toBe(403);
      expect(body.error).toMatch(/No business membership/i);
    });
  });

  test("GET /api/me succeeds with empty memberships for provisioned user", async () => {
    await withTestServer(createTestApp(), async (baseUrl) => {
      const before = await countUsersByAuth0Sub(TEST_AUTH_SUB_NONE);
      expect(before).toBe(1);

      const response = await fetch(`${baseUrl}/api/me`, {
        headers: await authHeaders(TEST_AUTH_SUB_NONE),
      });
      const body = await response.json();
      expect(response.status).toBe(200);
      expect(body.user.auth0Sub).toBe(TEST_AUTH_SUB_NONE);
      expect(body.memberships).toEqual([]);

      const after = await countUsersByAuth0Sub(TEST_AUTH_SUB_NONE);
      expect(after).toBe(1);
    });
  });

  test("unknown Auth0 subject is rejected and creates no user", async () => {
    await withTestServer(createTestApp(), async (baseUrl) => {
      expect(await countUsersByAuth0Sub(TEST_AUTH_SUB_UNKNOWN)).toBe(0);

      const me = await fetch(`${baseUrl}/api/me`, {
        headers: await authHeaders(TEST_AUTH_SUB_UNKNOWN),
      });
      const meBody = await me.json();
      expect(me.status).toBe(403);
      expect(meBody.error).toMatch(/not provisioned/i);
      expect(await countUsersByAuth0Sub(TEST_AUTH_SUB_UNKNOWN)).toBe(0);

      const docs = await fetch(`${baseUrl}/api/documents`, {
        headers: await authHeaders(TEST_AUTH_SUB_UNKNOWN),
      });
      const docsBody = await docs.json();
      expect(docs.status).toBe(403);
      expect(docsBody.error).toMatch(/not provisioned/i);
      expect(await countUsersByAuth0Sub(TEST_AUTH_SUB_UNKNOWN)).toBe(0);
    });
  });

  test("disabled user is denied on /api/me and tenant APIs", async () => {
    await ensureTestMembership({
      auth0Sub: TEST_AUTH_SUB_DISABLED,
      businessId: TEST_BUSINESS_A,
      role: "member",
      userStatus: "disabled",
    });

    await withTestServer(createTestApp(), async (baseUrl) => {
      const me = await fetch(`${baseUrl}/api/me`, {
        headers: await authHeaders(TEST_AUTH_SUB_DISABLED),
      });
      const meBody = await me.json();
      expect(me.status).toBe(403);
      expect(meBody.error).toMatch(/disabled/i);

      const docs = await fetch(`${baseUrl}/api/documents`, {
        headers: await authHeaders(TEST_AUTH_SUB_DISABLED),
      });
      const docsBody = await docs.json();
      expect(docs.status).toBe(403);
      expect(docsBody.error).toMatch(/disabled/i);
    });
  });

  test("revoked membership cannot access tenant data", async () => {
    await ensureTestMembership({
      auth0Sub: TEST_AUTH_SUB_REVOKED,
      businessId: TEST_BUSINESS_A,
      role: "member",
      membershipStatus: "revoked",
    });

    await withTestServer(createTestApp(), async (baseUrl) => {
      const me = await fetch(`${baseUrl}/api/me`, {
        headers: await authHeaders(TEST_AUTH_SUB_REVOKED),
      });
      const meBody = await me.json();
      expect(me.status).toBe(403);
      expect(meBody.error).toMatch(/membership was revoked/i);

      const docs = await fetch(`${baseUrl}/api/documents`, {
        headers: await authHeaders(TEST_AUTH_SUB_REVOKED),
      });
      const docsBody = await docs.json();
      expect(docs.status).toBe(403);
      expect(docsBody.error).toMatch(/No business membership/i);

      const chat = await fetch(`${baseUrl}/api/chat`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(await authHeaders(TEST_AUTH_SUB_REVOKED)),
        },
        body: JSON.stringify({ question: "hello" }),
      });
      expect(chat.status).toBe(403);

      const retrieve = await fetch(`${baseUrl}/api/retrieve`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(await authHeaders(TEST_AUTH_SUB_REVOKED)),
        },
        body: JSON.stringify({ question: "hello", limit: 5 }),
      });
      expect(retrieve.status).toBe(403);

      const team = await fetch(`${baseUrl}/api/users/members`, {
        headers: await authHeaders(TEST_AUTH_SUB_REVOKED),
      });
      expect(team.status).toBe(403);
    });
  });

  test("token without sub fails closed", async () => {
    await withTestServer(createTestApp(), async (baseUrl) => {
      const token = await signTestAccessToken({
        sub: "   ",
      });
      const response = await fetch(`${baseUrl}/api/me`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      expect(response.status).toBe(401);
    });
  });

  test("GET /health stays public", async () => {
    await withTestServer(createTestApp(), async (baseUrl) => {
      const response = await fetch(`${baseUrl}/health`);
      const body = await response.json();
      expect(response.status).toBe(200);
      expect(body.ok).toBe(true);
    });
  });

  test("user with one membership succeeds and auto-selects business", async () => {
    await withTestServer(createTestApp(), async (baseUrl) => {
      const me = await fetch(`${baseUrl}/api/me`, {
        headers: await authHeaders(TEST_AUTH_SUB_A),
      });
      const meBody = await me.json();
      expect(me.status).toBe(200);
      expect(meBody.memberships).toEqual([
        { businessId: TEST_BUSINESS_A, role: "owner" },
      ]);

      const docs = await fetch(`${baseUrl}/api/documents`, {
        headers: await authHeaders(TEST_AUTH_SUB_A),
      });
      const docsBody = await docs.json();
      expect(docs.status).toBe(200);
      expect(docsBody).toMatchObject({ businessId: TEST_BUSINESS_A });
      expect(Array.isArray(docsBody.documents)).toBe(true);
    });
  });

  test("single-company user auto-selects without businessId header", async () => {
    await withTestServer(createTestApp(), async (baseUrl) => {
      const response = await fetch(`${baseUrl}/api/documents`, {
        headers: await authHeaders(TEST_AUTH_SUB_MULTI),
      });
      const body = await response.json();
      expect(response.status).toBe(200);
      expect(body.businessId).toBe(TEST_BUSINESS_A);
    });
  });

  test("fixture helper refuses attaching a second company membership", async () => {
    await expect(
      ensureTestMembership({
        auth0Sub: TEST_AUTH_SUB_A,
        businessId: TEST_BUSINESS_B,
        role: "member",
      }),
    ).rejects.toThrow(/already belongs to another company/i);
  });

  test("user cannot access another business by spoofing its UUID", async () => {
    await withTestServer(createTestApp(), async (baseUrl) => {
      const response = await fetch(`${baseUrl}/api/documents`, {
        headers: await authHeaders(TEST_AUTH_SUB_A, {
          businessId: TEST_BUSINESS_B,
        }),
      });
      const body = await response.json();
      expect(response.status).toBe(403);
      expect(body.error).toBe("Forbidden");
    });
  });

  test("document listing, upload, chat, and retrieval enforce tenant isolation", async () => {
    // Embeddings + chat must use the Playwright @google/genai mock (no live Gemini).
    geminiMock.reset();

    await withTestServer(createTestApp(), async (baseUrl) => {
      const formA = new FormData();
      formA.append(
        "file",
        new Blob(
          [createSelectablePdf("Acme secret alpha policy text.")],
          { type: "application/pdf" },
        ),
        "acme-secret.pdf",
      );
      const uploadA = await fetch(`${baseUrl}/api/documents/upload`, {
        method: "POST",
        headers: await authHeaders(TEST_AUTH_SUB_A),
        body: formA,
      });
      expect(uploadA.status).toBe(201);
      expect(geminiMock.lastEmbedArgs?.config?.taskType).toBe(
        "RETRIEVAL_DOCUMENT",
      );

      const formB = new FormData();
      formB.append(
        "file",
        new Blob(
          [createSelectablePdf("Other Co secret beta policy text.")],
          { type: "application/pdf" },
        ),
        "other-secret.pdf",
      );
      const uploadB = await fetch(`${baseUrl}/api/documents/upload`, {
        method: "POST",
        headers: await authHeaders(TEST_AUTH_SUB_B),
        body: formB,
      });
      expect(uploadB.status).toBe(201);
      expect(geminiMock.lastEmbedArgs?.config?.taskType).toBe(
        "RETRIEVAL_DOCUMENT",
      );

      const listA = await fetch(`${baseUrl}/api/documents`, {
        headers: await authHeaders(TEST_AUTH_SUB_A),
      });
      const listABody = await listA.json();
      expect(listA.status).toBe(200);
      expect(listABody.documents.map((d: { filename: string }) => d.filename)).toEqual([
        "acme-secret.pdf",
      ]);

      const listB = await fetch(`${baseUrl}/api/documents`, {
        headers: await authHeaders(TEST_AUTH_SUB_B),
      });
      const listBBody = await listB.json();
      expect(listB.status).toBe(200);
      expect(listBBody.documents.map((d: { filename: string }) => d.filename)).toEqual([
        "other-secret.pdf",
      ]);

      const retrieveA = await fetch(`${baseUrl}/api/retrieve`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(await authHeaders(TEST_AUTH_SUB_A)),
        },
        body: JSON.stringify({ question: "secret policy", limit: 10 }),
      });
      const retrieveABody = await retrieveA.json();
      expect(retrieveA.status).toBe(200);
      expect(geminiMock.lastEmbedArgs?.config?.taskType).toBe(
        "RETRIEVAL_QUERY",
      );
      for (const row of retrieveABody.results) {
        expect(row.filename).toBe("acme-secret.pdf");
        expect(row.content).not.toMatch(/Other Co/i);
      }

      const chatA = await fetch(`${baseUrl}/api/chat`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(await authHeaders(TEST_AUTH_SUB_A)),
        },
        body: JSON.stringify({ question: "What is the secret policy?" }),
      });
      const chatABody = await chatA.json();
      expect(chatA.status).toBe(200);
      expect(geminiMock.lastGenerateArgs).not.toBeNull();
      for (const source of chatABody.sources ?? []) {
        expect(source.filename).toBe("acme-secret.pdf");
      }

      const spoofList = await fetch(`${baseUrl}/api/documents`, {
        headers: await authHeaders(TEST_AUTH_SUB_A, {
          businessId: TEST_BUSINESS_B,
        }),
      });
      expect(spoofList.status).toBe(403);
    });
  });

  test("resolveAuthorizedBusiness unit rules", () => {
    expect(resolveAuthorizedBusiness([], undefined)).toEqual({
      ok: false,
      statusCode: 403,
      error: "No business membership",
    });

    expect(
      resolveAuthorizedBusiness(
        [{ businessId: TEST_BUSINESS_A, role: "owner" }],
        undefined,
      ),
    ).toEqual({
      ok: true,
      businessId: TEST_BUSINESS_A,
      role: "owner",
    });

    expect(
      resolveAuthorizedBusiness(
        [
          { businessId: TEST_BUSINESS_A, role: "owner" },
          { businessId: TEST_BUSINESS_B, role: "member" },
        ],
        TEST_BUSINESS_B,
      ),
    ).toEqual({
      ok: false,
      statusCode: 403,
      error: "Invalid membership state",
    });

    expect(
      resolveAuthorizedBusiness(
        [{ businessId: TEST_BUSINESS_A, role: "owner" }],
        TEST_BUSINESS_B,
      ),
    ).toEqual({
      ok: false,
      statusCode: 403,
      error: "Forbidden",
    });
  });

  test("token constants are test-only fixtures", () => {
    expect(TEST_AUTH_ISSUER).toContain("local");
    expect(TEST_AUTH_AUDIENCE).toContain("test");
  });

  test("membership fixture can attach an extra user", async () => {
    const { userId } = await ensureTestMembership({
      auth0Sub: "auth0|extra-fixture",
      businessId: TEST_BUSINESS_A,
      role: "member",
    });
    expect(userId).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i,
    );
  });
});
