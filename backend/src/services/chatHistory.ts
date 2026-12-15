import { MAX_HISTORY_CHARS, MAX_HISTORY_MESSAGES } from "../constants/rag.js";
import type { ChatHistoryMessage, ChatHistoryRole } from "../types/chat.js";

export { MAX_HISTORY_CHARS, MAX_HISTORY_MESSAGES };
export type { ChatHistoryMessage, ChatHistoryRole };

export class ChatHistoryError extends Error {
  readonly statusCode: number;

  constructor(message: string, statusCode = 400) {
    super(message);
    this.name = "ChatHistoryError";
    this.statusCode = statusCode;
  }
}

function isHistoryRole(value: unknown): value is ChatHistoryRole {
  return value === "user" || value === "assistant";
}


export function parseAndBoundMessages(value: unknown): ChatHistoryMessage[] {
  if (value === undefined || value === null) {
    return [];
  }

  if (!Array.isArray(value)) {
    throw new ChatHistoryError("messages must be an array");
  }

  const normalized: ChatHistoryMessage[] = [];
  for (const item of value) {
    if (!item || typeof item !== "object") {
      throw new ChatHistoryError(
        "messages entries must be objects with role and content",
      );
    }
    const entry = item as Record<string, unknown>;
    if (!isHistoryRole(entry.role)) {
      throw new ChatHistoryError(
        'messages[].role must be "user" or "assistant"',
      );
    }
    if (typeof entry.content !== "string") {
      throw new ChatHistoryError("messages[].content must be a string");
    }
    const content = entry.content.trim();
    if (content.length === 0) {
      throw new ChatHistoryError("messages[].content must be a non-empty string");
    }
    normalized.push({ role: entry.role, content });
  }

  return boundHistoryMessages(normalized);
}

export function boundHistoryMessages(
  messages: ChatHistoryMessage[],
): ChatHistoryMessage[] {
  if (messages.length === 0) {
    return [];
  }

  const byCount = messages.slice(-MAX_HISTORY_MESSAGES);
  let total = 0;
  const kept: ChatHistoryMessage[] = [];

  for (let index = byCount.length - 1; index >= 0; index -= 1) {
    const message = byCount[index]!;
    const nextTotal = total + message.content.length;
    if (kept.length > 0 && nextTotal > MAX_HISTORY_CHARS) {
      break;
    }
    kept.push(message);
    total = nextTotal;
  }

  return kept.reverse();
}
