import { expect, test } from "../fixtures/test-fixtures.js";
import {
  INSUFFICIENT_INFORMATION_ANSWER,
  resolveGroundedAnswer,
} from "../../src/services/answerQuestion.js";
import type { RetrievedChunk } from "../../src/services/retrieveChunks.js";

const chunks: RetrievedChunk[] = [
  {
    chunkId: "chunk-1",
    documentId: "doc-1",
    filename: "policy.pdf",
    chunkIndex: 0,
    content: "Refund policy allows returns within 30 days.",
    similarity: 0.91,
  },
  {
    chunkId: "chunk-2",
    documentId: "doc-2",
    filename: "handbook.pdf",
    chunkIndex: 1,
    content: "Remote work is allowed three days per week.",
    similarity: 0.8,
  },
];

test.describe("resolveGroundedAnswer", () => {
  test("accepts valid grounded JSON and returns cited sources", () => {
    const raw = JSON.stringify({
      status: "answered",
      answer: "Returns are allowed within 30 days.",
      supportingChunkIndexes: [1],
    });

    const result = resolveGroundedAnswer(raw, chunks);

    expect(result.answerStatus).toBe("answered");
    expect(result.answer).toMatch(/30 days/i);
    expect(result.sources).toEqual([
      expect.objectContaining({
        chunkId: "chunk-1",
        filename: "policy.pdf",
        chunkIndex: 0,
      }),
    ]);
    expect(result.sources[0]).not.toHaveProperty("content");
  });

  test("treats empty context as insufficient with no sources", () => {
    const raw = JSON.stringify({
      status: "answered",
      answer: "Should not surface without chunks",
      supportingChunkIndexes: [1],
    });

    const result = resolveGroundedAnswer(raw, []);

    expect(result.answerStatus).toBe("insufficient");
    expect(result.sources).toEqual([]);
  });

  test("falls back safely on invalid JSON", () => {
    const result = resolveGroundedAnswer("not-json {{{", chunks);

    expect(result.answerStatus).toBe("insufficient");
    expect(result.answer).toBe("not-json {{{");
    expect(result.sources).toEqual([]);
  });

  test("ignores invalid supporting chunk indexes", () => {
    const raw = JSON.stringify({
      status: "answered",
      answer: "Uses a bad citation index",
      supportingChunkIndexes: [0, 99, "1", 1.5],
    });

    const result = resolveGroundedAnswer(raw, chunks);

    expect(result.answerStatus).toBe("insufficient");
    expect(result.sources).toEqual([]);
  });

  test("honors insufficient status even with indexes present", () => {
    const raw = JSON.stringify({
      status: "insufficient",
      answer: INSUFFICIENT_INFORMATION_ANSWER,
      supportingChunkIndexes: [1, 2],
    });

    const result = resolveGroundedAnswer(raw, chunks);

    expect(result.answerStatus).toBe("insufficient");
    expect(result.answer).toBe(INSUFFICIENT_INFORMATION_ANSWER);
    expect(result.sources).toEqual([]);
  });

  test("keeps a partial answered payload with only cited sources", () => {
    const raw = JSON.stringify({
      status: "answered",
      answer:
        "Refunds are allowed within 30 days. Dental reimbursement is not available in the documents.",
      supportingChunkIndexes: [1],
    });

    const result = resolveGroundedAnswer(raw, chunks);

    expect(result.answerStatus).toBe("answered");
    expect(result.answer).toMatch(/30 days/i);
    expect(result.answer).toMatch(/Dental reimbursement is not available/i);
    expect(result.answer).not.toMatch(/\$\d+/);
    expect(result.sources).toEqual([
      expect.objectContaining({ filename: "policy.pdf" }),
    ]);
    expect(result.sources).toHaveLength(1);
  });

  test("keeps both document sources when two supporting indexes are valid", () => {
    const raw = JSON.stringify({
      status: "answered",
      answer: "Refunds within 30 days. Remote work three days per week.",
      supportingChunkIndexes: [1, 2],
    });

    const result = resolveGroundedAnswer(raw, chunks);

    expect(result.answerStatus).toBe("answered");
    expect(result.sources.map((source) => source.filename).sort()).toEqual([
      "handbook.pdf",
      "policy.pdf",
    ]);
  });
});
