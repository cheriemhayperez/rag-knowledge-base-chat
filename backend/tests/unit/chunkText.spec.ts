import { expect, test } from "@playwright/test";
import {
  DEFAULT_CHUNK_OVERLAP,
  DEFAULT_CHUNK_SIZE,
  chunkText,
} from "../../src/utils/chunkText.js";

test.describe("chunkText", () => {
  test("returns an empty array for empty input", () => {
    expect(chunkText("")).toEqual([]);
  });

  test("returns a single chunk when text fits in chunkSize", () => {
    const chunks = chunkText("short text", {
      chunkSize: 100,
      chunkOverlap: 10,
    });
    expect(chunks).toEqual([{ chunkIndex: 0, content: "short text" }]);
  });

  test("produces overlapping chunks with sequential indexes", () => {
    const text = "a".repeat(50);
    const chunks = chunkText(text, { chunkSize: 20, chunkOverlap: 5 });

    expect(chunks.length).toBeGreaterThan(1);
    expect(chunks.every((chunk, index) => chunk.chunkIndex === index)).toBe(
      true,
    );
    expect(chunks[0]?.content.length).toBeLessThanOrEqual(20);

    for (let index = 1; index < chunks.length; index += 1) {
      const previous = chunks[index - 1]!;
      const current = chunks[index]!;
      const overlap = previous.content.slice(-5);
      expect(current.content.startsWith(overlap)).toBe(true);
    }

    const reconstructedPrefix = chunks.map((chunk) => chunk.content).join("");
    expect(reconstructedPrefix.includes("a".repeat(20))).toBe(true);
  });

  test("keeps paragraph content across soft-broken chunks", () => {
    const text = `${"word ".repeat(30).trim()}\n\n${"next ".repeat(30).trim()}`;
    const chunks = chunkText(text, { chunkSize: 80, chunkOverlap: 10 });
    expect(chunks.length).toBeGreaterThan(1);
    const joined = chunks.map((chunk) => chunk.content).join("");
    expect(joined).toContain("word");
    expect(joined).toContain("next");
    expect(joined.replace(/\s+/g, " ").length).toBeGreaterThan(50);
  });

  test("uses default chunk size and overlap constants", () => {
    expect(DEFAULT_CHUNK_SIZE).toBe(2000);
    expect(DEFAULT_CHUNK_OVERLAP).toBe(200);
  });

  test("rejects invalid chunk options", () => {
    expect(() => chunkText("abc", { chunkSize: 0 })).toThrow(/chunkSize/);
    expect(() => chunkText("abc", { chunkOverlap: -1 })).toThrow(
      /chunkOverlap/,
    );
    expect(() =>
      chunkText("abc", { chunkSize: 10, chunkOverlap: 10 }),
    ).toThrow(/smaller than chunkSize/);
  });
});
