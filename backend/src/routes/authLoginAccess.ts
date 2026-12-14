import { createHash, timingSafeEqual } from "node:crypto";
import { Router } from "express";
import { getAuth0ActionSecret } from "../config/env.js";
import { evaluateLoginAccess } from "../services/loginAccess.js";

export const authLoginAccessRouter = Router();

function readPresentedSecret(req: {
  header(name: string): string | undefined;
  body?: unknown;
}): string {
  const header =
    req.header("x-action-secret")?.trim() ||
    req.header("authorization")?.trim() ||
    "";
  if (header.toLowerCase().startsWith("bearer ")) {
    return header.slice("bearer ".length).trim();
  }
  if (header) {
    return header;
  }
  if (req.body && typeof req.body === "object" && !Array.isArray(req.body)) {
    const fromBody = (req.body as Record<string, unknown>).actionSecret;
    if (typeof fromBody === "string") {
      return fromBody.trim();
    }
  }
  return "";
}

function secretsMatch(presented: string, expected: string): boolean {
  if (!presented || !expected) {
    return false;
  }
  const a = createHash("sha256").update(presented, "utf8").digest();
  const b = createHash("sha256").update(expected, "utf8").digest();
  return timingSafeEqual(a, b);
}

/**
 * POST /auth/check-login-access
 * Called by the Auth0 Post-Login Action (server-to-server).
 * Auth: shared secret (AUTH0_ACTION_SECRET), not end-user JWT.
 */
authLoginAccessRouter.post("/check-login-access", async (req, res) => {
  try {
    const expected = getAuth0ActionSecret();
    if (!expected) {
      // Fail closed when the Action secret is not configured.
      res.status(503).json({ allow: false, error: "Access check unavailable" });
      return;
    }

    const presented = readPresentedSecret(req);
    if (!secretsMatch(presented, expected)) {
      res.status(401).json({ allow: false, error: "Unauthorized" });
      return;
    }

    const sub =
      typeof req.body?.sub === "string"
        ? req.body.sub
        : typeof req.body?.user_id === "string"
          ? req.body.user_id
          : "";
    const email =
      typeof req.body?.email === "string" ? req.body.email : undefined;

    const decision = await evaluateLoginAccess({
      auth0Sub: sub,
      email,
    });

    if (!decision.allow) {
      res.status(403).json({
        allow: false,
        reason: decision.reason,
        error: decision.message,
      });
      return;
    }

    res.status(200).json({
      allow: true,
      reason: decision.reason,
    });
  } catch {
    res.status(503).json({ allow: false, error: "Access check unavailable" });
  }
});
