import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { expect, test } from "@playwright/test";
import {
  getAuth0ClaimConnection,
  getAuth0ClaimEmail,
  getAuth0ClaimEmailVerified,
  authPayloadFromAccessTokenClaims,
} from "../../src/auth/accessTokenClaims.js";
import { acceptTrustedGoogleIdentity } from "../../src/auth/trustedGoogleIdentity.js";

const ACTION_NAMESPACE = "https://knowledgebasechat-api";
const ACTION_PATH = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../../docs/auth0-post-login-membership-action.js",
);

const requireAction = createRequire(import.meta.url);
const { onExecutePostLogin } = requireAction(ACTION_PATH) as {
  onExecutePostLogin: (
    event: Record<string, unknown>,
    api: ReturnType<typeof createApi>,
  ) => Promise<void>;
};

const MEMBERSHIP_URL = "https://api.example.test/auth/check-login-access";
const ACTION_SECRET = "test-action-secret-not-for-dashboard";

function createApi() {
  const claims: Record<string, unknown> = {};
  const denials: string[] = [];
  let idTokenWrites = 0;
  return {
    claims,
    denials,
    idTokenWrites: () => idTokenWrites,
    accessToken: {
      setCustomClaim(name: string, value: unknown) {
        claims[name] = value;
      },
    },
    idToken: {
      setCustomClaim() {
        idTokenWrites += 1;
      },
    },
    access: {
      deny(message: string) {
        denials.push(message);
      },
    },
  };
}

function googleEvent(overrides: {
  email?: string | null;
  emailVerified?: unknown;
  connectionName?: string | null;
  authorization?: unknown;
  secrets?: { MEMBERSHIP_CHECK_URL?: string; ACTION_SECRET?: string };
} = {}) {
  return {
    authorization: overrides.authorization,
    secrets: {
      MEMBERSHIP_CHECK_URL: MEMBERSHIP_URL,
      ACTION_SECRET,
      ...overrides.secrets,
    },
    user: {
      user_id: "google-oauth2|123456",
      email: overrides.email === undefined ? "Invitee@Example.COM" : overrides.email,
      email_verified: overrides.emailVerified === undefined ? true : overrides.emailVerified,
    },
    connection: {
      name:
        overrides.connectionName === undefined
          ? "google-oauth2"
          : overrides.connectionName,
    },
  };
}

async function mockFetch(handler: (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>) {
  const original = globalThis.fetch;
  globalThis.fetch = handler as typeof fetch;
  return () => {
    globalThis.fetch = original;
  };
}

function jsonResponse(status: number, body: unknown) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

test.describe("Auth0 Post-Login Action (docs)", () => {
  const previousNamespace = process.env.AUTH0_CLAIM_NAMESPACE;
  const previousAudience = process.env.AUTH0_AUDIENCE;

  test.beforeEach(() => {
    process.env.AUTH0_CLAIM_NAMESPACE = ACTION_NAMESPACE;
    process.env.AUTH0_AUDIENCE = ACTION_NAMESPACE;
  });

  test.afterEach(() => {
    if (previousNamespace === undefined) {
      delete process.env.AUTH0_CLAIM_NAMESPACE;
    } else {
      process.env.AUTH0_CLAIM_NAMESPACE = previousNamespace;
    }
    if (previousAudience === undefined) {
      delete process.env.AUTH0_AUDIENCE;
    } else {
      process.env.AUTH0_AUDIENCE = previousAudience;
    }
  });

  test("claim names match Express readers", () => {
    expect(getAuth0ClaimEmail()).toBe(`${ACTION_NAMESPACE}/email`);
    expect(getAuth0ClaimEmailVerified()).toBe(
      `${ACTION_NAMESPACE}/email_verified`,
    );
    expect(getAuth0ClaimConnection()).toBe(`${ACTION_NAMESPACE}/connection`);
  });

  test("sets access-token claims before allow and maps to trusted Google identity", async () => {
    let fetchStarted = false;
    const restore = await mockFetch(async () => {
      fetchStarted = true;
      return jsonResponse(200, { allow: true });
    });
    const api = createApi();
    try {
      await onExecutePostLogin(googleEvent({ authorization: undefined }), api);
    } finally {
      restore();
    }

    expect(fetchStarted).toBe(true);
    expect(api.denials).toEqual([]);
    expect(api.idTokenWrites()).toBe(0);
    expect(api.claims).toEqual({
      [getAuth0ClaimEmail()]: "Invitee@Example.COM",
      [getAuth0ClaimEmailVerified()]: true,
      [getAuth0ClaimConnection()]: "google-oauth2",
    });

    const identity = acceptTrustedGoogleIdentity(
      authPayloadFromAccessTokenClaims({
        sub: "google-oauth2|123456",
        ...api.claims,
      }),
    );
    expect(identity).toEqual({
      sub: "google-oauth2|123456",
      emailNormalized: "invitee@example.com",
      connection: "google-oauth2",
    });
  });

  test("omits empty email and unverified flag so invite accept cannot pass", async () => {
    const restore = await mockFetch(async () => jsonResponse(200, { allow: true }));
    const api = createApi();
    try {
      await onExecutePostLogin(
        googleEvent({
          email: "   ",
          emailVerified: false,
        }),
        api,
      );
    } finally {
      restore();
    }

    expect(api.denials).toEqual([]);
    expect(api.claims[getAuth0ClaimEmail()]).toBeUndefined();
    expect(api.claims[getAuth0ClaimEmailVerified()]).toBe(false);
    expect(api.claims[getAuth0ClaimConnection()]).toBe("google-oauth2");
    expect(
      acceptTrustedGoogleIdentity(
        authPayloadFromAccessTokenClaims({
          sub: "google-oauth2|123456",
          ...api.claims,
        }),
      ),
    ).toBeNull();
  });

  test("does not deny non-Google logins; GitHub claims cannot pass invite accept", async () => {
    const restore = await mockFetch(async () => jsonResponse(200, { allow: true }));
    const api = createApi();
    try {
      await onExecutePostLogin(
        googleEvent({
          connectionName: "github",
          email: "owner@example.com",
          emailVerified: true,
        }),
        api,
      );
    } finally {
      restore();
    }

    expect(api.denials).toEqual([]);
    expect(api.claims[getAuth0ClaimConnection()]).toBe("github");
    expect(
      acceptTrustedGoogleIdentity(
        authPayloadFromAccessTokenClaims({
          sub: "github|1",
          ...api.claims,
        }),
      ),
    ).toBeNull();
  });

  test("trims email and omits connection claim when name is missing", async () => {
    const restore = await mockFetch(async () => jsonResponse(200, { allow: true }));
    const api = createApi();
    try {
      await onExecutePostLogin(
        googleEvent({
          email: "  user@example.com  ",
          connectionName: null,
        }),
        api,
      );
    } finally {
      restore();
    }

    expect(api.claims[getAuth0ClaimEmail()]).toBe("user@example.com");
    expect(api.claims[getAuth0ClaimConnection()]).toBeUndefined();
    expect(api.denials).toEqual([]);
  });

  test("missing secrets deny after claims; does not call membership API", async () => {
    let fetched = false;
    const restore = await mockFetch(async () => {
      fetched = true;
      return jsonResponse(200, { allow: true });
    });
    const api = createApi();
    try {
      await onExecutePostLogin(
        googleEvent({
          secrets: { MEMBERSHIP_CHECK_URL: "", ACTION_SECRET: "" },
        }),
        api,
      );
    } finally {
      restore();
    }

    expect(fetched).toBe(false);
    expect(api.claims[getAuth0ClaimEmail()]).toBe("Invitee@Example.COM");
    expect(api.denials).toEqual(["Access check is not configured."]);
  });

  test("HTTP 403 denies membership without clearing claims", async () => {
    const restore = await mockFetch(async () => jsonResponse(403, { allow: false }));
    const api = createApi();
    try {
      await onExecutePostLogin(googleEvent(), api);
    } finally {
      restore();
    }

    expect(api.claims[getAuth0ClaimConnection()]).toBe("google-oauth2");
    expect(api.denials).toEqual([
      "You do not have access to this application. Your membership may be inactive or revoked.",
    ]);
  });

  test("invalid JSON, 401, and network errors fail closed", async () => {
    const cases: Array<() => Promise<Response>> = [
      async () => new Response("not-json", { status: 200 }),
      async () => jsonResponse(401, { error: "Unauthorized" }),
      async () => {
        throw new Error("network");
      },
    ];

    for (const handler of cases) {
      const restore = await mockFetch(handler);
      const api = createApi();
      try {
        await onExecutePostLogin(googleEvent(), api);
      } finally {
        restore();
      }
      expect(api.denials.length).toBe(1);
      expect(api.denials[0]).toMatch(/Unable to verify access/);
    }
  });

  test("POSTs membership check with action secret header", async () => {
    let requestUrl = "";
    let requestInit: RequestInit | undefined;
    const restore = await mockFetch(async (input, init) => {
      requestUrl = String(input);
      requestInit = init;
      return jsonResponse(200, { allow: true });
    });
    try {
      await onExecutePostLogin(googleEvent(), createApi());
    } finally {
      restore();
    }

    expect(requestUrl).toBe(MEMBERSHIP_URL);
    const headers = new Headers(requestInit?.headers);
    expect(headers.get("X-Action-Secret")).toBe(ACTION_SECRET);
    expect(headers.get("Content-Type")).toBe("application/json");
    expect(JSON.parse(String(requestInit?.body))).toEqual({
      sub: "google-oauth2|123456",
      email: "Invitee@Example.COM",
    });
  });
});
