import { expect, test } from "../fixtures/test-fixtures.js";
import { geminiMock } from "../mocks/state.mjs";
import { embedText, embedTexts } from "../../src/services/embeddings.js";

test.describe("embeddings service (Gemini mocked)", () => {
  test("embeds text with RETRIEVAL_QUERY and returns a 768-dim normalized vector", async () => {
    const result = await embedText(
      "What is the refund policy?",
      "RETRIEVAL_QUERY",
    );

    expect(geminiMock.lastEmbedArgs).toMatchObject({
      contents: "What is the refund policy?",
      config: {
        outputDimensionality: 768,
        taskType: "RETRIEVAL_QUERY",
      },
    });
    expect(result).toHaveLength(768);
    const norm = Math.sqrt(
      result.reduce((sum, value) => sum + value * value, 0),
    );
    expect(norm).toBeCloseTo(1, 5);
  });

  test("embeds many chunk texts with RETRIEVAL_DOCUMENT in order", async () => {
    const result = await embedTexts(
      ["chunk one text", "chunk two text"],
      "RETRIEVAL_DOCUMENT",
    );

    expect(geminiMock.lastEmbedArgs).toMatchObject({
      contents: ["chunk one text", "chunk two text"],
      config: {
        taskType: "RETRIEVAL_DOCUMENT",
      },
    });
    expect(result).toHaveLength(2);
    expect(result[0]).toHaveLength(768);
    expect(result[1]).toHaveLength(768);
  });

  test("rejects empty text input", async () => {
    await expect(embedText("   ", "RETRIEVAL_QUERY")).rejects.toThrow(
      /non-empty string/,
    );
  });

  test("surfaces provider failures from embedContent", async () => {
    geminiMock.failEmbed = true;
    await expect(
      embedTexts(["hello world"], "RETRIEVAL_DOCUMENT"),
    ).rejects.toThrow(/provider unavailable/);
  });

  test("surfaces GEMINI_API_KEY errors from the provider path", async () => {
    geminiMock.missingKeyEmbed = true;
    await expect(embedText("hello", "RETRIEVAL_QUERY")).rejects.toThrow(
      /GEMINI_API_KEY/,
    );
  });
});
