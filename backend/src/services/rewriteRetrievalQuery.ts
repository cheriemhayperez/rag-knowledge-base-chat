import "dotenv/config";
import { GoogleGenAI } from "@google/genai";
import type { ChatHistoryMessage } from "./chatHistory.js";
import { logInfo } from "../utils/logger.js";
import { DEFAULT_CHAT_MODEL } from "../utils/models.js";

export const DEFAULT_REWRITE_CHAT_MODEL = DEFAULT_CHAT_MODEL;

export const REWRITE_TASK_MARKER = "REWRITE_RETRIEVAL_QUERY";

export type RewriteRetrievalQueryInput = {
  question: string;
  messages: ChatHistoryMessage[];
};

export type RewriteRetrievalQueryResult = {
  dependsOnHistory: boolean;
  retrievalQuery: string;
  ambiguous: boolean;
};

type RewritePayload = {
  dependsOnHistory?: unknown;
  retrievalQuery?: unknown;
  ambiguous?: unknown;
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
  return model && model.length > 0 ? model : DEFAULT_REWRITE_CHAT_MODEL;
}

function getClient(): GoogleGenAI {
  if (!client) {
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

function stripJsonFences(raw: string): string {
  const trimmed = raw.trim();
  const fenced = trimmed.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  return fenced ? fenced[1].trim() : trimmed;
}

function buildRewritePrompt(
  question: string,
  messages: ChatHistoryMessage[],
): string {
  const historyBlock =
    messages.length === 0
      ? "(none)"
      : messages
          .map((message) => `${message.role.toUpperCase()}: ${message.content}`)
          .join("\n");

  return `${REWRITE_TASK_MARKER}
You rewrite follow-up questions into standalone retrieval queries for a PDF knowledge base.

CONVERSATION_HISTORY (for understanding only — not document evidence):
${historyBlock}

CURRENT_QUESTION:
${question}

Return ONLY valid JSON:
{
  "dependsOnHistory": boolean,
  "retrievalQuery": string,
  "ambiguous": boolean
}

Rules:
- If CURRENT_QUESTION is already standalone, set dependsOnHistory=false and retrievalQuery to the current question.
- If it depends on prior turns (pronouns, "that", "monthly", topic switches), set dependsOnHistory=true and write a clear standalone retrievalQuery.
- Use history only to resolve what is being asked. Do not treat assistant numbers as facts to embed as truth claims.
- If the referent is ambiguous, set ambiguous=true and still provide a best-effort retrievalQuery (or the current question).
- Do not wrap JSON in markdown fences.`;
}

function parseRewritePayload(
  raw: string,
  fallbackQuestion: string,
): RewriteRetrievalQueryResult {
  try {
    const parsed = JSON.parse(stripJsonFences(raw)) as RewritePayload;
    const retrievalQuery =
      typeof parsed.retrievalQuery === "string"
        ? parsed.retrievalQuery.trim()
        : "";
    return {
      dependsOnHistory: Boolean(parsed.dependsOnHistory),
      retrievalQuery: retrievalQuery.length > 0 ? retrievalQuery : fallbackQuestion,
      ambiguous: Boolean(parsed.ambiguous),
    };
  } catch {
    return {
      dependsOnHistory: false,
      retrievalQuery: fallbackQuestion,
      ambiguous: false,
    };
  }
}


export async function rewriteRetrievalQuery(
  input: RewriteRetrievalQueryInput,
): Promise<RewriteRetrievalQueryResult> {
  const question = input.question.trim();
  if (question.length === 0) {
    return {
      dependsOnHistory: false,
      retrievalQuery: question,
      ambiguous: false,
    };
  }

  if (input.messages.length === 0) {
    return {
      dependsOnHistory: false,
      retrievalQuery: question,
      ambiguous: false,
    };
  }

  const prompt = buildRewritePrompt(question, input.messages);

  try {
    logInfo("Rewriting follow-up into a retrieval query");
    const response = await getClient().models.generateContent({
      model: getChatModel(),
      contents: prompt,
      config: {
        responseMimeType: "application/json",
      },
    });
    const raw = typeof response.text === "string" ? response.text.trim() : "";
    if (raw.length === 0) {
      console.error("Rewrite failed: empty model response; using raw question");
      return {
        dependsOnHistory: false,
        retrievalQuery: question,
        ambiguous: false,
      };
    }
    return parseRewritePayload(raw, question);
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Rewrite request failed";
    console.error("Rewrite failed; using raw question:", message);
    return {
      dependsOnHistory: false,
      retrievalQuery: question,
      ambiguous: false,
    };
  }
}
