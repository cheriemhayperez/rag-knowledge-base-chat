import { fetchJson } from "@/lib/api/client";
import { ApiError } from "@/lib/api/errors";
import { getApiBaseUrl, getBusinessId } from "@/lib/config";
import type {
  AskQuestionOptions,
  ChatAnswerResult,
  ChatSource,
} from "@/features/chat/types/chat";

function isChatSource(value: unknown): value is ChatSource {
  if (!value || typeof value !== "object") {
    return false;
  }

  const source = value as Record<string, unknown>;
  const sectionOk =
    source.section === undefined || typeof source.section === "string";

  return (
    typeof source.chunkId === "string" &&
    typeof source.documentId === "string" &&
    typeof source.filename === "string" &&
    typeof source.chunkIndex === "number" &&
    typeof source.similarity === "number" &&
    sectionOk
  );
}

function isChatAnswerStatus(
  value: unknown,
): value is ChatAnswerResult["answerStatus"] {
  return value === undefined || value === "answered" || value === "insufficient";
}

function isChatAnswerResult(body: unknown): body is ChatAnswerResult {
  if (!body || typeof body !== "object") {
    return false;
  }

  const value = body as Record<string, unknown>;
  const retrievalQueryOk =
    value.retrievalQuery === undefined ||
    typeof value.retrievalQuery === "string";

  return (
    typeof value.businessId === "string" &&
    typeof value.question === "string" &&
    typeof value.answer === "string" &&
    retrievalQueryOk &&
    isChatAnswerStatus(value.answerStatus) &&
    Array.isArray(value.sources) &&
    value.sources.every(isChatSource)
  );
}

export async function askQuestion(
  question: string,
  options: AskQuestionOptions = {},
  signal?: AbortSignal,
): Promise<ChatAnswerResult> {
  const businessId = getBusinessId();
  if (!businessId) {
    throw new ApiError(
      "NEXT_PUBLIC_BUSINESS_ID is not configured. Add a businesses.id UUID to frontend/.env.local.",
      400,
    );
  }

  const payload: Record<string, unknown> = { businessId, question };
  if (options.documentIds && options.documentIds.length > 0) {
    payload.documentIds = options.documentIds;
  }
  if (options.messages && options.messages.length > 0) {
    payload.messages = options.messages;
  }

  return fetchJson(
    `${getApiBaseUrl()}/api/chat`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
      signal,
      errorFallback: "Failed to generate chat answer",
      invalidFallback: "Unexpected chat response from the server.",
    },
    isChatAnswerResult,
  );
}
