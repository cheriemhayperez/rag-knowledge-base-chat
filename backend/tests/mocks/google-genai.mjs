import { geminiMock } from "./state.mjs";

const DIMENSIONS = 768;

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

function defaultGenerate(args) {
  const contents = String(args?.contents ?? "");
  const contextMatch = contents.match(
    /CONTEXT:\n([\s\S]*?)\n\nQUESTION:\n([\s\S]*)$/,
  );
  const context = contextMatch?.[1]?.trim() ?? "";
  const question = contextMatch?.[2]?.trim() ?? "";
  const contextLine =
    context
      .split("\n")
      .map((line) => line.trim())
      .find((line) => line.length > 0 && !line.startsWith("[")) ?? context;

  if (!contextLine) {
    return {
      text: "I don't have enough information in the available documents to answer that question.",
    };
  }

  return {
    text: `Based on the documents, ${contextLine.slice(0, 240)}${
      question ? ` (re: ${question.slice(0, 80)})` : ""
    }`,
  };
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
