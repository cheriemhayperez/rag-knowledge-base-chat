import { Router } from "express";
import {
  hasAnyMembershipForUser,
  listActiveMembershipsForUser,
} from "../services/memberships.js";
import { loadProvisionedUser } from "../services/users.js";

export const meRouter = Router();

meRouter.get("/", async (req, res) => {
  try {
    const loaded = await loadProvisionedUser(req.authPayload?.sub);
    if (!loaded.ok) {
      res.status(loaded.statusCode).json({ error: loaded.error });
      return;
    }

    const memberships = await listActiveMembershipsForUser(loaded.user.id);
    if (memberships.length === 0) {
      const hadMembership = await hasAnyMembershipForUser(loaded.user.id);
      if (hadMembership) {
        res.status(403).json({ error: "Membership was revoked" });
        return;
      }
    }

    res.status(200).json({
      user: {
        id: loaded.user.id,
        auth0Sub: loaded.user.auth0Sub,
        email: loaded.user.email,
      },
      memberships: memberships.map((row) => ({
        businessId: row.businessId,
        role: row.role,
      })),
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to load profile";
    console.error("GET /api/me failed:", message);
    res.status(500).json({ error: "Failed to load profile" });
  }
});
