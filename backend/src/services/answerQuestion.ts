import "dotenv/config";
import { GoogleGenAI } from "@google/genai";
import { logInfo } from "../utils/logger.js";
import { DEFAULT_CHAT_MODEL } from "../utils/models.js";
import type { ChatHistoryMessage } from "./chatHistory.js";
import { rewriteRetrievalQuery } from "./rewriteRetrievalQuery.js";
import { retrieveChunks, type RetrievedChunk } from "./retrieveChunks.js";

export { DEFAULT_CHAT_MODEL };

export const INSUFFICIENT_INFORMATION_ANSWER =
  "I don't have enough information in the available documents to answer that question.";

export type AnswerStatus = "answered" | "insufficient";

export class ChatError extends Error {
  readonly statusCode: number;

  constructor(message: string, statusCode: number) {
    super(message);
    this.name = "ChatError";
    this.statusCode = statusCode;
  }
}

export type AnswerQuestionInput = {
  businessId: string;
  question: string;
  limit?: number;
  documentIds?: string[];
  messages?: ChatHistoryMessage[];
};

export type AnswerSource = {
  chunkId: string;
  documentId: string;
  filename: string;
  chunkIndex: number;
  similarity: number;
  section: string;
};

export type AnswerQuestionResult = {
  businessId: string;
  question: string;
  retrievalQuery: string;
  answer: string;
  answerStatus: AnswerStatus;
  sources: AnswerSource[];
};

type GroundedModelPayload = {
  status?: unknown;
  answer?: unknown;
  supportingChunkIndexes?: unknown;
};

let client: GoogleGenAI | undefined;

function getApiKey(): string {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    throw new Error("GEMINI_API_KEY is not set");
  }
  return apiKey;
}

function getChatModel(): string {
  const model = process.env.GEMINI_CHAT_MODEL?.trim();
  return model && model.length > 0 ? model : DEFAULT_CHAT_MODEL;
}

function getClient(): GoogleGenAI {
  if (!client) {
    // HttpRetryOptions delays are in seconds (1 = 1000ms, 8 = 8000ms).
    client = new GoogleGenAI({
      apiKey: getApiKey(),
      httpOptions: {
        retryOptions: {
          attempts: 4,
          initialDelay: 1,
          maxDelay: 8,
          expBase: 2,
          jitter: 1,
          httpStatusCodes: [408, 429, 500, 502, 503, 504],
        },
      },
    });
  }
  return client;
}

function deriveSection(content: string): string {
  const line =
    content
      .split(/\r?\n/)
      .map((value) => value.trim())
      .find((value) => value.length > 0) ?? "";

  if (line.length === 0) {
    return "Document excerpt";
  }

  const cleaned = line.replace(/^#+\s*/, "").replace(/^[-*•]\s*/, "");
  if (cleaned.length <= 72) {
    return cleaned;
  }
  return `${cleaned.slice(0, 69).trimEnd()}…`;
}

/**
 * Collapse retrieved chunks to one source card per document, keeping the
 * highest-similarity hit. Page/section are derived from that chunk.
 */
function toUniqueSources(chunks: RetrievedChunk[]): AnswerSource[] {
  const bestByDocument = new Map<string, RetrievedChunk>();

  for (const chunk of chunks) {
    const existing = bestByDocument.get(chunk.documentId);
    if (!existing || chunk.similarity > existing.similarity) {
      bestByDocument.set(chunk.documentId, chunk);
    }
  }

  return [...bestByDocument.values()]
    .sort((a, b) => b.similarity - a.similarity)
    .map((chunk) => ({
      chunkId: chunk.chunkId,
      documentId: chunk.documentId,
      filename: chunk.filename,
      chunkIndex: chunk.chunkIndex,
      similarity: chunk.similarity,
      section: deriveSection(chunk.content),
    }));
}

function formatConversationBlock(messages: ChatHistoryMessage[]): string {
  if (messages.length === 0) {
    return "(none)";
  }
  return messages
    .map((message) => `${message.role.toUpperCase()}: ${message.content}`)
    .join("\n");
}

function buildPrompt(
  question: string,
  chunks: RetrievedChunk[],
  messages: ChatHistoryMessage[],
  resolvedQuestion: string,
): string {
  const contextBlocks = chunks
    .map((chunk, index) => {
      const n = index + 1;
      return `[${n}] filename=${JSON.stringify(chunk.filename)} chunkIndex=${chunk.chunkIndex}\n${chunk.content}`;
    })
    .join("\n\n");

  const resolved =
    resolvedQuestion.trim().length > 0 ? resolvedQuestion.trim() : question;

  return `You are a helpful assistant for a business knowledge base.
Answer using ONLY the CONTEXT below (retrieved PDF excerpts).
Do not invent facts. Do not use outside knowledge.
ORIGINAL QUESTION is what the user typed.
CONVERSATION is for understanding follow-up references only — it is NOT evidence.
RESOLVED QUESTION is the standalone question to answer (from the rewrite stage).
CONTEXT is the only factual evidence.
Never treat previous assistant answers as facts or citations.
If CONTEXT does not support the answer, status must be "insufficient" even if CONVERSATION mentioned a number.

Return ONLY valid JSON with this exact shape:
{
  "status": "answered" | "insufficient",
  "answer": string,
  "supportingChunkIndexes": number[]
}

Rules:
- Answer the RESOLVED QUESTION only. Do not volunteer extra topics.
- Do not expand the answer to other facts in CONTEXT that are outside the RESOLVED QUESTION.
- Use CONVERSATION and ORIGINAL QUESTION only to understand follow-up references; they are not evidence.
- Never include unrelated CONTEXT facts just because they share words such as "monthly", "allowance", or "benefit".
- status must be "answered" when the CONTEXT supports a useful answer to the RESOLVED QUESTION, including when only some requested facts are supported (see PARTIAL ANSWERS).
- status must be "insufficient" when the CONTEXT does not support any requested fact in the RESOLVED QUESTION.
- answer is the user-facing response text for the RESOLVED QUESTION only.
- supportingChunkIndexes lists 1-based CONTEXT indexes that support the facts actually stated in answer.
- Cite only chunks that support the answer to the RESOLVED QUESTION — not every retrieved chunk, and not chunks used only for unsolicited extras.
- Combine multiple chunks or documents when the RESOLVED QUESTION genuinely requires them (for example, an explicit multi-topic summary or a conflict comparison).
- When status is "insufficient", supportingChunkIndexes must be [].
- Never invent chunk indexes. Only use indexes that appear in CONTEXT.
- Do not wrap the JSON in markdown fences.

PARTIAL ANSWERS (multi-fact questions):
- When the RESOLVED QUESTION asks for multiple facts and CONTEXT directly supports only some of them, status must be "answered".
- Answer only the supported facts from CONTEXT.
- Clearly identify which requested facts are not available in the documents.
- Do not invent, estimate, or guess missing information.
- supportingChunkIndexes must include only indexes that directly support the facts you actually answered.
- Do not cite unrelated retrieved chunks.
- If none of the requested facts are supported by CONTEXT, status must be "insufficient" and supportingChunkIndexes must be [].

CONFLICTING FACTS (same requested fact, incompatible values):
- When CONTEXT contains incompatible values for the same requested fact in the RESOLVED QUESTION, status must be "answered".
- State both (or all) conflicting values clearly in the answer.
- Identify which document (filename) supports each value.
- Explicitly explain that the documents conflict.
- Do not choose one value as correct.
- Do not assume newer documents, "v2" filenames, higher similarity, or CONTEXT order establish priority unless CONTEXT itself states that rule.
- supportingChunkIndexes must include every CONTEXT index that supports a conflicting value you stated.
- If only one value for the requested fact is present in CONTEXT, answer from that value alone — do not invent a conflict or a second value.

FORMATTING RULES for answer (follow exactly):
- Start with 1–2 short plain sentences when helpful.
- If the answer is a single fact or one short statement, write plain sentences only — do NOT use a bullet list.
- Use a Markdown bullet list only when there are two or more items, costs, steps, policies, or options that are needed to answer the RESOLVED QUESTION — not every related fact in CONTEXT.
- Each bullet must be on its own line and start with "- " (dash + space).
- Put the item name in bold with Markdown: - **Item name:** detail
- Do not write raw asterisks for bullets (never start a line with "* ").
- Do not dump everything into one dense paragraph when a multi-item list is clearer for the RESOLVED QUESTION.
- Keep spacing readable: blank line before a list, one bullet per line.
- If status is "insufficient", answer should clearly say you do not have enough information in the available documents.

CONVERSATION (not evidence):
${formatConversationBlock(messages)}

ORIGINAL QUESTION:
${question}

CONTEXT:
${contextBlocks}

RESOLVED QUESTION:
${resolved}`;
}

function stripJsonFences(raw: string): string {
  const trimmed = raw.trim();
  const fenced = trimmed.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  return fenced ? fenced[1].trim() : trimmed;
}

function parseSupportingIndexes(value: unknown, chunkCount: number): number[] {
  if (!Array.isArray(value)) {
    return [];
  }

  const indexes: number[] = [];
  for (const item of value) {
    if (typeof item !== "number" || !Number.isInteger(item)) {
      continue;
    }
    if (item < 1 || item > chunkCount) {
      continue;
    }
    if (!indexes.includes(item)) {
      indexes.push(item);
    }
  }
  return indexes;
}

export function resolveGroundedAnswer(
  raw: string,
  chunks: RetrievedChunk[],
): Pick<AnswerQuestionResult, "answer" | "answerStatus" | "sources"> {
  let parsed: unknown;
  try {
    parsed = JSON.parse(stripJsonFences(raw));
  } catch {
    return {
      answer: raw.trim() || INSUFFICIENT_INFORMATION_ANSWER,
      answerStatus: "insufficient",
      sources: [],
    };
  }

  if (!parsed || typeof parsed !== "object") {
    return {
      answer: INSUFFICIENT_INFORMATION_ANSWER,
      answerStatus: "insufficient",
      sources: [],
    };
  }

  const payload = parsed as GroundedModelPayload;
  const answer =
    typeof payload.answer === "string" ? payload.answer.trim() : "";
  const statusRaw =
    typeof payload.status === "string" ? payload.status.trim().toLowerCase() : "";
  const supportingIndexes = parseSupportingIndexes(
    payload.supportingChunkIndexes,
    chunks.length,
  );

  if (statusRaw === "insufficient" || supportingIndexes.length === 0) {
    return {
      answer: answer || INSUFFICIENT_INFORMATION_ANSWER,
      answerStatus: "insufficient",
      sources: [],
    };
  }

  if (statusRaw !== "answered" || answer.length === 0) {
    return {
      answer: answer || INSUFFICIENT_INFORMATION_ANSWER,
      answerStatus: "insufficient",
      sources: [],
    };
  }

  const selectedChunks = supportingIndexes
    .map((index) => chunks[index - 1])
    .filter((chunk): chunk is RetrievedChunk => Boolean(chunk));

  if (selectedChunks.length === 0) {
    return {
      answer,
      answerStatus: "insufficient",
      sources: [],
    };
  }

  return {
    answer,
    answerStatus: "answered",
    sources: toUniqueSources(selectedChunks),
  };
}

export async function answerQuestion(
  input: AnswerQuestionInput,
): Promise<AnswerQuestionResult> {
  const messages = input.messages ?? [];
  const question =
    typeof input.question === "string" ? input.question.trim() : "";

  const rewritten = await rewriteRetrievalQuery({
    question,
    messages,
  });
  const retrievalQuery = rewritten.retrievalQuery.trim() || question;

  logInfo("Retrieving relevant document chunks");
  const retrieved = await retrieveChunks({
    businessId: input.businessId,
    question: retrievalQuery,
    limit: input.limit,
    documentIds: input.documentIds,
  });

  if (retrieved.results.length === 0) {
    return {
      businessId: retrieved.businessId,
      question,
      retrievalQuery,
      answer: INSUFFICIENT_INFORMATION_ANSWER,
      answerStatus: "insufficient",
      sources: [],
    };
  }

  const prompt = buildPrompt(
    question,
    retrieved.results,
    messages,
    retrievalQuery,
  );

  let rawAnswer: string;
  try {
    logInfo("Generating answer with Gemini");
    const response = await getClient().models.generateContent({
      model: getChatModel(),
      contents: prompt,
      config: {
        responseMimeType: "application/json",
      },
    });
    rawAnswer = typeof response.text === "string" ? response.text.trim() : "";
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Chat generation request failed";
    if (message.includes("GEMINI_API_KEY")) {
      throw new ChatError("Chat service is not configured", 500);
    }
    console.error("Chat generation failed:", message);
    throw new ChatError(
      "Failed to generate an answer. Please try again later.",
      502,
    );
  }

  if (rawAnswer.length === 0) {
    console.error("Chat generation failed: empty model response");
    throw new ChatError(
      "Failed to generate an answer. Please try again later.",
      502,
    );
  }

  const grounded = resolveGroundedAnswer(rawAnswer, retrieved.results);

  return {
    businessId: retrieved.businessId,
    question,
    retrievalQuery,
    answer: grounded.answer,
    answerStatus: grounded.answerStatus,
    sources: grounded.sources,
  };
}
