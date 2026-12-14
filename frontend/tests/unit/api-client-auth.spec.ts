import { expect, test } from "@playwright/test";
import {
  applyBearerAuth,
  fetchJson,
  setAccessTokenProviderForTests,
} from "../../lib/api/client";
import { ApiError } from "../../lib/api/errors";

test.describe("fetchJson Auth0 Bearer integration", () => {
  test.afterEach(() => {
    setAccessTokenProviderForTests(null);
  });

  test("applyBearerAuth sets Authorization without dropping other headers", () => {
    const headers = new Headers({ "Content-Type": "application/json", "X-Test": "1" });
    applyBearerAuth(headers, "token-value");
    expect(headers.get("Authorization")).toBe("Bearer token-value");
    expect(headers.get("Content-Type")).toBe("application/json");
    expect(headers.get("X-Test")).toBe("1");
  });

  test("fetchJson attaches Authorization and preserves JSON body + Content-Type", async () => {
    setAccessTokenProviderForTests(async () => "unit-test-token");

    let seenAuth: string | null = null;
    let seenContentType: string | null = null;
    let seenBody = "";

    const originalFetch = globalThis.fetch;
    globalThis.fetch = async (_input, init) => {
      const headers = new Headers(init?.headers);
      seenAuth = headers.get("Authorization");
      seenContentType = headers.get("Content-Type");
      seenBody = String(init?.body ?? "");
      return new Response(
        JSON.stringify({
          businessId: "11111111-1111-4111-8111-111111111111",
          question: "hi",
          answer: "ok",
          sources: [],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      );
    };

    try {
      const result = await fetchJson(
        "http://example.test/api/chat",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ question: "hi" }),
          errorFallback: "chat failed",
          invalidFallback: "bad shape",
        },
        (body): body is {
          businessId: string;
          question: string;
          answer: string;
          sources: unknown[];
        } =>
          !!body &&
          typeof body === "object" &&
          typeof (body as { answer?: unknown }).answer === "string",
      );

      expect(seenAuth).toBe("Bearer unit-test-token");
      expect(seenContentType).toBe("application/json");
      expect(seenBody).toContain('"question":"hi"');
      expect(result.answer).toBe("ok");
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  test("token retrieval failure becomes ApiError 401 without calling fetch", async () => {
    setAccessTokenProviderForTests(async () => {
      throw new ApiError("Authentication required. Please sign in again.", 401);
    });

    let fetchCalled = false;
    const originalFetch = globalThis.fetch;
    globalThis.fetch = async () => {
      fetchCalled = true;
      return new Response("{}", { status: 200 });
    };

    try {
      await expect(
        fetchJson(
          "http://example.test/api/documents",
          {
            errorFallback: "list failed",
            invalidFallback: "bad",
          },
          (body): body is { ok: true } => false,
        ),
      ).rejects.toMatchObject({
        name: "ApiError",
        status: 401,
        message: "Authentication required. Please sign in again.",
      });
      expect(fetchCalled).toBe(false);
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  test("maps HTTP 401 and 403 without retrying", async () => {
    setAccessTokenProviderForTests(async () => "unit-test-token");
    let calls = 0;
    const originalFetch = globalThis.fetch;

    globalThis.fetch = async () => {
      calls += 1;
      return new Response(JSON.stringify({ error: "Unauthorized" }), {
        status: 401,
        headers: { "Content-Type": "application/json" },
      });
    };

    try {
      await expect(
        fetchJson(
          "http://example.test/api/documents",
          { errorFallback: "list failed", invalidFallback: "bad" },
          (body): body is object => true,
        ),
      ).rejects.toMatchObject({ status: 401, message: "Unauthorized" });
      expect(calls).toBe(1);
    } finally {
      globalThis.fetch = originalFetch;
    }

    calls = 0;
    globalThis.fetch = async () => {
      calls += 1;
      return new Response(JSON.stringify({ error: "No business membership" }), {
        status: 403,
        headers: { "Content-Type": "application/json" },
      });
    };

    try {
      await expect(
        fetchJson(
          "http://example.test/api/documents",
          { errorFallback: "list failed", invalidFallback: "bad" },
          (body): body is object => true,
        ),
      ).rejects.toMatchObject({
        status: 403,
        message: "No business membership",
      });
      expect(calls).toBe(1);
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  test("FormData upload keeps Bearer and omits Content-Type", async () => {
    setAccessTokenProviderForTests(async () => "unit-test-token");

    let seenAuth: string | null = null;
    let seenContentType: string | null = null;
    let seenBody: BodyInit | null | undefined;

    const originalFetch = globalThis.fetch;
    globalThis.fetch = async (_input, init) => {
      const headers = new Headers(init?.headers);
      seenAuth = headers.get("Authorization");
      seenContentType = headers.get("Content-Type");
      seenBody = init?.body ?? null;
      return new Response(
        JSON.stringify({
          documentId: "doc-1",
          businessId: "11111111-1111-4111-8111-111111111111",
          filename: "guide.pdf",
          fileType: "application/pdf",
          status: "ready",
          chunkCount: 1,
        }),
        { status: 201, headers: { "Content-Type": "application/json" } },
      );
    };

    const form = new FormData();
    form.append("file", new Blob(["%PDF-1.4"], { type: "application/pdf" }), "guide.pdf");

    try {
      await fetchJson(
        "http://example.test/api/documents/upload",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: form,
          errorFallback: "upload failed",
          invalidFallback: "bad shape",
        },
        (body): body is { documentId: string } =>
          !!body &&
          typeof body === "object" &&
          typeof (body as { documentId?: unknown }).documentId === "string",
      );

      expect(seenAuth).toBe("Bearer unit-test-token");
      expect(seenContentType).toBeNull();
      expect(seenBody).toBeInstanceOf(FormData);
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  test("auth:false skips token provider", async () => {
    let providerCalled = false;
    setAccessTokenProviderForTests(async () => {
      providerCalled = true;
      return "should-not-run";
    });

    const originalFetch = globalThis.fetch;
    globalThis.fetch = async (_input, init) => {
      const headers = new Headers(init?.headers);
      expect(headers.get("Authorization")).toBeNull();
      return new Response(JSON.stringify({ ok: true }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    };

    try {
      await fetchJson(
        "http://example.test/health",
        {
          auth: false,
          errorFallback: "fail",
          invalidFallback: "bad",
        },
        (body): body is { ok: true } =>
          !!body &&
          typeof body === "object" &&
          (body as { ok?: unknown }).ok === true,
      );
      expect(providerCalled).toBe(false);
    } finally {
      globalThis.fetch = originalFetch;
    }
  });
});
