import { expect, test } from "@playwright/test";
import {
  buildAfterLoginPath,
  decideAfterLoginFromMe,
  resolvePostLoginDestination,
} from "../../lib/auth-after-login";

test.describe("after-login helpers", () => {
  test("resolvePostLoginDestination defaults and unwraps after-login", () => {
    expect(resolvePostLoginDestination(null)).toBe("/documents");
    expect(resolvePostLoginDestination("/chat")).toBe("/chat");
    expect(resolvePostLoginDestination("/auth/after-login")).toBe("/documents");
    expect(
      resolvePostLoginDestination("/auth/after-login?returnTo=%2Fteam"),
    ).toBe("/team");
  });

  test("unsafe external returnTo is rejected", () => {
    expect(resolvePostLoginDestination("https://evil.example/phish")).toBe(
      "/documents",
    );
    expect(resolvePostLoginDestination("//evil.example")).toBe("/documents");
    expect(buildAfterLoginPath("https://evil.example")).toBe(
      "/auth/after-login?returnTo=%2Fdocuments",
    );
  });

  test("empty memberships and unprovisioned 403 need onboarding", () => {
    expect(
      decideAfterLoginFromMe({
        status: 200,
        body: {
          user: {
            id: "11111111-1111-4111-8111-111111111111",
            auth0Sub: "auth0|none",
            email: null,
          },
          memberships: [],
        },
      }),
    ).toEqual({ kind: "needs_onboarding" });

    expect(
      decideAfterLoginFromMe({
        status: 403,
        body: { error: "User is not provisioned" },
      }),
    ).toEqual({ kind: "needs_onboarding" });
  });

  test("disabled and revoked 403 deny membership", () => {
    expect(
      decideAfterLoginFromMe({
        status: 403,
        body: { error: "User is disabled" },
      }),
    ).toEqual({ kind: "deny_membership" });

    expect(
      decideAfterLoginFromMe({
        status: 403,
        body: { error: "Membership was revoked" },
      }),
    ).toEqual({ kind: "deny_membership" });
  });

  test("network and 5xx are unavailable, not revoke", () => {
    expect(
      decideAfterLoginFromMe({
        status: null,
        body: null,
        networkError: true,
      }),
    ).toEqual({ kind: "unavailable" });
    expect(decideAfterLoginFromMe({ status: 503, body: {} })).toEqual({
      kind: "unavailable",
    });
    expect(decideAfterLoginFromMe({ status: 429, body: {} })).toEqual({
      kind: "unavailable",
    });
  });

  test("active memberships are allowed", () => {
    const me = {
      user: {
        id: "11111111-1111-4111-8111-111111111111",
        auth0Sub: "auth0|owner",
        email: "owner@example.test",
      },
      memberships: [
        {
          businessId: "11111111-1111-4111-8111-111111111111",
          role: "owner" as const,
        },
      ],
    };
    expect(decideAfterLoginFromMe({ status: 200, body: me })).toEqual({
      kind: "allow",
      me,
    });
  });
});
