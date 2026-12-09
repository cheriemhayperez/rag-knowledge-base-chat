import { geminiMock } from "./state.mjs";

const DIMENSIONS = 768;

const INSUFFICIENT_INFORMATION_ANSWER =
  "I don't have enough information in the available documents to answer that question.";

// Same tokens → similar vectors (enough for ranking tests).
export function embeddingFromText(text, dimensions = DIMENSIONS) {
  const values = new Array(dimensions).fill(0);
  const tokens = String(text)
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter(Boolean);

  for (const token of tokens) {
    let hash = 2166136261;
    for (let i = 0; i < token.length; i += 1) {
      hash ^= token.charCodeAt(i);
      hash = Math.imul(hash, 16777619);
    }
    const index = hash >>> 0;
    values[index % dimensions] += 1;
    values[(index >>> 8) % dimensions] += 0.5;
  }

  if (tokens.length === 0) {
    values[0] = 1;
  }

  let sumSquares = 0;
  for (const value of values) {
    sumSquares += value * value;
  }
  const norm = Math.sqrt(sumSquares) || 1;
  return values.map((value) => value / norm);
}

function embedContents(contents) {
  if (Array.isArray(contents)) {
    return contents.map((item) => ({
      values: embeddingFromText(
        typeof item === "string" ? item : JSON.stringify(item),
      ),
    }));
  }
  return [
    {
      values: embeddingFromText(
        typeof contents === "string" ? contents : JSON.stringify(contents),
      ),
    },
  ];
}

function extractSection(contents, label) {
  const escaped = label.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const match = contents.match(
    new RegExp(`${escaped}:\\n([\\s\\S]*?)(?=\\n[A-Z][A-Z0-9_ ()]+:\\n|$)`),
  );
  return match?.[1]?.trim() ?? "";
}

function extractContextChunkBodies(context) {
  if (!context) {
    return [];
  }

  const bodies = [];
  const matches = context.matchAll(/\[\d+\][^\n]*\n([\s\S]*?)(?=\n\[\d+\]|$)/g);
  for (const match of matches) {
    const body = match[1]?.trim() ?? "";
    if (body.length > 0) {
      bodies.push(body);
    }
  }

  if (bodies.length > 0) {
    return bodies;
  }

  const fallbackLine =
    context
      .split("\n")
      .map((line) => line.trim())
      .find((line) => line.length > 0 && !line.startsWith("[")) ?? "";

  return fallbackLine ? [fallbackLine] : [];
}

function groundedJson(payload) {
  return {
    text: JSON.stringify(payload),
  };
}

/**
 * Default generateContent mock for grounded chat + rewrite prompts.
 * Chat expects JSON: { status, answer, supportingChunkIndexes }.
 */
function defaultGenerate(args) {
  const contents = String(args?.contents ?? "");

  // Follow-up rewrite prompts (not the grounded answer contract).
  if (contents.includes("REWRITE_RETRIEVAL_QUERY")) {
    const currentQuestion = extractSection(contents, "CURRENT_QUESTION");
    return groundedJson({
      dependsOnHistory: false,
      retrievalQuery: currentQuestion || "question",
      ambiguous: false,
    });
  }

  const context = extractSection(contents, "CONTEXT");
  const resolvedQuestion =
    extractSection(contents, "RESOLVED QUESTION") ||
    extractSection(contents, "QUESTION") ||
    extractSection(contents, "ORIGINAL QUESTION");

  const chunkBodies = extractContextChunkBodies(context);
  if (chunkBodies.length === 0) {
    return groundedJson({
      status: "insufficient",
      answer: INSUFFICIENT_INFORMATION_ANSWER,
      supportingChunkIndexes: [],
    });
  }

  // Leave conflict fixture: eighteen vs twenty two days in CONTEXT.
  const asksLeaveAllowance =
    /annual.?leave|leave.?allowance|AnnualLeaveAllowance/i.test(
      resolvedQuestion,
    );
  if (asksLeaveAllowance) {
    const eighteenMatch = context.match(
      /\[(\d+)\][^\n]*\n[^\n]*eighteen days/i,
    );
    const twentyTwoMatch = context.match(
      /\[(\d+)\][^\n]*\n[^\n]*twenty two days/i,
    );
    if (eighteenMatch && twentyTwoMatch) {
      const eighteenIndex = Number(eighteenMatch[1]);
      const twentyTwoIndex = Number(twentyTwoMatch[1]);
      const eighteenFilename =
        context.match(
          new RegExp(
            `\\[${eighteenIndex}\\] filename="([^"]+)"`,
          ),
        )?.[1] ?? "leave-policy.pdf";
      const twentyTwoFilename =
        context.match(
          new RegExp(
            `\\[${twentyTwoIndex}\\] filename="([^"]+)"`,
          ),
        )?.[1] ?? "leave-policy-v2.pdf";
      return groundedJson({
        status: "answered",
        answer:
          `The documents conflict on AcmeLeavePolicy AnnualLeaveAllowance. ` +
          `${eighteenFilename} states eighteen days per calendar year. ` +
          `${twentyTwoFilename} states twenty two days per calendar year. ` +
          `Neither value is treated as correct based on filename, version, or retrieval order.`,
        supportingChunkIndexes: [eighteenIndex, twentyTwoIndex],
      });
    }
  }

  const contextSnippet = chunkBodies[0].slice(0, 240);
  const questionSnippet = resolvedQuestion.slice(0, 80);
  const answer = questionSnippet
    ? `${contextSnippet} (re: ${questionSnippet})`
    : contextSnippet;

  return groundedJson({
    status: "answered",
    answer,
    supportingChunkIndexes: [1],
  });
}

export class GoogleGenAI {
  constructor() {
    this.models = {
      async embedContent(args) {
        geminiMock.lastEmbedArgs = args;
        if (geminiMock.missingKeyEmbed) {
          throw new Error("GEMINI_API_KEY is not set");
        }
        if (geminiMock.failEmbed) {
          throw new Error("provider unavailable");
        }
        if (typeof geminiMock.embedImpl === "function") {
          return geminiMock.embedImpl(args);
        }
        return { embeddings: embedContents(args?.contents) };
      },
      async generateContent(args) {
        geminiMock.lastGenerateArgs = args;
        if (geminiMock.missingKeyGenerate) {
          throw new Error("GEMINI_API_KEY is not set");
        }
        if (geminiMock.failGenerate) {
          throw new Error("model overloaded");
        }
        if (typeof geminiMock.generateImpl === "function") {
          return geminiMock.generateImpl(args);
        }
        return defaultGenerate(args);
      },
    };
  }
}
