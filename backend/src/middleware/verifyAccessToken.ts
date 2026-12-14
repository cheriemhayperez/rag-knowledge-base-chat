import type { RequestHandler } from "express";
import { auth, UnauthorizedError } from "express-oauth2-jwt-bearer";
import { authPayloadFromAccessTokenClaims } from "../auth/accessTokenClaims.js";
import {
  getAuth0Audience,
  getAuth0Domain,
  getAuth0IssuerBaseUrl,
} from "../config/env.js";

export function createAuth0AccessTokenMiddleware(): RequestHandler {
  const domain = getAuth0Domain();
  const audience = getAuth0Audience();
  const issuerBaseURL = getAuth0IssuerBaseUrl();
  void domain;
  const checkJwt = auth({
    audience,
    issuerBaseURL,
    tokenSigningAlg: "RS256",
  });

  return (req, res, next) => {
    checkJwt(req, res, (error) => {
      if (error) {
        const message =
          error instanceof UnauthorizedError
            ? "Unauthorized"
            : "Unauthorized";
        res.status(401).json({ error: message });
        return;
      }

      const payload = (
        req as { auth?: { payload?: Record<string, unknown> } }
      ).auth?.payload;
      const authPayload = authPayloadFromAccessTokenClaims(payload);
      if (!authPayload) {
        res.status(401).json({ error: "Unauthorized" });
        return;
      }

      req.authPayload = authPayload;
      next();
    });
  };
}
