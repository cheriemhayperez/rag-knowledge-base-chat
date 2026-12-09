import { Router } from "express";
import { ChatError, answerQuestion } from "../services/answerQuestion.js";
import {
  ChatHistoryError,
  parseAndBoundMessages,
} from "../services/chatHistory.js";
import { RetrieveError } from "../services/retrieveChunks.js";
import { logInfo } from "../utils/logger.js";

export const chatRouter = Router();

function parseDocumentIds(value: unknown): string[] | undefined {
  if (value === undefined || value === null) {
    return undefined;
  }
  if (!Array.isArray(value)) {
    throw new RetrieveError("documentIds must be an array of UUIDs", 400);
  }
  if (value.length === 0) {
    return [];
  }
  if (!value.every((item) => typeof item === "string")) {
    throw new RetrieveError("documentIds must be an array of UUIDs", 400);
  }
  return value;
}

/**
 * POST /api/chat
 * JSON: { businessId, question, limit?, documentIds?, messages? }
 * businessId is a temporary testing selector — not authorization.
 * documentIds is optional; omit or [] to search all ready documents.
 * messages is optional prior turns; omit or [] keeps single-turn behavior.
 */
chatRouter.post("/", async (req, res) => {
  try {
    logInfo("Validating request");

    const businessId =
      typeof req.body?.businessId === "string" ? req.body.businessId : "";
    const question =
      typeof req.body?.question === "string" ? req.body.question : "";
    const limit =
      req.body?.limit === undefined ? undefined : Number(req.body.limit);

    if (req.body?.limit !== undefined && Number.isNaN(limit)) {
      res.status(400).json({ error: "limit must be a positive integer" });
      return;
    }

    const documentIds = parseDocumentIds(req.body?.documentIds);
    const messages = parseAndBoundMessages(req.body?.messages);

    const result = await answerQuestion({
      businessId,
      question,
      limit,
      documentIds,
      messages,
    });

    logInfo("Request completed");
    res.status(200).json(result);
  } catch (error) {
    if (
      error instanceof RetrieveError ||
      error instanceof ChatError ||
      error instanceof ChatHistoryError
    ) {
      res.status(error.statusCode).json({ error: error.message });
      return;
    }

    const message =
      error instanceof Error ? error.message : "Chat request failed";
    console.error("Chat request failed:", message);
    res.status(500).json({ error: "Failed to generate chat answer" });
  }
});
