import { DEFAULT_CHAT_MODEL } from "../utils/models.js";

export const DEFAULT_RETRIEVE_LIMIT = 5;
export const MAX_RETRIEVE_LIMIT = 20;

export const MAX_HISTORY_MESSAGES = 6;
export const MAX_HISTORY_CHARS = 4000;

export const INSUFFICIENT_INFORMATION_ANSWER =
  "I don't have enough information in the available documents to answer that question.";

export const DEFAULT_REWRITE_CHAT_MODEL = DEFAULT_CHAT_MODEL;
export const REWRITE_TASK_MARKER = "REWRITE_RETRIEVAL_QUERY";

export const DEFAULT_EMBEDDING_MODEL = "gemini-embedding-001";
export const DEFAULT_EMBEDDING_DIMENSIONS = 768;
