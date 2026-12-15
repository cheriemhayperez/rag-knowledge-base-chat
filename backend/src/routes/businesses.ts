import { Router } from "express";
import {
  BusinessProvisionError,
  provisionBusinessWithOwner,
} from "../services/provisionBusiness.js";

export const businessesRouter = Router();

businessesRouter.post("/", async (req, res) => {
  try {
    const payload = req.authPayload;
    const auth0Sub = payload?.sub?.trim() ?? "";
    if (!payload || !auth0Sub) {
      res.status(401).json({ error: "Unauthorized" });
      return;
    }

    const name = typeof req.body?.name === "string" ? req.body.name : undefined;
    const slug = typeof req.body?.slug === "string" ? req.body.slug : undefined;
    if (name === undefined) {
      res.status(400).json({ error: "name is required" });
      return;
    }
    if (slug === undefined) {
      res.status(400).json({ error: "slug is required" });
      return;
    }

    const email = payload.namespacedEmail ?? payload.email ?? null;

    const result = await provisionBusinessWithOwner({
      name,
      slug,
      auth0Sub,
      email,
    });

    res.status(201).json({
      business: result.business,
      membership: result.membership,
    });
  } catch (error) {
    if (error instanceof BusinessProvisionError) {
      res.status(error.statusCode).json({ error: error.message });
      return;
    }

    const message =
      error instanceof Error ? error.message : "Failed to create business";
    console.error("POST /api/businesses failed:", message);
    res.status(500).json({ error: "Failed to create business" });
  }
});
