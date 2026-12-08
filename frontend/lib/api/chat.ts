import { ApiError } from "@/lib/api/documents";
import { getApiBaseUrl, getBusinessId } from "@/lib/config";
import type { ChatAnswerResult, ChatSource } from "@/types/chat";

function readErrorMessage(body: unknown, fallback: string): string {
  if (
    body &&
    typeof body === "object" &&
    "error" in body &&
    typeof (body as { error: unknown }).error === "string"
  ) {
    return (body as { error: string }).error;
  }

  return fallback;
}

function isChatSource(value: unknown): value is ChatSource {
  if (!value || typeof value !== "object") {
    return false;
  }

  const source = value as Record<string, unknown>;
  return (
    typeof source.chunkId === "string" &&
    typeof source.documentId === "string" &&
    typeof source.filename === "string" &&
    typeof source.chunkIndex === "number" &&
    typeof source.similarity === "number"
  );
}

function isChatAnswerResult(body: unknown): body is ChatAnswerResult {
  if (!body || typeof body !== "object") {
    return false;
  }

  const value = body as Record<string, unknown>;
  return (
    typeof value.businessId === "string" &&
    typeof value.question === "string" &&
    typeof value.answer === "string" &&
    Array.isArray(value.sources) &&
    value.sources.every(isChatSource)
  );
}

export async function askQuestion(question: string): Promise<ChatAnswerResult> {
  const businessId = getBusinessId();
  if (!businessId) {
    throw new ApiError(
      "NEXT_PUBLIC_BUSINESS_ID is not configured. Add a businesses.id UUID to frontend/.env.local.",
      400,
    );
  }

  let response: Response;
  try {
    response = await fetch(`${getApiBaseUrl()}/api/chat`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ businessId, question }),
    });
  } catch {
    throw new ApiError(
      "Unable to reach the API. Check that the backend is running and try again.",
      0,
    );
  }

  let body: unknown = null;
  try {
    body = await response.json();
  } catch {
    body = null;
  }

  if (!response.ok) {
    throw new ApiError(
      readErrorMessage(body, "Failed to generate chat answer"),
      response.status,
    );
  }

  if (!isChatAnswerResult(body)) {
    throw new ApiError("Unexpected chat response from the server.", 500);
  }

  return body;
}
