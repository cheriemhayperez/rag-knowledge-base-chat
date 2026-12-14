import type { RequestHandler } from "express";
import { setRequestAuth } from "./authContext.js";
import {
  listActiveMembershipsForUser,
  readRequestedBusinessId,
  resolveAuthorizedBusiness,
} from "../services/memberships.js";
import { loadProvisionedUser } from "../services/users.js";

export const resolveTenant: RequestHandler = async (req, res, next) => {
  try {
    const loaded = await loadProvisionedUser(req.authPayload?.sub);
    if (!loaded.ok) {
      res.status(loaded.statusCode).json({ error: loaded.error });
      return;
    }

    const memberships = await listActiveMembershipsForUser(loaded.user.id);
    const requested = readRequestedBusinessId(req);
    const resolved = resolveAuthorizedBusiness(memberships, requested);

    if (!resolved.ok) {
      res.status(resolved.statusCode).json({ error: resolved.error });
      return;
    }

    setRequestAuth(req, {
      auth0Sub: loaded.user.auth0Sub,
      userId: loaded.user.id,
      businessId: resolved.businessId,
      role: resolved.role,
    });
    next();
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Authorization failed";
    console.error("Tenant resolution failed:", message);
    res.status(500).json({ error: "Failed to authorize request" });
  }
};
