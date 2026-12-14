import { expect, test } from "@playwright/test";
import {
  getAuth0ClaimConnection,
  getAuth0ClaimEmail,
  getAuth0ClaimEmailVerified,
  authPayloadFromAccessTokenClaims,
} from "../../src/auth/accessTokenClaims.js";
import { acceptTrustedGoogleIdentity } from "../../src/auth/trustedGoogleIdentity.js";
import type { AuthPayload } from "../../src/types/auth.js";

function googleClaims(overrides: Record<string, unknown> = {}) {
  return {
    sub: "google-oauth2|123456",
    [getAuth0ClaimEmail()]: "Invitee@Example.COM",
    [getAuth0ClaimEmailVerified()]: true,
    [getAuth0ClaimConnection()]: "google-oauth2",
    ...overrides,
  };
}

test.describe("authPayloadFromAccessTokenClaims", () => {
  test("requires a non-empty sub", () => {
    expect(authPayloadFromAccessTokenClaims({})).toBeNull();
    expect(authPayloadFromAccessTokenClaims({ sub: "  " })).toBeNull();
    expect(authPayloadFromAccessTokenClaims(null)).toBeNull();
  });

  test("copies typed namespaced claims and omits wrong types (fail-closed)", () => {
    const payload = authPayloadFromAccessTokenClaims({
      sub: "google-oauth2|1",
      email: "legacy@example.com",
      [getAuth0ClaimEmail()]: "ns@example.com",
      [getAuth0ClaimEmailVerified()]: true,
      [getAuth0ClaimConnection()]: "google-oauth2",
    });
    expect(payload).toEqual({
      sub: "google-oauth2|1",
      email: "legacy@example.com",
      namespacedEmail: "ns@example.com",
      emailVerified: true,
      connection: "google-oauth2",
    });

    const badTypes = authPayloadFromAccessTokenClaims({
      sub: "google-oauth2|1",
      [getAuth0ClaimEmail()]: 42,
      [getAuth0ClaimEmailVerified()]: "true",
      [getAuth0ClaimConnection()]: { name: "google-oauth2" },
    });
    expect(badTypes).toEqual({ sub: "google-oauth2|1" });
    expect(badTypes?.namespacedEmail).toBeUndefined();
    expect(badTypes?.emailVerified).toBeUndefined();
    expect(badTypes?.connection).toBeUndefined();
  });
});

test.describe("acceptTrustedGoogleIdentity", () => {
  test("accepts a valid Google identity from JWT-derived payload", () => {
    const authPayload = authPayloadFromAccessTokenClaims(googleClaims());
    const identity = acceptTrustedGoogleIdentity(authPayload);
    expect(identity).toEqual({
      sub: "google-oauth2|123456",
      emailNormalized: "invitee@example.com",
      connection: "google-oauth2",
    });
  });

  test("rejects missing subject", () => {
    const withoutSub: AuthPayload = {
      sub: "",
      namespacedEmail: "a@b.co",
      emailVerified: true,
      connection: "google-oauth2",
    };
    expect(acceptTrustedGoogleIdentity(withoutSub)).toBeNull();
    expect(acceptTrustedGoogleIdentity(null)).toBeNull();
    expect(acceptTrustedGoogleIdentity(undefined)).toBeNull();
  });

  test("rejects missing namespaced claims", () => {
    expect(
      acceptTrustedGoogleIdentity(
        authPayloadFromAccessTokenClaims({
          sub: "google-oauth2|1",
        }),
      ),
    ).toBeNull();

    expect(
      acceptTrustedGoogleIdentity(
        authPayloadFromAccessTokenClaims(
          googleClaims({ [getAuth0ClaimEmail()]: undefined }),
        ),
      ),
    ).toBeNull();

    expect(
      acceptTrustedGoogleIdentity(
        authPayloadFromAccessTokenClaims(
          googleClaims({ [getAuth0ClaimEmailVerified()]: undefined }),
        ),
      ),
    ).toBeNull();

    expect(
      acceptTrustedGoogleIdentity(
        authPayloadFromAccessTokenClaims(
          googleClaims({ [getAuth0ClaimConnection()]: undefined }),
        ),
      ),
    ).toBeNull();
  });

  test("rejects unverified email (not strictly true)", () => {
    expect(
      acceptTrustedGoogleIdentity(
        authPayloadFromAccessTokenClaims(
          googleClaims({ [getAuth0ClaimEmailVerified()]: false }),
        ),
      ),
    ).toBeNull();

    // Wrong type never lands on AuthPayload.emailVerified === true
    expect(
      acceptTrustedGoogleIdentity(
        authPayloadFromAccessTokenClaims(
          googleClaims({ [getAuth0ClaimEmailVerified()]: "true" }),
        ),
      ),
    ).toBeNull();
  });

  test("rejects wrong connection", () => {
    expect(
      acceptTrustedGoogleIdentity(
        authPayloadFromAccessTokenClaims(
          googleClaims({ [getAuth0ClaimConnection()]: "github" }),
        ),
      ),
    ).toBeNull();

    expect(
      acceptTrustedGoogleIdentity(
        authPayloadFromAccessTokenClaims(
          googleClaims({ [getAuth0ClaimConnection()]: "Username-Password-Authentication" }),
        ),
      ),
    ).toBeNull();
  });

  test("rejects invalid email and never trusts body-only fields", () => {
    expect(
      acceptTrustedGoogleIdentity(
        authPayloadFromAccessTokenClaims(
          googleClaims({ [getAuth0ClaimEmail()]: "not-an-email" }),
        ),
      ),
    ).toBeNull();

    expect(
      acceptTrustedGoogleIdentity(
        authPayloadFromAccessTokenClaims(
          googleClaims({ [getAuth0ClaimEmail()]: "  " }),
        ),
      ),
    ).toBeNull();

    // Body-shaped object is not AuthPayload — helper only accepts JWT-mapped payload
    const forgedBody = {
      sub: "google-oauth2|1",
      email: "forged@example.com",
      email_verified: true,
      connection: "google-oauth2",
    } as unknown as AuthPayload;
    expect(acceptTrustedGoogleIdentity(forgedBody)).toBeNull();
  });
});
