import type { RequestHandler } from "express";
import { resolveTenant } from "./resolveTenant.js";
import { createAuth0AccessTokenMiddleware } from "./verifyAccessToken.js";

export function createRequireAuth(
  verifyAccessToken: RequestHandler = createAuth0AccessTokenMiddleware(),
): RequestHandler[] {
  return [verifyAccessToken, resolveTenant];
}
