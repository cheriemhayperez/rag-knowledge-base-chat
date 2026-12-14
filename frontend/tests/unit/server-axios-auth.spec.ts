import { expect, test } from "@playwright/test";
import axios from "axios";
import { createServerApiClient } from "../../lib/api/server-axios-impl";

test.describe("server Axios Auth0 request interceptor", () => {
  test("attaches Authorization Bearer from getAccessToken", async () => {
    const client = createServerApiClient({
      baseURL: "http://express.test",
      getAccessToken: async () => "server-unit-token",
    });

    client.defaults.adapter = (async (config: any) => {
      const headers = axios.AxiosHeaders.from(config.headers);
      return {
        data: { ok: true, authorization: headers.get("Authorization") },
        status: 200,
        statusText: "OK",
        headers: {},
        config,
      };
    }) as any;

    const response = await client.get("/api/me");
    expect(response.status).toBe(200);
    expect(response.data.authorization).toBe("Bearer server-unit-token");
  });

  test("preserves existing custom headers such as X-Business-Id", async () => {
    const client = createServerApiClient({
      baseURL: "http://express.test",
      getAccessToken: async () => "server-unit-token",
    });

    let seenAuth: string | null | undefined;
    let seenBusinessId: string | null | undefined;
    let seenContentType: string | null | undefined;

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    client.defaults.adapter = (async (config: any) => {
      const headers = axios.AxiosHeaders.from(config.headers);
      seenAuth = headers.get("Authorization");
      seenBusinessId = headers.get("X-Business-Id");
      seenContentType = headers.get("Content-Type");
      return {
        data: { ok: true },
        status: 200,
        statusText: "OK",
        headers: {},
        config,
      };
    }) as any;

    await client.post(
      "/api/users/invitations",
      { email: "member@example.test", role: "member" },
      {
        headers: {
          "Content-Type": "application/json",
          "X-Business-Id": "11111111-1111-4111-8111-111111111111",
        },
      },
    );

    expect(seenAuth).toBe("Bearer server-unit-token");
    expect(seenBusinessId).toBe("11111111-1111-4111-8111-111111111111");
    expect(seenContentType).toContain("application/json");
  });

  test("token retrieval failure rejects before the request is sent", async () => {
    let adapterCalled = false;
    const client = createServerApiClient({
      baseURL: "http://express.test",
      getAccessToken: async () => {
        throw new Error("Auth0 access token is unavailable for this session");
      },
    });

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    client.defaults.adapter = (async () => {
      adapterCalled = true;
      return {
        data: {},
        status: 200,
        statusText: "OK",
        headers: {},
        config: {},
      };
    }) as any;

    await expect(client.get("/api/documents")).rejects.toThrow(
      /access token is unavailable/i,
    );
    expect(adapterCalled).toBe(false);
  });

  test("does not enable withCredentials (no Auth0 cookie forwarding)", () => {
    const client = createServerApiClient({
      baseURL: "http://express.test",
      getAccessToken: async () => "token",
    });
    expect(client.defaults.withCredentials).toBe(false);
  });
});

test.describe("server-only Axios entry guard", () => {
  test("server-axios.ts is marked server-only (not for browser bundles)", async () => {
    const fs = await import("node:fs");
    const path = await import("node:path");
    const source = fs.readFileSync(
      path.resolve(__dirname, "../../lib/api/server-axios.ts"),
      "utf8",
    );
    expect(source).toMatch(/import\s+["']server-only["']/);
    expect(source).toContain("getServerAccessToken");
    expect(source).toContain("auth0.getAccessToken");
  });
});
