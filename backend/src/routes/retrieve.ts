import { Router } from "express";
import { getRequestAuth } from "../middleware/authContext.js";
import {
  RetrieveError,
  retrieveChunks,
} from "../services/retrieveChunks.js";
import { logInfo } from "../utils/logger.js";

export const retrieveRouter = Router();

/**
 * POST /api/retrieve
 * JSON: { question, limit? }
 * businessId from authenticated membership (req.auth).
 */
retrieveRouter.post("/", async (req, res) => {
  try {
    logInfo("Validating request");

    const businessId = getRequestAuth(req)?.businessId;
    if (!businessId) {
      res.status(401).json({ error: "Unauthorized" });
      return;
    }

    const question =
      typeof req.body?.question === "string" ? req.body.question : "";
    const limit =
      req.body?.limit === undefined ? undefined : Number(req.body.limit);

    if (req.body?.limit !== undefined && Number.isNaN(limit)) {
      res.status(400).json({ error: "limit must be a positive integer" });
      return;
    }

    logInfo("Retrieving relevant document chunks");
    const result = await retrieveChunks({
      businessId,
      question,
      limit,
    });

    logInfo("Request completed");
    res.status(200).json(result);
  } catch (error) {
    if (error instanceof RetrieveError) {
      res.status(error.statusCode).json({ error: error.message });
      return;
    }

    const message =
      error instanceof Error ? error.message : "Chunk retrieval failed";
    console.error("Chunk retrieval failed:", message);
    res.status(500).json({ error: "Failed to retrieve chunks" });
  }
});
