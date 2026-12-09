import "dotenv/config";
import { GoogleGenAI } from "@google/genai";
import { logInfo } from "../utils/logger.js";
import { DEFAULT_CHAT_MODEL } from "../utils/models.js";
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

function buildPrompt(question: string, chunks: RetrievedChunk[]): string {
  const contextBlocks = chunks
    .map((chunk, index) => {
      const n = index + 1;
      return `[${n}] filename=${JSON.stringify(chunk.filename)} chunkIndex=${chunk.chunkIndex}\n${chunk.content}`;
    })
    .join("\n\n");

  return `You are a helpful assistant for a business knowledge base.
Answer using ONLY the CONTEXT below (retrieved PDF excerpts).
Do not invent facts. Do not use outside knowledge.
CONTEXT is the only factual evidence.
If CONTEXT does not support the answer, status must be "insufficient".

Return ONLY valid JSON with this exact shape:
{
  "status": "answered" | "insufficient",
  "answer": string,
  "supportingChunkIndexes": number[]
}

Rules:
- Answer the QUESTION only. Do not volunteer extra topics.
- status must be "answered" when the CONTEXT supports a useful answer to the QUESTION, including when only some requested facts are supported (see PARTIAL ANSWERS).
- status must be "insufficient" when the CONTEXT does not support any requested fact in the QUESTION.
- answer is the user-facing response text for the QUESTION only.
- supportingChunkIndexes lists 1-based CONTEXT indexes that support the facts actually stated in answer.
- Cite only chunks that support the answer — not every retrieved chunk.
- When status is "insufficient", supportingChunkIndexes must be [].
- Never invent chunk indexes. Only use indexes that appear in CONTEXT.
- Do not wrap the JSON in markdown fences.

PARTIAL ANSWERS (multi-fact questions):
- When the QUESTION asks for multiple facts and CONTEXT directly supports only some of them, status must be "answered".
- Answer only the supported facts from CONTEXT.
- Clearly identify which requested facts are not available in the documents.
- Do not invent, estimate, or guess missing information.
- supportingChunkIndexes must include only indexes that directly support the facts you actually answered.
- If none of the requested facts are supported by CONTEXT, status must be "insufficient" and supportingChunkIndexes must be [].

FORMATTING RULES for answer (follow exactly):
- Start with 1–2 short plain sentences when helpful.
- If the answer is a single fact or one short statement, write plain sentences only — do NOT use a bullet list.
- Use a Markdown bullet list only when there are two or more items, costs, steps, policies, or options.
- Each bullet must be on its own line and start with "- " (dash + space).
- Put the item name in bold with Markdown: - **Item name:** detail
- Do not write raw asterisks for bullets (never start a line with "* ").
- If status is "insufficient", answer should clearly say you do not have enough information in the available documents.

CONTEXT:
${contextBlocks}

QUESTION:
${question}`;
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
  const question =
    typeof input.question === "string" ? input.question.trim() : "";

  logInfo("Retrieving relevant document chunks");
  const retrieved = await retrieveChunks({
    businessId: input.businessId,
    question,
    limit: input.limit,
    documentIds: input.documentIds,
  });

  if (retrieved.results.length === 0) {
    return {
      businessId: retrieved.businessId,
      question,
      answer: INSUFFICIENT_INFORMATION_ANSWER,
      answerStatus: "insufficient",
      sources: [],
    };
  }

  const prompt = buildPrompt(question, retrieved.results);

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
    answer: grounded.answer,
    answerStatus: grounded.answerStatus,
    sources: grounded.sources,
  };
}
