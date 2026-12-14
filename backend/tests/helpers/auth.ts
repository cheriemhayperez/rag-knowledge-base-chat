import {
  SignJWT,
  importPKCS8,
  importSPKI,
  exportJWK,
  type JWK,
  type KeyLike,
} from "jose";
import type { RequestHandler } from "express";
import {
  getAuth0ClaimConnection,
  getAuth0ClaimEmail,
  getAuth0ClaimEmailVerified,
  authPayloadFromAccessTokenClaims,
} from "../../src/auth/accessTokenClaims.js";
import { createApp, type CreateAppOptions } from "../../src/app.js";
import { pool } from "../../src/config/database.js";
import { TEST_BUSINESS_A, TEST_BUSINESS_B } from "../fixtures/constants.js";

export const TEST_AUTH_ISSUER = "https://knowledgebasechat-test.local/";
export const TEST_AUTH_AUDIENCE = "https://knowledgebasechat-api-test";
export const TEST_AUTH_SUB_A = "auth0|test-user-a";
export const TEST_AUTH_SUB_B = "auth0|test-user-b";
export const TEST_AUTH_SUB_NONE = "auth0|test-user-none";
export const TEST_AUTH_SUB_MULTI = "auth0|test-user-multi";

/**
 * Fixed RSA keypair for Playwright only so FE workers and the backend test
 * server (separate processes) share the same JWKS. Not a production key.
 */
const TEST_PRIVATE_KEY_PKCS8 = `-----BEGIN PRIVATE KEY-----
MIIEvAIBADANBgkqhkiG9w0BAQEFAASCBKYwggSiAgEAAoIBAQCIaaDB2ZK7b7Z5
SxRaRuN5qypy16A4u2D4kJ+j4RbdcIQgnANaDZoQ52rZ8lsfSbyZ2fEIuHbk19dk
3dkPcceIP6y4CVLPxQKkmKn6DQfQq3SPiwzduw3ulNNCJ3rtLZeLo32ewxvTfTqm
A++4RR3oY/Z5eIqZIftVGoAD4e7PIR8mMDXjDtKGXuTxUDzNxO3JVjvp4qCitZ+k
Gu2m+RNY20n3kS1gK0plcIYOiD1GQ3eilsx45fHMza81d+ddYjTAF1D5eeETBieC
5lM1AL0mNnfcj/XnUWuk4ImA7ehumIjrNWdq3e4W/kfWqFFj15WahQs7A17yM+DG
78nvRonRAgMBAAECggEADuZuw03XK7cXmOcdCYFdvn/2SoYH/7pj7LKrZVSkUTrF
i+ROr2r17avBbZ392wyMV8fI/rlbb0KuSdu7pma4s0a1QILwMzajQ8RTKLd8p4va
1wUKujuA2ZMTAlJaqIaG259XjNxl8TNoERMz/445JpWoqfsDNJfUIqca3ZGzqpcc
P+YRZKOehsYPQkzbC0DgyKLMKRzGlV8kBUKDqCQuf6rawzsFyApWRv2EjA0Lh0Vg
oyc03o5QoissBRO2sOWGZ6yP0zSbJM701WzWWKkDnc54qZKN0tfX1o2FkxzwHOUN
tCqlZwPxN2PZCOFktFac+Ktp2TOHDyAoyagRtNnSGQKBgQC/wZgMnSoSr0YIiAzJ
HNaQM9T5gPVnB03VnoFJqScFr+hlIn3LEdKkysgbQi/M/iY1ZqmsOKG//Hq8RhGj
dX/0uHEsfDVHiJ/KC71V3yAedTyo5cno5w7ruDdP7Bmbw1LHpP/IVfbj6lFRiboO
bkcmlkeT5fPoRUTWYjme2sajtQKBgQC2HV0XImrisZ2kl5tFMnHguLoucLBw6D/P
urtZVVpfM7WZ0bQ0MGjV6A2xY6rwHk/vse1ycJwN5Ek3DWCWYtxI9pLwRIjWpHwD
gt2vBHiPtq051g/Usqs4p7evm6Q1t0ziyv95y1ildS4ePPc3gdiNzBkvbea9Vcro
EZtHyByXLQKBgCFJCYum/Fah9hYlB5MhXl1Jof5tVCu+KNSb3vVaV1u1XTGw+wT0
4wuX54RTyNhchWVfnLQ4YFtjCCsGPqmRC9T+7yY5qUXxgUshHox5Xqnqz8zBlnrH
IN/p6jAFW6yeCxB8o6mywlhtpA/zSEiY++DG1UXm9J+s5nYQNtBMSY7BAoGAQe4T
e4KcS4Gd3q58Ker/SynVTWbCmb2bDGs/1DGQTBL+VbeTk6lK6tXdzzCT++Ydbltt
6RZXiLfywZl4NDmKImgR/iXxnDNkKilAdFIcC3tI7z1N8eTVE+e0GkEwi7nWfeyb
3M3/Q7dOgOf1YAUEDyGqpH8XH8hlcuqc2rnZj+kCgYAbisURkpgjD2a3gtiIVyz9
kSJDNJdwLn6Bd/n99YrdHnM1d2iYcj8vP2np13pAiscJBmay47SGV39TmLNVrVAZ
/QeNytJeGlvF5r9dvF9kJk+rpmZjDmoWlXgTvWz362d11uDZ1Cr4htS5mMF9tZ1X
MfADRDS2ks1IHoj9sPoTQw==
-----END PRIVATE KEY-----`;

const TEST_PUBLIC_KEY_SPKI = `-----BEGIN PUBLIC KEY-----
MIIBIjANBgkqhkiG9w0BAQEFAAOCAQ8AMIIBCgKCAQEAiGmgwdmSu2+2eUsUWkbj
easqctegOLtg+JCfo+EW3XCEIJwDWg2aEOdq2fJbH0m8mdnxCLh25NfXZN3ZD3HH
iD+suAlSz8UCpJip+g0H0Kt0j4sM3bsN7pTTQid67S2Xi6N9nsMb0306pgPvuEUd
6GP2eXiKmSH7VRqAA+HuzyEfJjA14w7Shl7k8VA8zcTtyVY76eKgorWfpBrtpvkT
WNtJ95EtYCtKZXCGDog9RkN3opbMeOXxzM2vNXfnXWI0wBdQ+XnhEwYnguZTNQC9
JjZ33I/151FrpOCJgO3obpiI6zVnat3uFv5H1qhRY9eVmoULOwNe8jPgxu/J70aJ
0QIDAQAB
-----END PUBLIC KEY-----`;

type TestKeyState = {
  privateKey: KeyLike;
  publicJwk: JWK;
};

let keyStatePromise: Promise<TestKeyState> | null = null;

async function getTestKeys(): Promise<TestKeyState> {
  if (!keyStatePromise) {
    keyStatePromise = (async () => {
      const privateKey = await importPKCS8(TEST_PRIVATE_KEY_PKCS8, "RS256");
      const publicKey = await importSPKI(TEST_PUBLIC_KEY_SPKI, "RS256");
      const publicJwk = await exportJWK(publicKey);
      publicJwk.alg = "RS256";
      publicJwk.use = "sig";
      publicJwk.kid = "test-key-1";
      return { privateKey, publicJwk };
    })();
  }
  return keyStatePromise;
}

export async function signTestAccessToken(options: {
  sub: string;
  email?: string;
  expiresInSec?: number;
  audience?: string;
  issuer?: string;
  /** Namespaced invite claims (`https://knowledgebasechat-api/...`). */
  namespacedEmail?: string;
  emailVerified?: boolean;
  connection?: string;
}): Promise<string> {
  const { privateKey, publicJwk } = await getTestKeys();
  const now = Math.floor(Date.now() / 1000);
  const expiresInSec = options.expiresInSec ?? 60 * 60;
  const claims: Record<string, unknown> = {};
  if (options.email !== undefined) {
    claims.email = options.email;
  }
  if (options.namespacedEmail !== undefined) {
    claims[getAuth0ClaimEmail()] = options.namespacedEmail;
  }
  if (options.emailVerified !== undefined) {
    claims[getAuth0ClaimEmailVerified()] = options.emailVerified;
  }
  if (options.connection !== undefined) {
    claims[getAuth0ClaimConnection()] = options.connection;
  }
  return new SignJWT(claims)
    .setProtectedHeader({ alg: "RS256", kid: publicJwk.kid, typ: "JWT" })
    .setIssuer(options.issuer ?? TEST_AUTH_ISSUER)
    .setAudience(options.audience ?? TEST_AUTH_AUDIENCE)
    .setSubject(options.sub)
    .setIssuedAt(now)
    .setExpirationTime(now + expiresInSec)
    .sign(privateKey);
}

/**
 * Local JWKS-style verifier for Playwright. Not a production bypass —
 * only accepts tokens signed by the fixed test keypair above.
 */
export function createTestAccessTokenMiddleware(): RequestHandler {
  return async (req, res, next) => {
    try {
      const header = req.header("authorization") ?? "";
      const [scheme, token] = header.split(" ");
      if (scheme !== "Bearer" || !token) {
        res.status(401).json({ error: "Unauthorized" });
        return;
      }

      const { jwtVerify, importJWK } = await import("jose");
      const { publicJwk } = await getTestKeys();
      const key = await importJWK(publicJwk, "RS256");
      const { payload } = await jwtVerify(token, key, {
        issuer: TEST_AUTH_ISSUER,
        audience: TEST_AUTH_AUDIENCE,
        algorithms: ["RS256"],
      });

      const authPayload = authPayloadFromAccessTokenClaims(
        payload as Record<string, unknown>,
      );
      if (!authPayload) {
        res.status(401).json({ error: "Unauthorized" });
        return;
      }

      req.authPayload = authPayload;
      next();
    } catch {
      res.status(401).json({ error: "Unauthorized" });
    }
  };
}

export function createTestApp(
  options: Omit<CreateAppOptions, "verifyAccessToken"> = {},
) {
  return createApp({
    ...options,
    verifyAccessToken: createTestAccessTokenMiddleware(),
  });
}

export async function authHeaders(
  sub: string,
  extras?: { businessId?: string; email?: string },
): Promise<Record<string, string>> {
  const token = await signTestAccessToken({
    sub,
    email: extras?.email ?? `${sub.replace("|", ".")}@example.test`,
  });
  const headers: Record<string, string> = {
    Authorization: `Bearer ${token}`,
  };
  if (extras?.businessId) {
    headers["X-Business-Id"] = extras.businessId;
  }
  return headers;
}

export async function ensureTestUser(options: {
  auth0Sub: string;
  email?: string;
  status?: "active" | "disabled";
}): Promise<{ userId: string }> {
  const email =
    options.email ?? `${options.auth0Sub.replace("|", ".")}@example.test`;
  const status = options.status ?? "active";
  const userResult = await pool.query<{ id: string }>(
    `INSERT INTO users (auth0_sub, email, status)
     VALUES ($1, $2, $3)
     ON CONFLICT (auth0_sub) DO UPDATE
       SET email = EXCLUDED.email,
           status = EXCLUDED.status,
           updated_at = now()
     RETURNING id`,
    [options.auth0Sub, email, status],
  );
  return { userId: userResult.rows[0]!.id };
}

export async function ensureTestMembership(options: {
  auth0Sub: string;
  businessId: string;
  role?: "owner" | "admin" | "member";
  email?: string;
  membershipStatus?: "active" | "revoked";
  userStatus?: "active" | "disabled";
}): Promise<{ userId: string }> {
  const { userId } = await ensureTestUser({
    auth0Sub: options.auth0Sub,
    email: options.email,
    status: options.userStatus ?? "active",
  });

  const existing = await pool.query<{ businessId: string }>(
    `SELECT business_id AS "businessId"
     FROM business_memberships
     WHERE user_id = $1`,
    [userId],
  );
  if (
    existing.rows[0] &&
    existing.rows[0].businessId !== options.businessId
  ) {
    throw new Error(
      `Test fixture violation: ${options.auth0Sub} already belongs to another company`,
    );
  }

  await pool.query(
    `INSERT INTO business_memberships (user_id, business_id, role, status)
     VALUES ($1, $2, $3, $4)
     ON CONFLICT (user_id) DO UPDATE
       SET role = EXCLUDED.role,
           status = EXCLUDED.status,
           updated_at = now()
     WHERE business_memberships.business_id = EXCLUDED.business_id`,
    [
      userId,
      options.businessId,
      options.role ?? "member",
      options.membershipStatus ?? "active",
    ],
  );
  return { userId };
}

export async function countUsersByAuth0Sub(auth0Sub: string): Promise<number> {
  const result = await pool.query<{ n: string }>(
    `SELECT count(*)::text AS n FROM users WHERE auth0_sub = $1`,
    [auth0Sub],
  );
  return Number(result.rows[0]?.n ?? 0);
}

export async function clearAuthTestData(): Promise<void> {
  await pool.query("DELETE FROM invitations");
  await pool.query("DELETE FROM business_memberships");
  await pool.query("DELETE FROM users");
}

export async function seedDefaultAuthFixtures(): Promise<void> {
  await clearAuthTestData();
  await ensureTestMembership({
    auth0Sub: TEST_AUTH_SUB_A,
    businessId: TEST_BUSINESS_A,
    role: "owner",
  });
  await ensureTestMembership({
    auth0Sub: TEST_AUTH_SUB_B,
    businessId: TEST_BUSINESS_B,
    role: "member",
  });
  // Single-company rule: MULTI is a second owner on A only (not two businesses).
  await ensureTestMembership({
    auth0Sub: TEST_AUTH_SUB_MULTI,
    businessId: TEST_BUSINESS_A,
    role: "member",
  });
  // Provisioned user with zero memberships (closed resolution /api/me empty list).
  await ensureTestUser({
    auth0Sub: TEST_AUTH_SUB_NONE,
    email: "none@example.test",
    status: "active",
  });
}
